#!/usr/bin/env node
// Análise de fluxo de dados com o Opengrep e as regras de .securecode/opengrep/. Segue a entrada de um arquivo a outro.
// Saída 0: nada que bloqueie. 1: há bloqueio. 2: a análise não pôde rodar.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { RAIZ, barras, chamadoDireto, dispensada, extensao, formatar, ignorado, lerConfig, nomeLimpo } from './motor.mjs';

const REGRAS = '.securecode/opengrep';
const ARQUIVOS = ['go.yml', 'java.yml', 'javascript.yml', 'kotlin.yml', 'php.yml', 'python.yml'];
const SEM_REGRA = new Set(['vue', 'svelte', 'astro', 'swift', 'dart', 'cs', 'rb']);
const ANALISADAS = new Set(['js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts', 'py', 'php', 'java', 'go', 'kt', 'kts']);
const LIMITE = 5 * 1024 * 1024;

const TIPOS = {
  'FLX-001': ['Entrada de fora chega a uma consulta SQL', 'Use consulta com parâmetro. Nome de coluna e ordenação vêm de lista fixa.', 'CWE-89, ASVS 1.2.4'],
  'FLX-002': ['Entrada de fora chega a um comando do sistema', 'Evite o comando. Se precisar, programa fixo, lista de argumentos e sem shell.', 'CWE-78, ASVS 1.2.5'],
  'FLX-003': ['Entrada de fora chega a um caminho de arquivo', 'Use identificador interno, ou resolva o caminho e confirme que continua na pasta permitida.', 'CWE-22, ASVS 5.3.2'],
  'FLX-004': ['Entrada de fora escolhe o endereço que o servidor chama', 'Use lista fixa de destinos e siga a regra de chamada para fora, em api.md.', 'CWE-918, ASVS 1.3.6'],
  'FLX-005': ['Entrada de fora é executada como código ou modelo de página', 'Não execute texto de fora. No template, passe o valor como variável.', 'CWE-94, ASVS 1.3.2 e 1.3.7'],
  'FLX-006': ['Entrada de fora chega à página sem escape', 'Deixe o template escapar, ou escape para o contexto certo.', 'CWE-79, ASVS 1.2.1'],
  'FLX-007': ['Entrada de fora escolhe o destino do redirecionamento', 'Aceite só caminho interno, conferindo a origem com o leitor de URL.', 'CWE-601, ASVS 3.7.2'],
  'FLX-008': ['Objeto vindo de fora entra no filtro do banco NoSQL', 'Garanta que o valor é texto ou número antes do filtro.', 'CWE-943, ASVS 1.2.4'],
  'FLX-009': ['Entrada de fora é desserializada em objeto', 'Use JSON com esquema.', 'CWE-502, ASVS 1.5.2'],
  'FLX-010': ['Dado de outro app abre página ou tela dentro deste', 'Confira esquema e domínio por igualdade com uma lista fixa antes de abrir.', 'CWE-939, MASVS-PLATFORM-1 e 2'],
  'AUZ-001': ['Registro buscado pelo identificador da requisição, sem sinal de conferência do dono', 'Filtre também por quem está logado. Se a conferência fica em outro lugar, confirme que ela existe.', 'CWE-639, API1:2023, ASVS 8.2.2'],
};

// O Windows procura o programa primeiro na pasta atual: um opengrep.exe dentro do projeto seria executado.
export function acharOpengrep(raiz, caminhos = process.env.PATH ?? process.env.Path ?? '') {
  const real = fs.realpathSync.native(raiz);
  const nome = process.platform === 'win32' ? 'opengrep.exe' : 'opengrep';
  for (const pasta of caminhos.split(path.delimiter)) {
    if (!path.isAbsolute(pasta)) continue;
    const p = path.join(pasta, nome);
    if (!fs.statSync(p, { throwIfNoEntry: false })?.isFile()) continue;
    const alvo = fs.realpathSync.native(p);
    const dentro = [alvo, fs.realpathSync.native(pasta)].some((c) => {
      const r = path.relative(real, c);
      return !r || (r.split(path.sep)[0] !== '..' && !path.isAbsolute(r));
    });
    if (!dentro) return alvo;
  }
  return null;
}

// Regra a mais com o mesmo id substitui a verdadeira, e regra apagada some em silêncio.
function conferirRegras(raiz) {
  const pasta = path.join(raiz, REGRAS);
  const tem = fs.existsSync(pasta) ? fs.readdirSync(pasta).sort() : [];
  if (tem.join() !== ARQUIVOS.join()) throw new Error(`${REGRAS} não tem exatamente os arquivos de regra do kit. Reinstale o kit`);
  const ids = ARQUIVOS.flatMap((a) => [...fs.readFileSync(path.join(pasta, a), 'utf8').matchAll(/^ {2}- id: (\S+)/gm)].map((m) => m[1]));
  if (!ids.length || new Set(ids).size !== ids.length) throw new Error(`${REGRAS} tem regra repetida ou vazia. Reinstale o kit`);
}

function rodar(programa, raiz, entreArquivos) {
  // Variável do ambiente poderia trocar as regras ou o alvo.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(?:SEMGREP|OPENGREP)_/i.test(k)));
  const r = spawnSync(programa, [
    'scan', '--json', '--quiet', '--no-rewrite-rule-ids', ...ARQUIVOS.flatMap((a) => ['--config', `${REGRAS}/${a}`]), ...(entreArquivos ? ['--enable-interfile'] : []),
    '--disable-nosem', // a única dispensa que vale é a do kit, com motivo
    '--semgrepignore-filename', `.${randomUUID()}`, // um .semgrepignore do projeto esconderia arquivo
    '--max-target-bytes', String(LIMITE), '--timeout', '30', '--interfile-timeout', '300', '.',
  ], { cwd: raiz, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 25 * 60 * 1000 });
  if (r.error) throw new Error(`o Opengrep não rodou: ${r.error.code ?? 'erro'}`);
  let saida;
  try {
    saida = JSON.parse(r.stdout);
  } catch {
    throw new Error(`o Opengrep terminou com código ${r.status} e sem resultado legível`);
  }
  // 0: rodou. 3: algum arquivo não pôde ser lido, e isso aparece na saída.
  const grave = (saida.errors ?? []).find((e) => e.level === 'error' && !e.path);
  if (![0, 1, 3].includes(r.status) || grave || !Array.isArray(saida.results) || !Array.isArray(saida.paths?.scanned)) throw new Error(`o Opengrep terminou com código ${r.status}${grave ? `: ${nomeLimpo(grave.type)}` : ''}`);
  return saida;
}

export function analisarFluxo({ raiz = RAIZ, programa = acharOpengrep(raiz) } = {}) {
  if (!programa) throw new Error('o Opengrep não está instalado. Baixe em https://github.com/opengrep/opengrep/releases, confira o SHA-256 e ponha no PATH, fora do projeto');
  const config = lerConfig(raiz);
  conferirRegras(raiz);
  const { results, errors: errosFluxo = [], paths } = rodar(programa, raiz, true);
  // Entre arquivos, o Opengrep não avisa erro de leitura em JavaScript. A segunda passada serve para isso.
  const errors = [...errosFluxo, ...(rodar(programa, raiz, false).errors ?? [])];
  const achados = [];
  const dispensas = [];
  const ignorados = {};
  const pulados = [];
  const vistos = new Set();
  const textos = new Map();
  const linhasDe = (arquivo) => {
    if (!textos.has(arquivo)) textos.set(arquivo, fs.readFileSync(path.join(raiz, arquivo), 'utf8').split('\n'));
    return textos.get(arquivo);
  };

  for (const r of results) {
    const id = r.extra?.metadata?.securecode;
    if (!TIPOS[id]) throw new Error(`regra sem identificação: ${nomeLimpo(r.check_id)}`);
    const arquivo = barras(r.path);
    const linha = r.start.line;
    if (ignorado(arquivo, config) || vistos.has(`${id}:${arquivo}:${linha}`)) continue;
    vistos.add(`${id}:${arquivo}:${linha}`);
    if (dispensada(id, linhasDe(arquivo), linha - 1)) {
      dispensas.push({ id, arquivo, linha });
      continue;
    }
    const origem = r.extra.dataflow_trace?.find((p) => p.kind === 'source')?.location;
    const [titulo, correcao, ref] = TIPOS[id];
    achados.push({
      id, nivel: r.extra.severity === 'ERROR' ? 'bloqueia' : 'avisa', arquivo, linha, ate: r.end.line, correcao, ref,
      titulo: origem ? `${titulo}. Entra em ${nomeLimpo(barras(origem.path))}:${origem.start.line}` : titulo,
    });
  }

  const lidos = new Set(paths.scanned.map(barras));
  const comErro = new Map();
  for (const e of errors) if (e.path) comErro.set(barras(e.path), /timeout/i.test(JSON.stringify(e.type)) ? 'passou do tempo' : 'só parte foi entendida');
  for (const [arquivo, motivo] of comErro) if (!ignorado(arquivo, config)) pulados.push({ arquivo, motivo });
  const git = execFileSync('git', ['ls-files', '-z', '-c', '-o', '--exclude-standard'], { cwd: raiz, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  let total = 0;
  let semRegra = 0;
  for (const arquivo of new Set(git.split('\0'))) {
    if (arquivo.endsWith('/')) pulados.push({ arquivo, motivo: 'é outro repositório git' });
    if (SEM_REGRA.has(extensao(arquivo)) && !ignorado(arquivo, config)) semRegra += 1;
    if (!ANALISADAS.has(extensao(arquivo)) || arquivo.startsWith('.securecode/')) continue;
    const entrada = ignorado(arquivo, config);
    if (entrada) ignorados[entrada] = (ignorados[entrada] ?? 0) + 1;
    else if (lidos.has(arquivo)) total += 1;
    else {
      const info = fs.lstatSync(path.join(raiz, arquivo), { throwIfNoEntry: false });
      if (info) pulados.push({ arquivo, motivo: info.isSymbolicLink() ? 'é um link' : info.size > LIMITE ? 'maior que 5 MB' : 'o Opengrep pula pasta de teste, de terceiro e arquivo compactado' });
    }
  }
  achados.sort((a, b) => a.arquivo.localeCompare(b.arquivo) || a.linha - b.linha || a.id.localeCompare(b.id));
  return { achados, pulados, dispensas, ignorados, semRegra, lidos: total };
}

function principal(args) {
  if (args.length > 1 || (args.length && args[0] !== '--json')) {
    console.error('Uso: node .securecode/guard/fluxo.mjs [--json]');
    return 2;
  }
  const r = analisarFluxo();
  const bloqueios = r.achados.filter((a) => a.nivel === 'bloqueia').length;
  if (args.length) console.log(JSON.stringify(r, null, 2));
  else {
    if (r.achados.length) console.log(formatar(r.achados));
    for (const p of r.pulados) console.log(`[NÃO ANALISADO] ${nomeLimpo(p.arquivo)}: ${p.motivo}`);
    for (const d of r.dispensas) console.log(`[DISPENSADO] ${d.id} ${nomeLimpo(d.arquivo)}:${d.linha}`);
    for (const [entrada, n] of Object.entries(r.ignorados)) console.log(`[IGNORADO] ${n} arquivo(s) por "${nomeLimpo(entrada)}" em .securecode/config.json`);
    if (r.semRegra) console.log(`[NÃO ANALISADO] ${r.semRegra} arquivo(s) em linguagem sem regra de fluxo (Vue, Svelte, Astro, Swift, Dart, C# ou Ruby)`);
    console.log(`SecureCode fluxo: ${r.lidos} arquivo(s) lido(s), ${bloqueios} bloqueio(s), ${r.achados.length - bloqueios} aviso(s).`);
  }
  return bloqueios ? 1 : 0;
}

if (chamadoDireto(import.meta.url)) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (erro) {
    console.error(`SecureCode: a análise de fluxo não rodou: ${erro.message}.`);
    process.exitCode = 2;
  }
}
