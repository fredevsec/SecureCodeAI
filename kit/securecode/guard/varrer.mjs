#!/usr/bin/env node
// Varredura do repositório. Saída 0: nada que bloqueie. 1: há bloqueio. 2: a varredura não pôde rodar.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RAIZ, analisar, achadoArquivoSecreto, achadoNaoLido, ehArquivoSecreto, extensao, formatar, ignorado, lerConfig, nomeLimpo } from './motor.mjs';
import { EXT_CODIGO, EXT_TEXTO } from './regras.mjs';

const LIMITE = 5 * 1024 * 1024;
const MIDIA = /\.(?:png|jpe?g|gif|webp|avif|ico|icns|bmp|tiff?|pdf|woff2?|ttf|otf|eot|mp[34]|wav|ogg|webm|mov|zip|gz|tgz|jar|aar|car|riv|glb)$/i; // binário esperado
const VAZIA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'; // árvore vazia do git

function git(raiz, args, opcoes = {}) {
  return execFileSync('git', ['-c', 'core.quotepath=off', ...args], { cwd: raiz, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opcoes });
}
const listar = (raiz, args) => git(raiz, args).toString('utf8').split('\0').filter(Boolean);

function temCommit(raiz) {
  try {
    git(raiz, ['rev-parse', '--verify', '-q', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}

const DIFF = ['--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '--submodule=short'];

// Arquivos mudados, com o modo e o objeto novo de cada um. Link fica de fora. Submódulo é avisado.
function mudados(raiz, refs, pulados) {
  const campos = listar(raiz, ['diff', '--raw', '-z', '--no-abbrev', ...DIFF, '--diff-filter=ACMT', ...refs, '--']);
  const saida = new Map();
  for (let i = 0; i + 1 < campos.length; i += 2) {
    const [, modo, , objeto] = campos[i].split(' ');
    if (modo.startsWith('100')) saida.set(campos[i + 1], objeto);
    else if (modo === '160000') pulados.push({ arquivo: campos[i + 1], motivo: 'é outro repositório git' });
  }
  return saida;
}

function linhasDoTrecho(texto) {
  const linhas = new Set();
  if (/^old mode /m.test(texto) && !/^index /m.test(texto)) return linhas; // só mudou a permissão
  for (const m of texto.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    const total = m[2] === undefined ? 1 : Number(m[2]);
    for (let i = 0; i < total; i += 1) linhas.add(Number(m[1]) + i);
  }
  // Sem trecho não dá para saber o que mudou: vale o arquivo inteiro.
  return /^@@ /m.test(texto) ? linhas : null;
}

// --text: sem isso, uma linha "*.js binary" no .gitattributes esconderia a mudança.
function linhasNovas(raiz, refs, arquivos) {
  const rodar = (extra) => git(raiz, ['diff', '-U0', '--text', ...DIFF, '--diff-filter=ACMT', ...refs, '--', ...extra]).toString('latin1');
  const estados = listar(raiz, ['diff', '-z', '--name-status', ...DIFF, '--diff-filter=ACMT', ...refs, '--']);
  const nomes = estados.filter((_, i) => i % 2);
  const trocouTipo = estados.some((e, i) => i % 2 === 0 && e === 'T'); // sai em dois blocos e desalinha
  const partes = rodar([]).split(/^diff --git /m).slice(1);
  if (!trocouTipo && partes.length === nomes.length) return new Map(nomes.map((n, i) => [n, linhasDoTrecho(partes[i])]));
  return new Map(arquivos.map((a) => [a, linhasDoTrecho(rodar([`:(literal)${a}`]))]));
}

function lerDisco(raiz, arquivos, pulados) {
  const saida = new Map();
  for (const a of arquivos) {
    const completo = path.join(raiz, a);
    const info = fs.lstatSync(completo, { throwIfNoEntry: false });
    if (!info) pulados.push({ arquivo: a, motivo: 'está no git, mas não abriu no disco' });
    if (info?.isDirectory() && !pulados.some((p) => p.arquivo === a)) pulados.push({ arquivo: a, motivo: 'é outro repositório git' });
    if (!info?.isFile()) continue; // apagado, link ou outro repositório
    saida.set(a, () => (info.size > LIMITE ? null : fs.readFileSync(completo)));
  }
  return saida;
}

function lerObjetos(raiz, objetos) {
  const lista = [...new Set(objetos.values())];
  if (!lista.length) return new Map();
  const pedir = (tipo, ids) => git(raiz, ['cat-file', tipo], { input: `${ids.join('\n')}\n`, stdio: ['pipe', 'pipe', 'pipe'] });
  const cabem = pedir('--batch-check', lista).toString('utf8').trim().split('\n').map((l) => l.split(' ')).filter((l) => l[1] === 'blob' && Number(l[2]) <= LIMITE).map((l) => l[0]);
  const dados = new Map();
  for (let i = 0; i < cabem.length; i += 40) {
    const bruto = pedir('--batch', cabem.slice(i, i + 40));
    for (let pos = 0; pos < bruto.length;) {
      const fim = bruto.indexOf(10, pos);
      const [id, , tamanho] = bruto.subarray(pos, fim).toString('utf8').split(' ');
      dados.set(id, bruto.subarray(fim + 1, fim + 1 + Number(tamanho)));
      pos = fim + 2 + Number(tamanho);
    }
  }
  return new Map([...objetos].map(([a, id]) => [a, () => dados.get(id) ?? null]));
}

// Devolve as leituras possíveis do texto, ou null se for binário. O PowerShell 5.1 grava UTF-16 por padrão.
// A marca de UTF-16 pode ser falsa, num arquivo que o programa lê como UTF-8: valem as duas leituras.
function decodificar(dados) {
  const marca = dados[0] === 0xff && dados[1] === 0xfe ? 'utf-16le' : dados[0] === 0xfe && dados[1] === 0xff ? 'utf-16be' : null;
  if (marca) return [new TextDecoder(marca).decode(dados), dados.toString('utf8')];
  return dados.subarray(0, 8000).includes(0) ? null : [dados.toString('utf8')];
}

// "assume-unchanged" e "skip-worktree" fazem o git esconder a mudança.
const escondidos = (raiz) => listar(raiz, ['ls-files', '-v', '-z']).filter((l) => /^[a-z] /.test(l) || (l[0] === 'S' && fs.existsSync(path.join(raiz, l.slice(2))))).map((l) => l.slice(2));

export function varrer({ raiz = RAIZ, modo = 'tudo', base = null } = {}) {
  const topo = git(raiz, ['rev-parse', '--show-prefix']).toString('utf8').trim();
  if (topo) throw new Error('o kit precisa estar instalado na raiz do repositório git');

  const config = lerConfig(raiz);
  const cabeca = () => (temCommit(raiz) ? 'HEAD' : VAZIA);
  const pulados = [];
  const dispensas = [];
  const ignorados = {};
  let leitores;
  let linhas = new Map();

  if (modo === 'tudo') {
    leitores = lerDisco(raiz, new Set(listar(raiz, ['ls-files', '-z', '-c', '-o', '--exclude-standard'])), pulados);
  } else if (modo === 'alterados') {
    const refs = [cabeca()];
    const nomes = [...mudados(raiz, refs, pulados).keys()];
    linhas = linhasNovas(raiz, refs, nomes);
    for (const a of escondidos(raiz)) pulados.push({ arquivo: a, motivo: 'marcado para o git não ver mudança' });
    leitores = lerDisco(raiz, new Set([...nomes, ...listar(raiz, ['ls-files', '-z', '-o', '--exclude-standard'])]), pulados);
  } else if (modo === 'preparados' || modo === 'base') {
    let refs = ['--cached', modo === 'preparados' ? cabeca() : ''];
    if (modo === 'base') {
      if (base !== '@{upstream}' && !/^[A-Za-z0-9][\w./-]*$/.test(base ?? '')) throw new Error('referência de base inválida');
      refs = [git(raiz, ['merge-base', base, 'HEAD']).toString('utf8').trim(), 'HEAD'];
    }
    const objetos = mudados(raiz, refs, pulados);
    linhas = linhasNovas(raiz, refs, [...objetos.keys()]);
    leitores = lerObjetos(raiz, objetos);
  } else {
    throw new Error(`modo desconhecido: ${modo}`);
  }

  const achados = [];
  let lidos = 0;
  for (const [arquivo, ler] of leitores) {
    const entrada = ignorado(arquivo, config);
    if (entrada && entrada !== true) ignorados[entrada] = (ignorados[entrada] ?? 0) + 1;
    // Pasta ignorada não esconde arquivo de segredo. Só o caminho exato dispensa.
    if (ehArquivoSecreto(arquivo) && !(entrada && !String(entrada).endsWith('/'))) achados.push(achadoArquivoSecreto(arquivo));
    if (entrada) continue;
    const dados = ler();
    const textos = dados && decodificar(dados);
    if (!textos) {
      const motivo = dados ? 'parece binário' : 'maior que 5 MB';
      const ext = extensao(arquivo);
      if ((EXT_CODIGO.has(ext) && (dados || !/\.ipynb$/i.test(arquivo))) || (dados && EXT_TEXTO.has(ext))) achados.push(achadoNaoLido(arquivo, motivo));
      else if (!dados || !MIDIA.test(arquivo)) pulados.push({ arquivo, motivo });
      continue;
    }
    lidos += 1;
    // Em UTF-16 o git conta linhas de outro jeito: vale o arquivo inteiro.
    for (const texto of textos) achados.push(...analisar(arquivo, texto, textos.length > 1 ? null : linhas.get(arquivo) ?? null, dispensas));
  }
  return { achados, pulados, dispensas, ignorados, lidos };
}

function principal(args) {
  const modos = { '--tudo': 'tudo', '--alterados': 'alterados', '--preparados': 'preparados', '--base': 'base' };
  const json = args.includes('--json');
  const resto = args.filter((a) => a !== '--json');
  const modo = resto.length ? modos[resto[0]] : 'tudo';
  if (!modo || resto.length > (modo === 'base' ? 2 : 1)) {
    console.error('Uso: node .securecode/guard/varrer.mjs [--tudo | --alterados | --preparados | --base <ref>] [--json]');
    return 2;
  }
  const r = varrer({ modo, base: resto[1] });
  const bloqueios = r.achados.filter((a) => a.nivel === 'bloqueia').length;
  if (json) console.log(JSON.stringify(r, null, 2));
  else {
    if (r.achados.length) console.log(formatar(r.achados));
    for (const p of r.pulados) console.log(`[NÃO ANALISADO] ${nomeLimpo(p.arquivo)}: ${p.motivo}`);
    for (const d of r.dispensas) console.log(`[DISPENSADO] ${d.id} ${nomeLimpo(d.arquivo)}:${d.linha}`);
    for (const [entrada, n] of Object.entries(r.ignorados)) console.log(`[IGNORADO] ${n} arquivo(s) por "${nomeLimpo(entrada)}" em .securecode/config.json`);
    console.log(`SecureCode: ${r.lidos} arquivo(s) lido(s), ${bloqueios} bloqueio(s), ${r.achados.length - bloqueios} aviso(s).`);
    if (!r.lidos) console.log('Nada foi conferido. Se já houve commit, use --base <branch de destino>.');
  }
  return bloqueios ? 1 : 0;
}

function chamadoDireto() {
  // Importado pelo hook, argv[1] pode ser só o nome do agente.
  const p = process.argv[1];
  return Boolean(p && fs.existsSync(p) && fs.realpathSync.native(fileURLToPath(import.meta.url)) === fs.realpathSync.native(p));
}

if (chamadoDireto()) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (erro) {
    console.error(`SecureCode: a varredura não pôde rodar: ${erro.message}`);
    process.exitCode = 2;
  }
}
