// O que o git guarda: nomes, tipo de cada item e para onde cada link aponta. Link nunca é seguido para ler, só para saber se o destino é lido à parte.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ESTRANHO } from './motor.mjs';

export const LIMITE = 5 * 1024 * 1024;
const AMOSTRA = 8192;
const LOTE = 64 * 1024 * 1024;
const ITENS_DE_LINK = 100_000;
const PASSOS = 1_000_000; // teto para seguir links, contra projeto hostil

export function git(raiz, args, opcoes = {}) {
  return execFileSync('git', ['-c', 'core.quotepath=off', ...args], { cwd: raiz, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opcoes });
}

// Nome fora do UTF-8: dois nomes diferentes virariam o mesmo texto, e um esconderia o outro.
const texto = (bytes) => { const t = bytes.toString('utf8'); return t.startsWith(ESTRANHO) || !Buffer.from(t).equals(bytes) ? ESTRANHO + bytes.toString('latin1') : t; };
export const nomeEstranho = (arquivo) => arquivo.startsWith(ESTRANHO);

// Com separador, devolve pares: o que vem antes dele e o nome.
export function listar(raiz, args, separador = null) {
  const bruto = git(raiz, args), saida = [];
  for (let i = 0; i < bruto.length;) {
    const fim = bruto.indexOf(0, i), campo = bruto.subarray(i, fim < 0 ? bruto.length : fim);
    i += campo.length + 1;
    if (!campo.length) continue;
    if (!separador) { saida.push(texto(campo)); continue; }
    const c = campo.indexOf(separador);
    saida.push([campo.toString('latin1', 0, c), texto(campo.subarray(c + 1))]);
  }
  return saida;
}

const ligado = (raiz, chave) => { try { return git(raiz, ['config', '--type=bool', '--default=true', '--get', chave]).toString().trim() === 'true'; } catch { return true; } };

// Objeto grande vem só com o começo, em { amostra }, para saber se é binário.
export function lerObjetos(raiz, ids) {
  const lista = [...new Set(ids)], dados = new Map();
  if (!lista.length) return dados;
  const pedir = (tipo, l) => git(raiz, ['cat-file', tipo], { input: `${l.join('\n')}\n`, stdio: ['pipe', 'pipe', 'pipe'] });
  const lotes = [];
  let soma = Infinity;
  for (const l of pedir('--batch-check', lista).toString('utf8').trim().split('\n')) {
    const [id, tipo, tamanho] = l.split(' ');
    if (tipo !== 'blob') continue;
    if (Number(tamanho) > LIMITE) { dados.set(id, { amostra: spawnSync('git', ['cat-file', 'blob', id], { cwd: raiz, maxBuffer: AMOSTRA, stdio: ['ignore', 'pipe', 'ignore'] }).stdout ?? Buffer.alloc(0) }); continue; }
    if (soma + Number(tamanho) > LOTE) { lotes.push([]); soma = 0; }
    lotes.at(-1).push(id);
    soma += Number(tamanho) + 100;
  }
  for (const lote of lotes) {
    const bruto = pedir('--batch', lote);
    for (let pos = 0; pos < bruto.length;) {
      const fim = bruto.indexOf(10, pos);
      const [id, , tamanho] = bruto.subarray(pos, fim).toString('utf8').split(' ');
      dados.set(id, bruto.subarray(fim + 1, fim + 1 + Number(tamanho)));
      pos = fim + 2 + Number(tamanho);
    }
  }
  return dados;
}

export function lerArquivo(completo, tamanho) {
  if (tamanho <= LIMITE) return fs.readFileSync(completo);
  const amostra = Buffer.alloc(AMOSTRA), f = fs.openSync(completo, 'r');
  try { return { amostra: amostra.subarray(0, fs.readSync(f, amostra, 0, AMOSTRA, 0)) }; } finally { fs.closeSync(f); }
}

// `origem`: 'disco' (com o que ainda não está no git), 'indice' ou 'HEAD'.
export function arvore(raiz, origem) {
  const itens = new Map();
  const entradas = origem === 'HEAD' ? listar(raiz, ['ls-tree', '-r', '-z', '--full-tree', 'HEAD'], '\t').map(([c, n]) => [c.split(' ')[0], c.split(' ')[2], n]) : listar(raiz, ['ls-files', '-s', '-z'], '\t').map(([c, n]) => [...c.split(' ').slice(0, 2), n]);
  for (const [modo, objeto, nome] of entradas) itens.set(nome, { modo, objeto });
  const disco = origem === 'disco';
  if (disco) for (const n of listar(raiz, ['ls-files', '-z', '-o', '--exclude-standard'])) itens.set(n, {});
  const links = ligado(raiz, 'core.symlinks');

  // No disco sem diferença de maiúscula, dois nomes do git podem ser um arquivo só.
  const repetidos = new Set();
  if (disco) {
    const grupos = Map.groupBy(itens.keys(), (n) => n.normalize('NFC').toLowerCase());
    for (const g of grupos.values()) {
      if (g.length < 2) continue;
      const vistos = new Map();
      for (const n of g) { const s = fs.lstatSync(path.join(raiz, n), { bigint: true, throwIfNoEntry: false }); if (!s) continue; const k = `${s.dev}:${s.ino}`; if (vistos.has(k)) repetidos.add(n).add(vistos.get(k)); vistos.set(k, n); }
    }
  }

  let objetosDeLink = null;
  const tipos = new Map();
  const linkDoGit = (item) => {
    objetosDeLink ??= lerObjetos(raiz, [...itens.values()].filter((i) => i.modo === '120000').map((i) => i.objeto));
    const d = objetosDeLink.get(item.objeto);
    return { tipo: 'link', destino: Buffer.isBuffer(d) ? d.toString('utf8') : null };
  };
  const ver = (arquivo) => {
    const item = itens.get(arquivo);
    if (!item) return null;
    if (!disco) {
      if (item.modo === '160000') return { tipo: 'repo' };
      if (item.modo !== '120000') return { tipo: 'arquivo' };
      return linkDoGit(item);
    }
    if (nomeEstranho(arquivo)) return { tipo: 'estranho' };
    const completo = path.join(raiz, arquivo), info = fs.lstatSync(completo, { throwIfNoEntry: false });
    if (!info) return item.modo === '120000' ? linkDoGit(item) : { tipo: 'ausente' };
    if (info.isSymbolicLink()) { const d = fs.readlinkSync(completo); return { tipo: 'link', destino: process.platform === 'win32' ? d.replace(/\\/g, '/') : d }; }
    if (info.isDirectory()) return { tipo: 'repo' };
    if (!info.isFile()) return { tipo: 'outro' };
    // No Windows sem permissão de criar link, o git grava o destino como texto.
    if (item.modo === '120000' && !links) return { tipo: 'link', destino: info.size > 4096 ? null : fs.readFileSync(completo, 'utf8') };
    return { tipo: 'arquivo', tamanho: info.size };
  };
  const tipo = (arquivo) => { if (!tipos.has(arquivo)) tipos.set(arquivo, ver(arquivo)); return tipos.get(arquivo); };

  let pastas = null, passos = 0;
  const ehPasta = (p) => {
    if (!pastas) { pastas = new Set(['']); for (const n of itens.keys()) for (let i = n.lastIndexOf('/', n.length - 2); i > 0 && !pastas.has(n.slice(0, i)); i = n.lastIndexOf('/', i - 1)) pastas.add(n.slice(0, i)); }
    return pastas.has(p);
  };
  // O destino final, passando por todos os links, se é um item que o git guarda. Se não, null.
  const destino = (arquivo) => {
    let atual = '', saltos = 0;
    const resto = arquivo.split('/').reverse();
    while (resto.length) {
      if (++passos > PASSOS) return null;
      const c = resto.pop();
      if (!c || c === '.') continue;
      if (c === '..') { if (!atual) return null; atual = atual.slice(0, Math.max(0, atual.lastIndexOf('/'))); continue; }
      const p = atual ? `${atual}/${c}` : c, t = tipo(p);
      if (t?.tipo === 'link') {
        const d = t.destino;
        // Barra invertida e "C:" mudam de sentido conforme o sistema.
        if (++saltos > 40 || !d || d.length > 4096 || d.startsWith('/') || /[\\:\0]/.test(d)) return null;
        for (const x of d.split('/').reverse()) resto.push(x);
        continue;
      }
      if (t ? t.tipo !== 'arquivo' || resto.some(Boolean) : !ehPasta(p)) return null;
      atual = p;
    }
    return atual;
  };
  // Itens de uma pasta. Em ordem, os que começam igual ficam juntos. Null se a soma passar do teto.
  let ordem = null, soma = 0;
  const conteudo = (pasta) => {
    ordem ??= [...itens.keys()].sort();
    const inicio = pasta ? `${pasta}/` : '';
    let a = 0, b = ordem.length;
    while (a < b) { const m = (a + b) >> 1; if (ordem[m] < inicio) a = m + 1; else b = m; }
    const saida = [];
    for (; a < ordem.length && ordem[a].startsWith(inicio); a += 1) { if (++soma > ITENS_DE_LINK) return null; saida.push(ordem[a].slice(inicio.length)); }
    return saida;
  };
  return { itens, tipo, destino, conteudo, repetidos };
}
