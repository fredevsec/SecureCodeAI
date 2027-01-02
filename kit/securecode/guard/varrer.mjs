#!/usr/bin/env node
// Varredura do repositório. Saída 0: conferido e sem bloqueio. 1: há bloqueio. 2: a varredura não pôde rodar, ou ficou incompleta.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, analisar, achadoArquivoSecreto, achadoNaoLido, chamadoDireto, ehArquivoSecreto, extensao, formatar, ignorado, lerConfig, nomeLimpo } from './motor.mjs';
import { EXT_CODIGO, EXT_TEXTO } from './regras.mjs';
import { arvore, git, lerArquivo, lerObjetos, listar } from './arvore.mjs';
import { aplicar, derrubados } from './excecoes.mjs';
import { fechar, linkPulado, marcarAceites, mostrarExcecoes, mostrarPulados, mostrarResultado, naoLido, parcial } from './resultado.mjs';

const MIDIA = /\.(?:png|jpe?g|gif|webp|avif|ico|icns|bmp|tiff?|pdf|woff2?|ttf|otf|eot|mp[34]|wav|ogg|webm|mov|zip|gz|tgz|jar|aar|car|riv|glb)$/i; // binário esperado
const VAZIA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'; // árvore vazia do git

function temCommit(raiz) {
  try {
    git(raiz, ['rev-parse', '--verify', '-q', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}

const DIFF = ['--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '--submodule=short', '--ignore-submodules=none']; // o .gitmodules do PR poderia esconder o submódulo

// Arquivos mudados, com o objeto novo de cada um. Link não é seguido: vai para os pulados, como o submódulo.
function mudados(raiz, refs, pulados, ar) {
  const campos = listar(raiz, ['diff', '--raw', '-z', '--no-abbrev', ...DIFF, '--diff-filter=ACMT', ...refs, '--']);
  const saida = new Map();
  for (let i = 0; i + 1 < campos.length; i += 2) {
    const [, modo, , objeto] = campos[i].split(' '), arquivo = campos[i + 1];
    if (modo.startsWith('100')) saida.set(arquivo, objeto);
    else if (modo === '120000') pulados.push(linkPulado(arquivo, ar));
    else pulados.push({ arquivo, motivo: 'é outro repositório git', falta: true });
  }
  return saida;
}

function linhasDoTrecho(texto) {
  const linhas = new Set();
  // Só \n separa linha no git. O ^ com m também pararia em \r, que pode estar no conteúdo.
  if (/\nold mode /.test(texto) && !/\nindex /.test(texto)) return linhas; // só mudou a permissão
  for (const m of texto.matchAll(/\n@@ -\S+ \+(\d+)(?:,(\d+))? @@/g)) {
    const total = m[2] === undefined ? 1 : Number(m[2]);
    for (let i = 0; i < total; i += 1) linhas.add(Number(m[1]) + i);
  }
  // Sem trecho não dá para saber o que mudou: vale o arquivo inteiro.
  return /\n@@ /.test(texto) ? linhas : null;
}

// --text: sem isso, uma linha "*.js binary" no .gitattributes esconderia a mudança.
function linhasNovas(raiz, refs, arquivos) {
  const rodar = (extra) => git(raiz, ['diff', '-U0', '--text', ...DIFF, '--diff-filter=ACM', ...refs, '--', ...extra]).toString('latin1');
  // Troca de tipo sai em dois blocos e desalinharia: fica de fora, e vale o arquivo inteiro.
  const nomes = listar(raiz, ['diff', '-z', '--name-only', ...DIFF, '--diff-filter=ACM', ...refs, '--']);
  const partes = `\n${rodar([])}`.split('\ndiff --git ').slice(1);
  if (partes.length === nomes.length) return new Map(nomes.map((n, i) => [n, linhasDoTrecho(partes[i])]));
  return new Map(arquivos.map((a) => [a, linhasDoTrecho(rodar([`:(literal)${a}`]))]));
}

function lerDisco(raiz, arquivos, pulados, ar) {
  const saida = new Map();
  const foraDoCheckout = parcial(raiz), ditos = new Set(pulados.map((p) => p.arquivo));
  for (const a of arquivos) {
    const p = naoLido(a, ar, foraDoCheckout);
    if (p && !ditos.has(a)) pulados.push(p);
    if (ar.tipo(a)?.tipo === 'arquivo') saida.set(a, () => lerArquivo(path.join(raiz, a), ar.tipo(a).tamanho));
  }
  return saida;
}

// Devolve as leituras possíveis do texto, ou null se for binário. O PowerShell 5.1 grava UTF-16 por padrão.
// A marca de UTF-16 pode ser falsa, num arquivo que o programa lê como UTF-8: valem as duas leituras.
function decodificar(dados) {
  const marca = dados[0] === 0xff && dados[1] === 0xfe ? 'utf-16le' : dados[0] === 0xfe && dados[1] === 0xff ? 'utf-16be' : null;
  if (marca) return [new TextDecoder(marca).decode(dados), dados.toString('utf8')];
  return dados.subarray(0, 8000).includes(0) ? null : [dados.toString('utf8')];
}

const LFS = /^version https?:\/\/[\w.\/-]{1,100}\n(?:ext-|oid )/;
// Mídia pode não ter byte nulo no começo: aí vale o que não é UTF-8. Nos outros, acento em latin1 não faz do texto um binário.
function pareceBinario(amostra, midia) {
  if (decodificar(amostra) === null) return true;
  if (!midia) return false;
  for (let corte = 0; corte < 4; corte += 1) try { new TextDecoder('utf-8', { fatal: true }).decode(amostra.subarray(0, amostra.length - corte)); return false; } catch { /* caractere cortado no fim */ }
  return true;
}

// "assume-unchanged" e "skip-worktree" fazem o git esconder a mudança.
const marcados = (raiz) => listar(raiz, ['ls-files', '-v', '-z'], ' ');
const escondidos = (raiz) => marcados(raiz).filter(([m, a]) => /^[a-z]$/.test(m) || (m === 'S' && fs.existsSync(path.join(raiz, a)))).map(([, a]) => a);

// Achados do arquivo como estava antes da mudança. Arquivo novo não tem.
function achadosDe(raiz, ref, arquivo) {
  let dados;
  try { dados = git(raiz, ['cat-file', 'blob', `${ref}:${arquivo}`]); } catch { return []; }
  return (decodificar(dados) ?? []).slice(0, 1).flatMap((t) => analisar(arquivo, t, null, false));
}

export function varrer({ raiz = RAIZ, modo = 'tudo', base = null } = {}) {
  const topo = git(raiz, ['rev-parse', '--show-prefix']).toString('utf8').trim();
  if (topo) throw new Error('o kit precisa estar instalado na raiz do repositório git');

  const config = lerConfig(raiz);
  const cabeca = () => (temCommit(raiz) ? 'HEAD' : VAZIA);
  const pulados = [];
  const ignorados = {};
  let leitores;
  let linhas = new Map(), antiga = null;

  if (modo === 'tudo') {
    const ar = arvore(raiz, 'disco');
    leitores = lerDisco(raiz, ar.itens.keys(), pulados, ar);
    // Apagado sem avisar ao git, ou com nome que este sistema não grava: vale o que está no git.
    const ausentes = pulados.filter((p) => p.ausente).map((p) => p.arquivo), dados = lerObjetos(raiz, ausentes.map((a) => ar.itens.get(a).objeto));
    for (const a of ausentes) leitores.set(a, () => dados.get(ar.itens.get(a).objeto) ?? null);
    for (const p of pulados) if (p.ausente) { delete p.ausente; p.motivo = 'não está no disco. Foi lido como está no git'; }
  } else if (modo === 'alterados') {
    const refs = [cabeca()];
    antiga = refs[0];
    const ar = arvore(raiz, 'disco');
    const nomes = [...mudados(raiz, refs, pulados, ar).keys()];
    linhas = linhasNovas(raiz, refs, nomes);
    for (const a of escondidos(raiz)) pulados.push({ arquivo: a, motivo: 'marcado para o git não ver mudança', falta: true });
    leitores = lerDisco(raiz, new Set([...nomes, ...listar(raiz, ['ls-files', '-z', '-o', '--exclude-standard'])]), pulados, ar);
  } else if (modo === 'preparados' || modo === 'base') {
    let refs = ['--cached', modo === 'preparados' ? cabeca() : ''];
    if (modo === 'base') {
      if (base !== '@{upstream}' && !/^[A-Za-z0-9][\w./-]*$/.test(base ?? '')) throw new Error('referência de base inválida');
      refs = [git(raiz, ['merge-base', base, 'HEAD']).toString('utf8').trim(), 'HEAD'];
    }
    antiga = modo === 'base' ? refs[0] : cabeca();
    if (modo === 'preparados') for (const a of new Set(listar(raiz, ['ls-files', '-u', '-z'], '\t').map(([, n]) => n))) pulados.push({ arquivo: a, motivo: 'está em conflito', falta: true });
    const objetos = mudados(raiz, refs, pulados, arvore(raiz, modo === 'base' ? 'HEAD' : 'indice'));
    linhas = linhasNovas(raiz, refs, [...objetos.keys()]);
    const dados = lerObjetos(raiz, objetos.values());
    leitores = new Map([...objetos].map(([a, id]) => [a, () => dados.get(id) ?? null]));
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
    const grande = !Buffer.isBuffer(dados);
    const textos = grande ? null : decodificar(dados);
    if (!textos) {
      const motivo = !dados ? 'o git não entregou o conteúdo' : grande ? 'maior que 5 MB' : 'parece binário';
      const ext = extensao(arquivo), midia = MIDIA.test(arquivo);
      // O nome não basta: texto com nome de PDF continua sendo texto.
      const binario = grande ? Boolean(dados) && !EXT_TEXTO.has(ext) && pareceBinario(dados.amostra, midia) : true;
      if ((EXT_CODIGO.has(ext) && (!grande || !/\.ipynb$/i.test(arquivo))) || (!grande && EXT_TEXTO.has(ext))) achados.push(achadoNaoLido(arquivo, motivo));
      else if (!binario) pulados.push({ arquivo, motivo, falta: true });
      else if (!midia) pulados.push({ arquivo, motivo: grande ? 'parece binário, e é maior que 5 MB' : motivo });
      continue;
    }
    // Sem baixar o LFS, só o ponteiro é lido. O texto dele ainda passa pelas regras: o cabeçalho pode ser falso.
    if (LFS.test(textos[0]) && !MIDIA.test(arquivo)) pulados.push({ arquivo, motivo: 'está no Git LFS, e só o ponteiro foi lido', falta: true });
    else lidos += 1;
    // Em UTF-16 o git conta linhas de outro jeito: vale o arquivo inteiro.
    const novas = textos.length > 1 ? null : linhas.get(arquivo) ?? null;
    for (const texto of textos) {
      const novos = analisar(arquivo, texto, novas, false);
      achados.push(...novos);
      if (!novas || !config.excecoes?.some((e) => e.caminho === arquivo)) continue;
      const ja = new Set(novos.map((a) => `${a.id}:${a.linha}`));
      achados.push(...derrubados(analisar(arquivo, texto, null, false), achadosDe(raiz, antiga, arquivo), config, arquivo).filter((a) => !ja.has(`${a.id}:${a.linha}`)));
    }
  }
  const r = aplicar(achados, config, { minhas: (id) => !/^(?:FLX|AUZ)-/.test(id) });
  // Só a leitura completa sabe o que sobrou no registro.
  r.semUso = modo === 'tudo' ? r.semUso.map((e) => (ignorado(e.arquivo, config) ? { ...e, ignorado: true } : e)) : [];
  return { ...r, pulados: marcarAceites(pulados, config), ignorados, lidos };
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
  const resultado = fechar({ raiz: RAIZ, programa: 'varrer', modo: modo === 'base' ? `base ${resto[1]}` : modo, conferidos: r.lidos, bloqueios, faltas: r.pulados.filter((p) => p.falta).length, aceitos: r.pulados.filter((p) => p.aceito).length, excecoes: r.excecoes.length });
  if (json) console.log(JSON.stringify({ resultado, ...r }, null, 2));
  else {
    if (r.achados.length) console.log(formatar(r.achados));
    mostrarPulados(r.pulados);
    mostrarExcecoes(r);
    for (const [entrada, n] of Object.entries(r.ignorados)) console.log(`[IGNORADO] ${n} arquivo(s) por "${nomeLimpo(entrada)}" em .securecode/config.json`);
    console.log(`SecureCode: ${r.lidos} arquivo(s) lido(s), ${bloqueios} bloqueio(s), ${r.achados.length - bloqueios} aviso(s).`);
    if (!r.lidos) console.log('Nada foi conferido. Se já houve commit, use --base <branch de destino>.');
    mostrarResultado(resultado);
  }
  return resultado.codigo;
}

if (chamadoDireto(import.meta.url)) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (erro) {
    console.error(`SecureCode: a varredura não pôde rodar: ${erro.message}`);
    process.exitCode = 2;
  }
}
