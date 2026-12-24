#!/usr/bin/env node
// Instala, atualiza ou remove o SecureCode em um projeto. Sem rede e sem dependência.
// Primeiro monta e confere o plano inteiro. Só grava se não houver conflito.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// No Windows, um git.exe dentro do projeto seria executado no lugar do verdadeiro.
process.env.NoDefaultCurrentDirectoryInExePath = '1';

const KIT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'kit');
const MANIFESTO = '.securecode/manifesto.json';
const INICIO = '<!-- securecode:inicio (bloco gerado, não edite) -->';
const FIM = '<!-- securecode:fim -->';
const MARCA = '.securecode/guard/hook.mjs';

// Caminhos que versões anteriores instalaram e esta não instala mais. Só estes, além dos atuais, podem ser apagados.
const ANTIGOS = [];

const hash = (t) => createHash('sha256').update(t.replace(/\r\n/g, '\n')).digest('hex');
const json = (o) => `${JSON.stringify(o, null, 2)}\n`;
const lerKit = (p) => fs.readFileSync(path.join(KIT, p), 'utf8').replace(/\r\n/g, '\n');
const semFrontmatter = (t) => t.replace(/^---\n[\s\S]*?\n---\n/, '');

class Parar extends Error {}

function listar(pasta) {
  return fs.readdirSync(path.join(KIT, pasta), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => path.relative(KIT, path.join(d.parentPath, d.name)).replace(/\\/g, '/'));
}

// Arquivos que pertencem ao kit: destino -> conteúdo.
function arquivosDoKit(comGit) {
  const saida = new Map();
  for (const p of listar('securecode')) {
    const t = lerKit(p);
    saida.set(`.${p}`, p.startsWith('securecode/regras/') ? semFrontmatter(t) : t);
  }
  for (const p of listar('securecode/regras')) saida.set(`.claude/rules/securecode/${path.posix.basename(p)}`, lerKit(p));
  for (const p of listar('skills')) {
    saida.set(`.claude/${p}`, lerKit(p));
    saida.set(`.agents/${p}`, lerKit(p));
  }
  for (const p of listar('claude/agents')) saida.set(`.${p}`, lerKit(p));
  saida.set('.codex/rules/securecode.rules', lerKit('codex/rules/securecode.rules'));
  saida.set('.github/workflows/securecode.yml', lerKit('github/workflows/securecode.yml'));
  if (comGit) saida.set('.githooks/pre-commit', lerKit('githooks/pre-commit'));
  return saida;
}

// Recusa link simbólico em qualquer parte do caminho, para nunca gravar fora do projeto.
function caminhoSeguro(raiz, relativo) {
  if (/[\\:]/.test(relativo)) throw new Parar(`caminho inválido: ${relativo}`);
  let atual = raiz;
  const partes = relativo.split('/');
  for (const [i, parte] of partes.entries()) {
    if (!parte || parte === '.' || parte === '..') throw new Parar(`caminho inválido: ${relativo}`);
    atual = path.join(atual, parte);
    const info = fs.lstatSync(atual, { throwIfNoEntry: false });
    if (info?.isSymbolicLink()) throw new Parar(`${relativo} passa por um link simbólico`);
    if (info && !info.isDirectory() && i < partes.length - 1) throw new Parar(`${partes.slice(0, i + 1).join('/')} é um arquivo, e o kit precisa de uma pasta com esse nome`);
  }
  return atual;
}

function ler(raiz, relativo) {
  const p = caminhoSeguro(raiz, relativo);
  const info = fs.lstatSync(p, { throwIfNoEntry: false });
  if (!info) return null;
  if (!info.isFile()) throw new Parar(`${relativo} existe e não é um arquivo`);
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(p));
  } catch {
    throw new Parar(`${relativo} não está em UTF-8. Converta antes, para o conteúdo não se perder`);
  }
}

function lerJson(raiz, relativo) {
  const t = ler(raiz, relativo);
  if (t === null) return {};
  let o;
  try {
    o = JSON.parse(t.replace(/^\uFEFF/, ''));
  } catch {
    throw new Parar(`${relativo} não é um JSON válido. Corrija e rode de novo`);
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Parar(`${relativo} tem formato inesperado`);
  return o;
}

function tirarBloco(texto, relativo) {
  const a = texto.indexOf(INICIO);
  const b = texto.indexOf(FIM);
  if (a < 0 && b < 0) return texto;
  if (a < 0 || b < a || texto.indexOf(INICIO, a + 1) >= 0 || texto.indexOf(FIM, b + 1) >= 0) throw new Parar(`as marcas do SecureCode em ${relativo} estão quebradas. Conserte à mão`);
  return (texto.slice(0, a) + texto.slice(b + FIM.length).replace(/^\r?\n/, '')).replace(/^\s+$/, '');
}

const semBloco = (texto, relativo) => tirarBloco(texto, relativo).replace(/^(\uFEFF?)(?:\r?\n)+/, '$1');

function porBloco(texto, bloco, relativo) {
  const bom = texto?.startsWith('\uFEFF') ? '\uFEFF' : '';
  const resto = semBloco(texto ?? '', relativo).slice(bom.length);
  return `${bom}${INICIO}\n${bloco.trim()}\n${FIM}\n${resto ? `\n${resto}` : ''}`;
}

// Só a forma exata que o kit grava. Um comando da pessoa que também chama o hook fica como está.
const ehNosso = (h) => typeof h?.command === 'string' && (Array.isArray(h.args)
  ? /(?:^|[\\/])node(?:\.exe)?$/i.test(h.command) && h.args.length === 2 && String(h.args[0]).endsWith(`/${MARCA}`) && ['claude', 'codex'].includes(h.args[1])
  : /^node -e "try\{(?:process\.env\.NoDefaultCurrentDirectoryInExePath='1';)?const r=require\('child_process'\)[^\n]*\}" codex$/.test(h.command) && h.command.includes(MARCA));

function tirarHooks(config, relativo, manterVazio = false) {
  if (config.hooks === undefined) return;
  if (typeof config.hooks !== 'object' || Array.isArray(config.hooks) || !config.hooks) throw new Parar(`"hooks" em ${relativo} tem formato inesperado`);
  for (const [evento, grupos] of Object.entries(config.hooks)) {
    if (!Array.isArray(grupos)) throw new Parar(`"hooks.${evento}" em ${relativo} tem formato inesperado`);
    config.hooks[evento] = grupos
      .map((g) => (Array.isArray(g?.hooks) && g.hooks.some(ehNosso) ? { ...g, hooks: g.hooks.filter((h) => !ehNosso(h)) } : g))
      .filter((g) => !Array.isArray(g?.hooks) || g.hooks.length);
    if (!manterVazio && !config.hooks[evento].length) delete config.hooks[evento];
  }
  if (!manterVazio && !Object.keys(config.hooks).length) delete config.hooks;
}

function conferirPermissoes(config, relativo) {
  const p = config.permissions;
  if (p === undefined) return;
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Parar(`"permissions" em ${relativo} tem formato inesperado`);
  for (const tipo of ['allow', 'ask', 'deny']) if (p[tipo] !== undefined && !Array.isArray(p[tipo])) throw new Parar(`"permissions.${tipo}" em ${relativo} tem formato inesperado`);
}

function mesclar(config, nosso, relativo) {
  tirarHooks(config, relativo, true); // mantém a ordem das chaves, para repetir sem mudar o arquivo
  config.hooks ??= {};
  for (const [evento, grupos] of Object.entries(nosso.hooks)) config.hooks[evento] = [...(config.hooks[evento] ?? []), ...grupos];
  conferirPermissoes(config, relativo);
  for (const [tipo, regras] of Object.entries(nosso.permissions ?? {})) {
    config.permissions ??= {};
    const atual = config.permissions[tipo] ?? [];
    config.permissions[tipo] = [...new Set([...atual, ...regras])];
  }
  return config;
}

function lerManifesto(raiz) {
  const m = lerJson(raiz, MANIFESTO);
  const arquivos = m.arquivos ?? {};
  if (typeof arquivos !== 'object' || Array.isArray(arquivos)) throw new Parar(`${MANIFESTO} tem formato inesperado`);
  // O manifesto fica no projeto e pode ter sido adulterado: só vale para arquivo que é do kit.
  const doKit = arquivosDoKit(true);
  for (const destino of Object.keys(arquivos)) {
    caminhoSeguro(raiz, destino);
    if (!doKit.has(destino) && !ANTIGOS.includes(destino)) throw new Parar(`${MANIFESTO} lista ${destino}, que não é do kit. Confira quem mudou o manifesto`);
  }
  const permissoes = {};
  for (const [tipo, regras] of Object.entries(JSON.parse(lerKit('claude/settings.json')).permissions)) {
    if (Array.isArray(m.permissoes?.[tipo])) permissoes[tipo] = regras.filter((r) => m.permissoes[tipo].includes(r));
  }
  return { arquivos, permissoes };
}

// Sem a permissão de execução, o git ignora o hook.
function semExecucao(raiz, destino) {
  return process.platform !== 'win32' && destino.startsWith('.githooks/') && !(fs.statSync(caminhoSeguro(raiz, destino)).mode & 0o111);
}

function planejarInstalacao(raiz, { comGit, forcar }) {
  const gravar = new Map();
  const apagar = [];
  const conflitos = [];
  const anterior = lerManifesto(raiz);
  const git = comGit || Boolean(anterior.arquivos['.githooks/pre-commit']);
  const nossos = arquivosDoKit(git);
  // Durante uma atualização o manifesto guarda a versão antiga e a nova de cada arquivo.
  const conhecidos = (d) => [anterior.arquivos[d] ?? []].flat();

  for (const [destino, conteudo] of nossos) {
    const atual = ler(raiz, destino);
    // config.json é da pessoa depois da primeira instalação.
    if (destino === '.securecode/config.json' && atual !== null) continue;
    const intacto = atual === null || hash(atual) === hash(conteudo) || conhecidos(destino).includes(hash(atual));
    if (!intacto && !forcar) conflitos.push(destino);
    if (atual === null || hash(atual) !== hash(conteudo) || semExecucao(raiz, destino)) gravar.set(destino, conteudo);
  }
  // Arquivo de versão antiga do kit que não existe mais.
  for (const [destino, h] of Object.entries(anterior.arquivos)) {
    if (nossos.has(destino)) continue;
    const atual = ler(raiz, destino);
    if (atual !== null && [h].flat().includes(hash(atual))) apagar.push(destino);
  }

  const por = (destino, conteudo) => {
    const atual = ler(raiz, destino);
    if (atual === null || hash(atual) !== hash(conteudo)) gravar.set(destino, conteudo);
  };
  por('AGENTS.md', porBloco(ler(raiz, 'AGENTS.md'), lerKit('instrucoes.md'), 'AGENTS.md'));
  // Se o CLAUDE.md da pessoa já importa o AGENTS.md, não repete.
  const claude = ler(raiz, 'CLAUDE.md') ?? '';
  if (!/^@(?:\.\/)?AGENTS\.md\s*$/m.test(tirarBloco(claude, 'CLAUDE.md'))) por('CLAUDE.md', porBloco(claude, '@AGENTS.md', 'CLAUDE.md'));

  const configClaude = lerJson(raiz, '.claude/settings.json');
  const nossoClaude = JSON.parse(lerKit('claude/settings.json'));
  // Guarda só as permissões que o kit acrescentou, para a remoção não tirar as da pessoa.
  conferirPermissoes(configClaude, '.claude/settings.json');
  const permissoes = {};
  for (const [tipo, regras] of Object.entries(nossoClaude.permissions)) {
    const tinha = new Set(configClaude.permissions?.[tipo] ?? []);
    const antes = new Set(anterior.permissoes[tipo] ?? []);
    permissoes[tipo] = regras.filter((r) => !tinha.has(r) || antes.has(r));
  }
  por('.claude/settings.json', json(mesclar(configClaude, nossoClaude, '.claude/settings.json')));
  por('.codex/hooks.json', json(mesclar(lerJson(raiz, '.codex/hooks.json'), JSON.parse(lerKit('codex/hooks.json')), '.codex/hooks.json')));

  const ignore = ler(raiz, '.gitignore') ?? '';
  const linhas = ignore.split(/\r?\n/).map((l) => l.trim());
  const nossas = ['.env', '.env.*', '!.env.example', '*.pem', '*.p12', '*.pfx', '*.p8', '*.jks', '*.keystore', 'key.properties'];
  // No git vale a última regra: o bloco entra no começo, para as exceções da pessoa continuarem valendo.
  if (nossas.some((l) => !linhas.includes(l))) {
    // Uma regra da pessoa como ".env.*", mais abaixo, esconderia o exemplo que o kit manda versionar.
    const desfazer = !linhas.includes('!.env.example') && linhas.some((l) => /^[^#!]*\.env/.test(l)) ? `${ignore.endsWith('\n') ? '' : '\n'}!.env.example\n` : '';
    const bom = ignore.startsWith('\uFEFF') ? '\uFEFF' : '';
    gravar.set('.gitignore', `${bom}# SecureCode: segredo nunca vai para o git\n${nossas.join('\n')}\n${ignore ? `\n${ignore.slice(bom.length)}` : ''}${desfazer}`);
  }

  const arquivos = Object.fromEntries([...nossos].map(([d, c]) => [d, hash(c)]));
  por(MANIFESTO, json({ versao: 1, arquivos, permissoes }));
  // Se a gravação parar no meio, este manifesto deixa repetir ou remover.
  const doMeio = { ...anterior.arquivos };
  for (const [d, h] of Object.entries(arquivos)) doMeio[d] = [...new Set([...conhecidos(d), h])];
  return { gravar, apagar, conflitos, transicao: json({ versao: 1, arquivos: doMeio, permissoes }) };
}

function planejarRemocao(raiz) {
  const gravar = new Map();
  const apagar = [];
  const conflitos = [];
  if (ler(raiz, MANIFESTO) === null) throw new Parar('o SecureCode não está instalado aqui');
  const anterior = lerManifesto(raiz);
  for (const [destino, h] of Object.entries(anterior.arquivos)) {
    const atual = ler(raiz, destino);
    if (atual === null) continue;
    if ([h].flat().includes(hash(atual))) apagar.push(destino);
    else if (destino === '.githooks/pre-commit' && atual.includes('.securecode/')) throw new Parar(`${destino} foi alterado e ainda chama o SecureCode. Sem o kit, todo commit falharia. Tire essa chamada e rode de novo`);
    else conflitos.push(destino); // mudou depois de instalado: fica
  }
  for (const nome of ['AGENTS.md', 'CLAUDE.md']) {
    const atual = ler(raiz, nome);
    if (atual === null) continue;
    const resto = semBloco(atual, nome);
    if (!resto.trim()) apagar.push(nome);
    else if (hash(resto) !== hash(atual)) gravar.set(nome, resto);
  }
  for (const nome of ['.claude/settings.json', '.codex/hooks.json']) {
    if (ler(raiz, nome) === null) continue;
    const config = lerJson(raiz, nome);
    conferirPermissoes(config, nome);
    tirarHooks(config, nome);
    if (JSON.stringify(config.hooks ?? {}).includes('.securecode/guard')) throw new Parar(`${nome} tem um hook seu que chama o SecureCode, e sem o kit ele falharia. Tire esse hook e rode de novo`);
    if (nome.startsWith('.claude') && config.permissions) {
      for (const [tipo, regras] of Object.entries(anterior.permissoes)) {
        if (!Array.isArray(config.permissions[tipo])) continue;
        config.permissions[tipo] = config.permissions[tipo].filter((r) => !regras.includes(r));
        if (!config.permissions[tipo].length) delete config.permissions[tipo];
      }
      if (!Object.keys(config.permissions).length) delete config.permissions;
    }
    if (Object.keys(config).length) gravar.set(nome, json(config));
    else apagar.push(nome);
  }
  apagar.push(MANIFESTO);
  return { gravar, apagar, conflitos };
}

function aplicar(raiz, { gravar, apagar, transicao }) {
  const final = gravar.get(MANIFESTO) ?? ler(raiz, MANIFESTO);
  const passos = [...gravar].filter(([d]) => d !== MANIFESTO);
  if (transicao && (passos.length || apagar.length)) gravarArquivo(raiz, MANIFESTO, transicao);
  for (const [destino, conteudo] of passos) {
    gravarArquivo(raiz, destino, conteudo);
    console.log(`gravado  ${destino}`);
  }
  for (const destino of apagar) apagarArquivo(raiz, destino);
  if (gravar.has(MANIFESTO) || (transicao && (passos.length || apagar.length))) gravarArquivo(raiz, MANIFESTO, final);
}

function gravarArquivo(raiz, destino, conteudo) {
  const p = caminhoSeguro(raiz, destino);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const temp = `${p}.${randomUUID()}.securecode-tmp`;
  // Mantém a permissão que o arquivo já tinha.
  const antes = process.platform === 'win32' ? null : fs.statSync(p, { throwIfNoEntry: false });
  const modo = (antes ? antes.mode & 0o777 : 0o644) | (destino.startsWith('.githooks/') ? 0o111 : 0);
  try {
    fs.writeFileSync(temp, conteudo, { flag: 'wx', mode: modo });
    if (antes) fs.chmodSync(temp, modo); // o umask pode ter tirado parte
    fs.renameSync(temp, p);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function apagarArquivo(raiz, destino) {
  const p = caminhoSeguro(raiz, destino);
  fs.unlinkSync(p);
  console.log(`apagado  ${destino}`);
  // Tira a pasta só se ficou vazia.
  let pasta = path.dirname(p);
  while (pasta !== raiz && !fs.readdirSync(pasta).length) {
    fs.rmdirSync(pasta);
    pasta = path.dirname(pasta);
  }
}

function hooksPath(raiz) {
  try {
    return execFileSync('git', ['config', '--local', '--get', 'core.hooksPath'], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

// Hooks que a pessoa já usa em .git/hooks (Git LFS, pre-commit) parariam em silêncio.
function hooksDaPessoa(raiz) {
  const pasta = path.resolve(raiz, execFileSync('git', ['rev-parse', '--git-path', 'hooks'], { cwd: raiz, encoding: 'utf8' }).trim());
  return fs.existsSync(pasta) ? fs.readdirSync(pasta).filter((n) => !n.endsWith('.sample')) : [];
}

// Outro hook do git que chama o kit pararia todo commit depois da remoção.
function quemChamaOKit(raiz, temGit) {
  const candidatos = ['.pre-commit-config.yaml', 'lefthook.yml', 'package.json'].map((n) => path.join(raiz, n));
  const pastas = [path.join(raiz, '.husky')];
  if (temGit) pastas.push(path.resolve(raiz, execFileSync('git', ['rev-parse', '--git-path', 'hooks'], { cwd: raiz, encoding: 'utf8' }).trim()));
  for (const p of pastas) if (path.basename(p) !== '.githooks' && fs.statSync(p, { throwIfNoEntry: false })?.isDirectory()) candidatos.push(...fs.readdirSync(p).map((n) => path.join(p, n)));
  return [...new Set(candidatos)].filter((c) => fs.statSync(c, { throwIfNoEntry: false })?.isFile() && fs.readFileSync(c, 'utf8').includes('.securecode/guard')).map((c) => path.relative(raiz, c).replace(/\\/g, '/'));
}

const hooksDesligados = (raiz) => ['.claude/settings.json', '.claude/settings.local.json'].filter((a) => lerJson(raiz, a).disableAllHooks === true);

function dentroDeOutroGit(raiz) {
  try {
    return execFileSync('git', ['rev-parse', '--show-prefix'], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() !== '';
  } catch {
    return false;
  }
}

function principal(args) {
  const opcoes = new Set(args.filter((a) => a.startsWith('--')));
  const alvos = args.filter((a) => !a.startsWith('--'));
  const validas = ['--simular', '--git-hooks', '--forcar', '--remover'];
  if (alvos.length !== 1 || [...opcoes].some((o) => !validas.includes(o))) {
    console.error('Uso: node instalar.mjs <pasta-do-projeto> [--simular] [--git-hooks] [--forcar] [--remover]');
    return 2;
  }
  if (!fs.statSync(alvos[0], { throwIfNoEntry: false })?.isDirectory()) throw new Parar(`a pasta ${alvos[0]} não existe`);
  const raiz = fs.realpathSync.native(alvos[0]);
  const simular = opcoes.has('--simular');
  const remover = opcoes.has('--remover');
  const comGit = opcoes.has('--git-hooks');

  if (remover && (comGit || opcoes.has('--forcar'))) throw new Parar('--remover só combina com --simular');

  const temGit = fs.existsSync(path.join(raiz, '.git'));
  if (comGit && !temGit) throw new Parar('--git-hooks precisa que a pasta seja a raiz de um repositório git');
  const atual = temGit ? hooksPath(raiz) : '';
  if (comGit && atual && atual !== '.githooks') throw new Parar(`o projeto já usa core.hooksPath=${atual}. Chame "node .securecode/guard/varrer.mjs --preparados" a partir dele`);

  if (!remover && !temGit && dentroDeOutroGit(raiz)) throw new Parar('a pasta fica dentro de um repositório git. Instale na raiz dele');
  if (comGit && !atual) {
    const meus = hooksDaPessoa(raiz);
    if (meus.length) throw new Parar(`o projeto já tem hooks em .git/hooks (${meus.join(', ')}) e --git-hooks os desligaria. Instale sem essa opção e chame "node .securecode/guard/varrer.mjs --preparados" no seu pre-commit`);
  }

  if (remover) {
    const chamam = quemChamaOKit(raiz, temGit);
    if (chamam.length) throw new Parar(`${chamam.join(', ')} ainda chama o SecureCode, e sem o kit todo commit falharia. Tire essa chamada e rode de novo`);
  }
  const desligados = remover ? [] : hooksDesligados(raiz);

  const plano = remover ? planejarRemocao(raiz) : planejarInstalacao(raiz, { comGit, forcar: opcoes.has('--forcar') });
  if (!remover && plano.conflitos.length) {
    console.error(`Nada foi gravado. Estes arquivos já existem com outro conteúdo:\n${plano.conflitos.map((c) => `  ${c}`).join('\n')}\nConfira cada um. Para trocar pela versão do kit, use --forcar.`);
    return 1;
  }
  if (simular) {
    for (const d of plano.gravar.keys()) console.log(`gravaria  ${d}`);
    for (const d of plano.apagar) console.log(`apagaria  ${d}`);
  }
  if (remover) for (const d of plano.conflitos) console.log(`mantido  ${d} (foi alterado depois da instalação)`);
  if (!simular) {
    aplicar(raiz, plano);
    if (comGit) execFileSync('git', ['config', '--local', 'core.hooksPath', '.githooks'], { cwd: raiz });
    if (remover && atual === '.githooks' && !fs.existsSync(path.join(raiz, '.githooks'))) execFileSync('git', ['config', '--local', '--unset', 'core.hooksPath'], { cwd: raiz });
  }
  if (desligados.length) console.log(`ATENÇÃO: ${desligados.join(' e ')} tem "disableAllHooks": true. As travas do Claude Code NÃO vão rodar enquanto isso estiver ligado.`);
  if (!plano.gravar.size && !plano.apagar.length) console.log('Já estava em dia.');
  if (!remover && !simular) {
    console.log('\nFalta você fazer:');
    if (!temGit) console.log('- Criar o repositório git: as varreduras dependem dele.');
    if (comGit && process.platform === 'win32') console.log('- Git: rodar "git update-index --add --chmod=+x .githooks/pre-commit", para o hook valer também em Linux e macOS.');
    console.log('- Claude Code: abrir o projeto e aceitar a confiança na pasta. Precisa da versão 2.1.295 ou mais nova.');
    console.log('- Codex: confiar no projeto e aprovar os hooks com /hooks. Sem isso eles não rodam.');
    console.log('- GitHub: tornar obrigatórios os testes do fluxo SecureCode na proteção da branch principal.');
  }
  return 0;
}

try {
  process.exitCode = principal(process.argv.slice(2));
} catch (erro) {
  console.error(erro instanceof Parar ? `Nada foi gravado: ${erro.message}.` : `Falha no meio da operação: ${erro.message}\nOs arquivos já tratados aparecem acima. Corrija a causa e rode de novo.`);
  process.exitCode = 1;
}
