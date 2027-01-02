#!/usr/bin/env node
// Análise de fluxo de dados com o Opengrep e as regras de .securecode/opengrep/. Segue a entrada de um arquivo a outro.
// Saída 0: conferido e sem bloqueio. 1: há bloqueio. 2: a análise não pôde rodar, ou ficou incompleta.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { RAIZ, acharPrograma, barras, chamadoDireto, dispensada, extensao, formatar, ignorado, lerConfig, nomeLimpo } from './motor.mjs';
import { arvore } from './arvore.mjs';
import { aceite, fechar, marcarAceites, mostrarPulados, mostrarResultado, naoLido, parcial } from './resultado.mjs';

const REGRAS = '.securecode/opengrep';
const ARQUIVOS = ['go.yml', 'java.yml', 'javascript.yml', 'kotlin.yml', 'php.yml', 'python.yml'];
const SEM_REGRA = new Set(['vue', 'svelte', 'astro', 'swift', 'dart', 'cs', 'vb', 'fs', 'rb', 'rs', 'c', 'cc', 'cpp', 'h', 'hpp', 'm', 'mm', 'scala', 'groovy', 'ex', 'exs', 'erl', 'clj', 'pl', 'lua', 'sol', 'ipynb', 'jsp', 'jspx', 'aspx', 'ascx', 'cshtml', 'vbhtml', 'razor', 'erb', 'rhtml', 'cxx', 'hxx', 'hs', 'jl', 'r', 'cls', 'php5', 'php7', 'inc', 'pyw', 'es6']);
const FORA = new Set(['sh', 'bash', 'zsh', 'ps1', 'psm1', 'bat', 'cmd', 'sql', 'html', 'ejs', 'hbs', 'pug', 'twig', 'j2']); // script e página: só as travas de texto olham
// Lista padrão do Opengrep 2.2.0 (Semgrepignore.ml). O que ele não leu e não está aqui é falta.
const DE_PROPOSITO = /(?:^|\/)(?:build|vendor|dist|\.env|\.tox|node_modules|\.npm|\.yarn|\.venv|_opam|_build|_cargo|tests?|testsuite)\/|(?:^|\/)(?:\.svn|\.hg|_darcs|CVS)(?:\/|$)|\.min\.js$|_test\.go$/;
const normal = (p) => path.posix.normalize(barras(p));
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

export const acharOpengrep = (raiz, caminhos) => acharPrograma(raiz, [process.platform === 'win32' ? 'opengrep.exe' : 'opengrep'], caminhos);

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
    const arquivo = normal(r.path);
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

  const lidos = new Set(paths.scanned.map(normal));
  const comErro = new Map();
  for (const e of errors) if (e.path) comErro.set(normal(e.path), /timeout/i.test(JSON.stringify(e.type)) ? 'passou do tempo' : 'só parte foi entendida');
  for (const [arquivo, motivo] of comErro) pulados.push({ arquivo, motivo, falta: true });
  let total = 0;
  const semRegra = new Map(), fora = new Map();
  const ar = arvore(raiz, 'disco'), foraDoCheckout = parcial(raiz);
  for (const arquivo of ar.itens.keys()) {
    if (arquivo.startsWith('.securecode/')) continue;
    const ext = /\.ipynb$/i.test(arquivo) ? 'ipynb' : extensao(arquivo);
    const analisada = ANALISADAS.has(ext), t = ar.tipo(arquivo).tipo, entrada = ignorado(arquivo, config);
    if (analisada && entrada) ignorados[entrada] = (ignorados[entrada] ?? 0) + 1;
    if (entrada) continue;
    const p = naoLido(arquivo, ar, foraDoCheckout, (a) => DE_PROPOSITO.test(a));
    if (p) {
      if (p.ausente) { delete p.ausente; p.falta = true; } // o Opengrep só lê o disco
      // Apagado e fora do checkout só importam se fossem analisados. Repositório e link, sempre.
      if (analisada || SEM_REGRA.has(ext) || t === 'repo' || t === 'link') pulados.push(p);
      if (t !== 'arquivo') continue;
    }
    if (FORA.has(ext)) fora.set(ext, (fora.get(ext) ?? 0) + 1);
    if (SEM_REGRA.has(ext)) { const g = semRegra.get(ext) ?? { total: 0, faltam: 0 }; g.total += 1; if (!aceite(arquivo, config)) g.faltam += 1; semRegra.set(ext, g); }
    if (!analisada) continue;
    if (lidos.has(arquivo)) total += 1;
    else if (DE_PROPOSITO.test(arquivo)) pulados.push({ arquivo, motivo: 'o Opengrep pula pasta de teste, de terceiro e arquivo compactado' });
    else if (!comErro.has(arquivo)) pulados.push({ arquivo, motivo: ar.tipo(arquivo).tamanho > LIMITE ? 'maior que 5 MB' : 'o Opengrep não leu, e não disse por quê', falta: true });
  }
  for (const [ext, n] of fora) pulados.push({ arquivo: `*.${ext}`, motivo: `${n} arquivo(s) de script ou página, que só as travas de texto olham` });
  achados.sort((a, b) => a.arquivo.localeCompare(b.arquivo) || a.linha - b.linha || a.id.localeCompare(b.id));
  for (const [ext, g] of semRegra) pulados.push({ arquivo: `*.${ext}`, motivo: `${g.total} arquivo(s) em linguagem sem regra de fluxo`, ...(g.faltam ? { falta: true } : { aceito: nomeLimpo(aceite(`*.${ext}`, config)?.motivo ?? 'arquivo a arquivo, na configuração') }) });
  return { achados, pulados: marcarAceites(pulados, config), dispensas, ignorados, semRegra: [...semRegra.values()].reduce((n, g) => n + g.total, 0), lidos: total };
}

function principal(args) {
  if (args.length > 1 || (args.length && args[0] !== '--json')) {
    console.error('Uso: node .securecode/guard/fluxo.mjs [--json]');
    return 2;
  }
  const r = analisarFluxo();
  const bloqueios = r.achados.filter((a) => a.nivel === 'bloqueia').length;
  const resultado = fechar({ raiz: RAIZ, programa: 'fluxo', modo: 'tudo', conferidos: r.lidos, bloqueios, faltas: r.pulados.filter((p) => p.falta).length, aceitos: r.pulados.filter((p) => p.aceito).length });
  if (args.length) console.log(JSON.stringify({ resultado, ...r }, null, 2));
  else {
    if (r.achados.length) console.log(formatar(r.achados));
    mostrarPulados(r.pulados);
    for (const d of r.dispensas) console.log(`[DISPENSADO] ${d.id} ${nomeLimpo(d.arquivo)}:${d.linha}`);
    for (const [entrada, n] of Object.entries(r.ignorados)) console.log(`[IGNORADO] ${n} arquivo(s) por "${nomeLimpo(entrada)}" em .securecode/config.json`);
    console.log(`SecureCode fluxo: ${r.lidos} arquivo(s) lido(s), ${bloqueios} bloqueio(s), ${r.achados.length - bloqueios} aviso(s).`);
    mostrarResultado(resultado);
  }
  return resultado.codigo;
}

if (chamadoDireto(import.meta.url)) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (erro) {
    console.error(`SecureCode: a análise de fluxo não rodou: ${erro.message}.`);
    process.exitCode = 2;
  }
}
