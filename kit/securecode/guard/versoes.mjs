#!/usr/bin/env node
// Confere as dependências diretas no Snyk e na OSV e indica a versão mais nova sem falha conhecida. As indiretas são conferidas na OSV. Não altera nada.
// Único programa do kit que usa a rede. Só saem nome e versão de pacote público, e só para os endereços de HOSTS.
// Com o modo offline ligado, nada sai: o que dependia de consulta fica como não conferido.
// Saída 0: nada que bloqueie. 1: há versão com falha conhecida, retirada ou não fixada. 2: a conferência não pôde ser feita, ou ficou incompleta.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { RAIZ, acharPrograma, barras, chamadoDireto, lerConfig, nomeLimpo } from './motor.mjs';
import { NOMES, VERSAO, dependencias, normalPypi } from './pacotes.mjs';
import { aceitar, fechar, marcarAceites, mostrarPulados, mostrarResultado } from './resultado.mjs';

const SNYK = { us: 'api.snyk.io', us2: 'api.us.snyk.io', eu: 'api.eu.snyk.io', au: 'api.au.snyk.io' };
const HOSTS = new Set(['registry.npmjs.org', 'pypi.org', 'index.crates.io', 'api.osv.dev', ...Object.values(SNYK)]);
const OSV = { npm: 'npm', pypi: 'PyPI', cargo: 'crates.io' };
const DIAS_MINIMOS = 3;
const LIMITE = 80 * 1024 * 1024;
const MAX_CLI = 40;
const API_SNYK = '2025-11-05';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// Ordem do SemVer (npm, cargo) e da PEP 440 (pypi). Cada versão vira uma lista de listas, comparada da esquerda para a direita.
const PEP440 = /^(?:(\d+)!)?(\d+(?:\.\d+)*)(?:[-_.]?(alpha|beta|preview|pre|rc|a|b|c)[-_.]?(\d*))?(?:-(\d+)|[-_.]?(post|rev|r)[-_.]?(\d*))?(?:[-_.]?(dev)[-_.]?(\d*))?(?:\+[\w.-]+)?$/i;
function partes(v, eco) {
  if (eco === 'pypi') {
    const m = PEP440.exec(v);
    if (!m) return null;
    const fase = m[3] ? { a: 0, b: 1 }[m[3][0].toLowerCase()] ?? 2 : m[8] && !m[5] && !m[6] ? -1 : 3;
    return { previa: Boolean(m[3] || m[8]), epoca: Number(m[1] ?? 0), n: m[2].split('.').map(Number), resto: [fase, Number(m[4] || 0), m[5] ? Number(m[5]) : m[6] ? Number(m[7] || 0) : -1, m[8] ? Number(m[9] || 0) : Infinity] };
  }
  const m = /^(\d+(?:\.\d+)*)(?:-([\w.-]+))?(?:\+[\w.-]+)?$/.exec(v);
  return m && { previa: Boolean(m[2]), epoca: 0, n: m[1].split('.').map(Number), resto: m[2]?.split('.') ?? null };
}
export function comparar(a, b, eco = 'npm') {
  const [x, y] = [partes(a, eco), partes(b, eco)];
  if (!x || !y) return Number(Boolean(x)) - Number(Boolean(y));
  if (x.epoca !== y.epoca) return x.epoca - y.epoca;
  for (let i = 0; i < Math.max(x.n.length, y.n.length); i++) if ((x.n[i] ?? 0) !== (y.n[i] ?? 0)) return (x.n[i] ?? 0) - (y.n[i] ?? 0);
  if (!x.resto || !y.resto) return Number(!x.resto) - Number(!y.resto); // 1.0.0-rc vem antes de 1.0.0
  for (let i = 0; i < Math.max(x.resto.length, y.resto.length); i++) {
    const [p, q] = [x.resto[i], y.resto[i]];
    if (p === q) continue;
    if (p === undefined || q === undefined) return p === undefined ? -1 : 1;
    const [np, nq] = [p, q].map((k) => typeof k === 'number' || /^\d+$/.test(k));
    if (np && nq) { if (Number(p) !== Number(q)) return Number(p) < Number(q) ? -1 : 1; } else return np ? -1 : nq ? 1 : p < q ? -1 : 1;
  }
  return 0;
}
const estavel = (v, eco) => partes(v, eco)?.previa === false;
// Mesma linha: mesmo número maior. Em 0.x, o número do meio também pode quebrar.
export const linha = (v, eco = 'npm') => { const p = partes(v, eco); if (!p) return v; const [a, b = 0] = p.n; return `${p.epoca}!${a === 0 ? `0.${b}` : a}`; };

// ---------- rede
// Liga pela configuração do projeto, pela variável da máquina ou pela opção. Uma não desliga a outra, e valor estranho liga.
let semRede = false;
export const offline = (config, ambiente = process.env) => config.offline === true || !['', '0'].includes((ambiente.SECURECODE_OFFLINE ?? '').trim());
export async function buscarNaRede(url, { corpo, cabecalhos = {}, metodo } = {}) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.port || u.username || !HOSTS.has(u.hostname)) throw new Error('endereço fora da lista permitida');
  if (semRede || offline(lerConfig())) throw new Error('o modo offline está ligado, e nada é enviado');
  for (let tentativa = 0; ; tentativa++) {
    let r;
    try {
      r = await fetch(u, {
        method: metodo ?? (corpo ? 'POST' : 'GET'), redirect: 'error', signal: AbortSignal.timeout(45_000),
        headers: { accept: 'application/json', 'user-agent': 'securecode', ...(corpo ? { 'content-type': 'application/json' } : {}), ...cabecalhos },
        body: corpo ? JSON.stringify(corpo) : undefined,
      });
    } catch {
      if (tentativa < 2) { await espera(1000 * (tentativa + 1)); continue; }
      throw new Error(`${u.hostname} não respondeu`);
    }
    if ((r.status === 429 || r.status >= 500) && tentativa < 2) {
      await r.body?.cancel();
      await espera(Math.min(Number(r.headers.get('retry-after')) || 2 * (tentativa + 1), 30) * 1000);
      continue;
    }
    const data = r.headers.get('last-modified');
    if (metodo === 'HEAD' || !r.ok) { await r.body?.cancel(); return { status: r.status, data, texto: '' }; }
    const partes = [];
    let total = 0;
    for await (const p of r.body) {
      total += p.length;
      if (total > LIMITE) throw new Error(`${u.hostname} respondeu mais do que o limite`);
      partes.push(p);
    }
    return { status: r.status, data, texto: Buffer.concat(partes).toString('utf8') };
  }
}

async function emParalelo(lista, n, fn) {
  const saida = new Array(lista.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; saida[k] = await fn(lista[k]); } }));
  return saida;
}

// ---------- registros oficiais: [{ versao, data }] da mais nova para a mais velha, sem prévia nem retirada
async function versoesDoRegistro(eco, nome, buscar) {
  const ler = async (url, cabecalhos) => {
    const r = await buscar(url, { cabecalhos });
    if (r.status === 404 || r.status === 410) return null;
    if (r.status !== 200) throw new Error(`o registro ${eco} respondeu ${r.status}`);
    return r.texto;
  };
  let todas = [], teto = null;
  if (eco === 'npm') {
    const t = await ler(`https://registry.npmjs.org/${nome.replace('/', '%2F')}`, { accept: 'application/vnd.npm.install-v1+json' });
    if (t === null) return null;
    const j = JSON.parse(t);
    todas = Object.entries(j.versions ?? {}).map(([versao, d]) => ({ versao, ruim: d.deprecated ? 'descontinuada' : false, pacote: d.dist?.tarball }));
    teto = j['dist-tags']?.latest;
  } else if (eco === 'pypi') {
    const t = await ler(`https://pypi.org/pypi/${nome.toLowerCase().replace(/[-_.]+/g, '-')}/json`);
    if (t === null) return null;
    todas = Object.entries(JSON.parse(t).releases ?? {}).map(([versao, arq]) => ({ versao, ruim: !arq.length || arq.every((a) => a.yanked) ? 'retirada' : false, data: arq[0]?.upload_time_iso_8601 }));
  } else {
    const n = nome.toLowerCase();
    const pasta = n.length < 3 ? `${n.length}` : n.length === 3 ? `3/${n[0]}` : `${n.slice(0, 2)}/${n.slice(2, 4)}`;
    const t = await ler(`https://index.crates.io/${pasta}/${n}`);
    if (t === null) return null;
    todas = t.trim().split('\n').map((l) => JSON.parse(l)).map((d) => ({ versao: d.vers, ruim: d.yanked ? 'retirada' : false, data: d.pubtime }));
  }
  todas = todas.filter((v) => VERSAO.test(v.versao));
  const boas = todas.filter((v) => !v.ruim && estavel(v.versao, eco)).sort((a, b) => comparar(b.versao, a.versao, eco));
  return { todas, boas, teto: teto && VERSAO.test(teto) ? teto : boas[0]?.versao };
}

async function idadeEmDias(v, buscar, agora) {
  let data = v.data;
  if (!data && v.pacote && URL.canParse(v.pacote) && new URL(v.pacote).hostname === 'registry.npmjs.org') data = (await buscar(v.pacote, { metodo: 'HEAD' })).data;
  const t = Date.parse(data ?? '');
  return Number.isNaN(t) ? null : (agora - t) / 86_400_000;
}

// ---------- bases de falhas
async function falhasNaOsv(consultas, buscar) {
  const mapa = new Map(consultas.map((c) => [`${c.eco}:${c.nome}@${c.versao}`, []]));
  let fila = consultas.map((c) => ({ c }));
  while (fila.length) {
    const bloco = fila.slice(0, 500);
    fila = fila.slice(500);
    const r = await buscar('https://api.osv.dev/v1/querybatch', { corpo: { queries: bloco.map(({ c, pagina }) => ({ package: { name: c.nome, ecosystem: OSV[c.eco] }, version: c.versao, ...(pagina ? { page_token: pagina } : {}) })) } });
    if (r.status !== 200) throw new Error(`a OSV respondeu ${r.status}`);
    const { results } = JSON.parse(r.texto);
    if (!Array.isArray(results) || results.length !== bloco.length) throw new Error('a OSV devolveu resposta incompleta');
    bloco.forEach(({ c, n = 0 }, k) => {
      const { vulns = [], next_page_token: pagina, ...estranho } = results[k] ?? { nulo: true };
      if (!Array.isArray(vulns) || vulns.some((v) => typeof v?.id !== 'string') || Object.keys(estranho).length) throw new Error('a OSV devolveu resposta que não entendi');
      mapa.get(`${c.eco}:${c.nome}@${c.versao}`).push(...vulns.map((v) => v.id));
      if (pagina && n >= 20) throw new Error('a OSV paginou além do limite');
      if (pagina) fila.push({ c, pagina, n: n + 1 });
    });
  }
  return mapa;
}

// API do Snyk (plano Enterprise). Token só por variável de ambiente, só para o endereço oficial da região.
export function snykPelaApi(ambiente, buscar) {
  const token = ambiente.SNYK_TOKEN, org = ambiente.SNYK_ORG_ID;
  if (!token || !org) return null;
  const host = SNYK[ambiente.SNYK_REGIAO || 'us'];
  if (!host) throw new Error('SNYK_REGIAO precisa ser us, us2, eu ou au');
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(org)) throw new Error('SNYK_ORG_ID não é um identificador válido');
  if (/[^\x21-\x7e]/.test(token)) throw new Error('SNYK_TOKEN tem caractere inválido');
  let fila = Promise.resolve();
  const consultar = async ({ eco, nome, versao }) => {
    const minha = fila;
    fila = minha.then(() => espera(350)); // limite oficial: 180 por minuto
    await minha;
    const purl = `pkg:${eco}/${nome.startsWith('@') ? `%40${nome.slice(1)}` : nome}@${versao}`;
    const r = await buscar(`https://${host}/rest/orgs/${org}/packages/${encodeURIComponent(purl)}/issues?version=${API_SNYK}&limit=1000`, { cabecalhos: { authorization: `token ${token}`, accept: 'application/vnd.api+json' } });
    if (r.status === 404) return null;
    if (r.status === 401) throw new Error('o Snyk recusou o token (401). Confira o token e a SNYK_REGIAO');
    if (r.status === 403) throw new Error('o Snyk negou o acesso (403). A API exige plano Enterprise');
    if (r.status !== 200) throw new Error(`o Snyk respondeu ${r.status}`);
    const { data } = JSON.parse(r.texto);
    if (!Array.isArray(data)) throw new Error('o Snyk devolveu resposta incompleta');
    return data.map((d) => ({ id: String(d.id), gravidade: d.attributes?.effective_severity_level }));
  };
  return { nome: 'API do Snyk', destino: `${host} (API do Snyk, com o identificador da sua organização)`, consultar, obrigatorio: true };
}

// Programa do Snyk já autenticado (serve no plano gratuito). Só npm. Roda em pasta vazia, para o projeto não influir.
export function snykPeloPrograma(raiz) {
  const programa = acharPrograma(raiz, process.platform === 'win32' ? ['snyk.exe', 'node_modules/snyk/bin/snyk'] : ['snyk']);
  if (!programa) return null;
  let usados = 0, livres = 5;
  const fila = [];
  const consultar = async ({ eco, nome, versao }) => {
    if (eco !== 'npm') return null;
    if (usados >= MAX_CLI) { fonte.cortou = true; return null; }
    usados++;
    if (livres > 0) livres--; else await new Promise((ok) => fila.push(ok));
    const vazia = fs.mkdtempSync(path.join(os.tmpdir(), 'securecode-snyk-'));
    try {
      const alvo = ['test', `${nome}@${versao}`, '--json'];
      const [cmd, args] = barras(programa).endsWith('/bin/snyk') && process.platform === 'win32' ? [process.execPath, [programa, ...alvo]] : [programa, alvo];
      const texto = await new Promise((ok) => execFile(cmd, args, { cwd: vazia, timeout: 90_000, maxBuffer: LIMITE, windowsHide: true, env: { ...process.env, SNYK_DISABLE_ANALYTICS: '1' } }, (_e, saida) => ok(saida)));
      const j = JSON.parse(texto);
      if (j.error || !Array.isArray(j.vulnerabilities)) {
        if (/couldn't find the requested package/i.test(j.error ?? '')) return null;
        throw new Error('o programa snyk não respondeu. Rode "snyk auth" ou confira a cota do plano');
      }
      return [...new Map(j.vulnerabilities.filter((v) => v.packageName === nome).map((v) => [v.id, { id: String(v.id), gravidade: v.severity }])).values()];
    } catch (e) {
      throw e instanceof SyntaxError ? new Error('o programa snyk não respondeu') : e;
    } finally {
      fs.rmSync(vazia, { recursive: true, force: true });
      if (fila.length) fila.shift()(); else livres++;
    }
  };
  const fonte = { nome: 'programa snyk', destino: `serviço do Snyk, pelo programa instalado (até ${MAX_CLI} consultas)`, consultar, obrigatorio: false };
  return fonte;
}

// ---------- escolha
export async function conferir(itens, { buscar = buscarNaRede, snyk = null, agora = Date.now() } = {}) {
  const avisos = new Set();
  const registros = await emParalelo(itens, 6, (i) => versoesDoRegistro(i.eco, i.nome, buscar));
  // 3.0 e 3.0.0 são a mesma versão no PyPI: vale o nome que está no registro.
  const publicadas = itens.map((i, k) => (i.versao && registros[k] ? registros[k].todas.find((v) => v.versao === i.versao) ?? registros[k].todas.find((v) => i.eco === 'pypi' && comparar(v.versao, i.versao, 'pypi') === 0 && partes(v.versao, 'pypi')) : null));
  itens = itens.map((i, k) => (publicadas[k] ? { ...i, versao: publicadas[k].versao } : i));
  const listas = itens.map((i, k) => {
    const r = registros[k];
    if (!r) return null;
    const acima = i.versao ? r.boas.filter((v) => comparar(v.versao, i.versao, i.eco) >= 0) : r.boas;
    // Quem já está em prévia também precisa saber da prévia mais nova. A estável vem antes.
    const previas = i.versao && !estavel(i.versao, i.eco) ? r.todas.filter((v) => !v.ruim && !estavel(v.versao, i.eco) && comparar(v.versao, i.versao, i.eco) >= 0).sort((a, b) => comparar(b.versao, a.versao, i.eco)) : [];
    return { daLinha: i.versao ? [...acima, ...previas].filter((v) => linha(v.versao, i.eco) === linha(i.versao, i.eco)).slice(0, 15) : [], geral: acima.filter((v) => comparar(v.versao, r.teto, i.eco) <= 0).slice(0, 15) };
  });
  // Pacote que não existe no registro pode ser interno: o nome dele não segue para as bases.
  const consultas = new Map();
  itens.forEach((i, k) => { if (listas[k]) for (const versao of [i.versao, ...[...listas[k].daLinha, ...listas[k].geral].map((v) => v.versao)]) if (versao) consultas.set(`${i.eco}:${i.nome}@${versao}`, { eco: i.eco, nome: i.nome, versao }); });
  const osv = await falhasNaOsv([...consultas.values()], buscar);

  let ativo = snyk, erros = 0;
  const vistos = new Map();
  let consultados = 0, semResposta = 0;
  const noSnyk = (i, versao) => {
    const chave = `${i.eco}:${i.nome}@${versao}`;
    if (!vistos.has(chave)) vistos.set(chave, (async () => {
      if (!ativo) return null;
      try {
        const r = await ativo.consultar({ eco: i.eco, nome: i.nome, versao });
        if (r) consultados++; else semResposta++;
        return r;
      } catch (e) {
        if (ativo?.obrigatorio) throw e;
        avisos.add(`${i.nome}@${versao} ficou sem o Snyk: ${e.message}`);
        if (++erros >= 3) { if (ativo) avisos.add('Snyk desligado nesta conferência depois de 3 erros'); ativo = null; }
        return null;
      }
    })());
    return vistos.get(chave);
  };
  const falhasDe = async (i, versao) => ({ osv: osv.get(`${i.eco}:${i.nome}@${versao}`), snyk: await noSnyk(i, versao) });
  const limpa = (f) => !f.osv.length && !f.snyk?.length;
  const escolher = async (i, lista) => {
    let nova = null, tentativas = 0;
    for (const v of lista) {
      if (osv.get(`${i.eco}:${i.nome}@${v.versao}`).length) continue;
      if (tentativas >= (snyk?.obrigatorio ? 15 : 2)) break; // o programa snyk tem cota: para na segunda reprovada
      if (!limpa(await falhasDe(i, v.versao))) { tentativas++; continue; }
      const dias = await idadeEmDias(v, buscar, agora);
      if (dias === null || dias >= DIAS_MINIMOS) return { versao: v.versao, ...(dias === null ? { semData: true } : {}), ...(nova ? { recente: nova } : {}) };
      nova ??= v.versao;
    }
    if (nova) return { versao: nova, recente: nova };
    // Sem versão limpa entre as mais novas: vale a mais nova, com o que ainda resta nela.
    return lista.length ? { versao: lista[0].versao, restam: await falhasDe(i, lista[0].versao) } : null;
  };
  const resultados = await emParalelo(itens, 4, async (i) => {
    const k = itens.indexOf(i), l = listas[k];
    if (!l) return { ...i, estado: 'inexistente' };
    const [falhas, compativel, maisNova] = await Promise.all([i.versao ? falhasDe(i, i.versao) : null, escolher(i, l.daLinha), escolher(i, l.geral)]);
    if (!i.versao) return { ...i, estado: 'sem-versao', compativel, maisNova };
    const ruim = publicadas[k] ? publicadas[k].ruim : 'retirada';
    const estado = ruim === 'retirada' ? ruim : !limpa(falhas) ? 'falha' : ruim || (l.daLinha[0] && comparar(l.daLinha[0].versao, i.versao, i.eco) > 0 ? 'atrasada' : 'ok');
    return { ...i, estado, falhas, compativel, maisNova };
  });
  if (snyk?.cortou) avisos.add(`o programa snyk foi limitado a ${MAX_CLI} consultas para poupar a cota. O resto ficou só com a OSV`);
  if (semResposta && !snyk?.cortou) avisos.add(`${semResposta} consulta(s) sem resposta do Snyk, que não cobre ou não conhece o pacote. Nelas valeu só a OSV`);
  return { resultados, avisos: [...avisos], snyk: snyk ? { nome: snyk.nome, consultados } : null };
}

// Indiretas: a OSV confere todas, e só as que têm falha vão ao registro para achar a correção.
// Se a trava não prova que o nome é público, o registro confirma antes. O que não existe lá pode ser interno e não segue para a OSV.
const ENDERECO = { npm: (n) => `https://registry.npmjs.org/${n.replace('/', '%2F')}`, pypi: (n) => `https://pypi.org/pypi/${n}/json` };
async function existe({ eco, nome }, buscar) {
  const { status } = await buscar(ENDERECO[eco](nome), { metodo: 'HEAD' });
  if (status !== 200 && status !== 404 && status !== 410) throw new Error(`o registro ${eco} respondeu ${status}`);
  return status === 200;
}
export async function conferirIndiretas(indiretas, { buscar = buscarNaRede, agora = Date.now() } = {}) {
  const nomes = [...new Map(indiretas.filter((i) => i.confirmar).map((i) => [`${i.eco}:${i.nome}`, i])).entries()];
  const respostas = await emParalelo(nomes, 12, ([, i]) => existe(i, buscar));
  const ausentes = new Set(nomes.filter((_, k) => !respostas[k]).map(([k]) => k));
  const sumidas = indiretas.filter((i) => ausentes.has(`${i.eco}:${i.nome}`)).map((i) => ({ ...i, estado: 'inexistente', indireta: true }));
  indiretas = indiretas.filter((i) => !ausentes.has(`${i.eco}:${i.nome}`));
  if (!indiretas.length) return sumidas;
  const osv = await falhasNaOsv(indiretas, buscar);
  const ruins = indiretas.filter((i) => osv.get(`${i.eco}:${i.nome}@${i.versao}`).length);
  if (!ruins.length) return sumidas;
  const { resultados } = await conferir(ruins, { buscar, agora });
  return [...sumidas, ...resultados.map((r) => ({ ...r, indireta: true }))];
}

// ---------- sem rede
// Os nomes que sairiam, e para onde. Serve para a pessoa decidir antes de autorizar.
// As versões mais novas só são conhecidas com a rede, então a saída avisa que elas também seriam consultadas.
export function prever(itens, indiretas, snyk) {
  const destinos = new Map(), seFalha = new Map();
  const por = (destino, i, versao = i.versao, mapa = destinos) => { if (!mapa.has(destino)) mapa.set(destino, new Set()); mapa.get(destino).add(`${i.eco}:${i.nome}${versao ? `@${versao}` : ''}`); };
  const registro = { npm: 'registry.npmjs.org', pypi: 'pypi.org', cargo: 'index.crates.io' };
  for (const i of itens) {
    por(registro[i.eco], i, null);
    por('api.osv.dev', i);
    if (snyk && (snyk.obrigatorio || i.eco === 'npm')) por(snyk.destino, i);
  }
  for (const i of indiretas) {
    por(registro[i.eco], i, null, i.confirmar ? destinos : seFalha);
    por('api.osv.dev', i);
  }
  for (const [destino, nomes] of seFalha) for (const n of nomes) if (destinos.get(destino)?.has(n)) nomes.delete(n);
  const lista = (mapa, extra) => [...mapa].filter(([, nomes]) => nomes.size).map(([destino, nomes]) => ({ destino, ...extra, nomes: [...nomes].sort() }));
  return [...lista(destinos), ...lista(seFalha, { condicao: 'só se a OSV apontar falha' })];
}
// Uma lacuna por arquivo: a pessoa aceita a que outro verificador já cobre. "ignorar" não vale aqui, porque o pacote seria consultado do mesmo jeito.
export function semConsulta(itens, indiretas) {
  const conta = new Map();
  for (const i of [...itens.filter((x) => x.versao || x.onde.includes('consulta')), ...indiretas]) for (const o of i.onde.includes('consulta') ? [`${i.eco}:${i.nome}`] : i.onde) conta.set(o, (conta.get(o) ?? 0) + 1);
  return [...conta].map(([arquivo, n]) => ({ arquivo, motivo: `${n} pacote(s) sem consulta às bases de falhas, porque nada foi enviado`, falta: true }));
}

// ---------- saída
const comando = (i, versao) => ({
  npm: { npm: `npm install --save-exact --ignore-scripts ${i.nome}@${versao}`, pnpm: `pnpm add --save-exact --ignore-scripts ${i.nome}@${versao}`, yarn: `yarn add --exact ${i.nome}@${versao}` }[i.gerente ?? 'npm'],
  pypi: `${i.nome}==${versao}`,
  cargo: i.versao && linha(i.versao, 'cargo') === linha(versao, 'cargo') ? `cargo update -p ${i.nome}@${i.versao} --precise ${versao}` : `cargo add ${i.nome}@=${versao}`,
}[i.eco]);
const TITULO = { falha: 'BLOQUEIA', retirada: 'BLOQUEIA', inexistente: 'BLOQUEIA', descontinuada: 'BLOQUEIA', 'sem-versao': 'FIXE', atrasada: 'ATUALIZE', ok: 'OK' };

const resumo = (f) => {
  const graves = [['critical', 'crítica(s)'], ['high', 'alta(s)']].map(([g, t]) => [f.snyk?.filter((x) => x.gravidade === g).length, t]).filter(([n]) => n).map(([n, t]) => `${n} ${t}`);
  return `${f.osv.length} na OSV${f.snyk ? `, ${f.snyk.length} no Snyk${graves.length ? ` (${graves.join(', ')})` : ''}` : ''}`;
};

// Quem manda na versão da indireta é a direta que a trouxe. Forçar é a segunda opção.
const ACHAR = { npm: { npm: 'npm ls', pnpm: 'pnpm why', yarn: 'yarn why' }, cargo: 'cargo tree -i' };
function formatarIndireta(r) {
  const quem = r.eco === 'npm' ? ACHAR.npm[r.gerente ?? 'npm'] : ACHAR[r.eco];
  const ids = r.falhas?.osv ?? [];
  const l = [`[BLOQUEIA] ${r.eco} ${r.nome} ${r.versao} (indireta) em ${r.onde.slice(0, 3).join(', ')}`];
  if (r.estado === 'retirada') l.push('  Esta versão foi retirada do registro. Pode ter sido comprometida: procure o aviso oficial.');
  if (r.estado === 'inexistente') return `${l[0]}\n  Não existe no registro público, ou é privado nele. Pacote interno: ponha em "pacotesPrivados" de .securecode/config.json. Se não é seu, procure o aviso oficial.`;
  if (ids.length) l.push(`  Falhas conhecidas: ${ids.length} na OSV. Ex.: ${ids.slice(0, 3).join(', ')}`);
  l.push(`  ${quem ? `Ache quem a trouxe com "${quem} ${r.nome}"` : 'Ache quem a trouxe na trava'} e atualize a dependência direta.`);
  const alvo = [r.compativel, r.maisNova].find((x) => x && !x.restam && x.versao !== r.versao);
  if (alvo) l.push(`  Versão limpa: ${alvo.versao}${linha(alvo.versao, r.eco) === linha(r.versao, r.eco) ? '' : ' (outra linha: pode quebrar a direta)'}. Se a direta ainda não a usa, force pela opção do gerenciador (${{ npm: '"overrides" ou "resolutions"', pypi: 'restrição de versão', cargo: 'cargo update --precise' }[r.eco]}) e rode os testes.`);
  else l.push('  Não achei versão limpa. Avalie trocar a dependência direta e registre o risco.');
  return l.join('\n');
}

function formatarItem(r) {
  const l = [`[${TITULO[r.estado]}] ${r.eco} ${r.nome} ${r.versao ?? '(sem versão travada)'} em ${r.onde.slice(0, 3).join(', ')}${r.onde.length > 3 ? ` e mais ${r.onde.length - 3}` : ''}`];
  if (r.estado === 'inexistente') return `${l[0]}\n  Não existe no registro público. Nome errado, ou pacote interno: nesse caso, ponha em "pacotesPrivados" de .securecode/config.json.`;
  if (r.estado === 'retirada') l.push('  Esta versão foi retirada do registro. Pode ter sido comprometida: procure o aviso oficial antes de seguir.');
  if (r.estado === 'descontinuada') l.push('  O autor marcou esta versão como descontinuada, o que às vezes esconde falha ou sequestro. Leia o motivo no registro e troque de versão ou de pacote.');
  if (r.estado === 'sem-versao' && !r.onde.includes('consulta')) l.push('  A versão usada não está fixa nem na trava, então não foi conferida. Fixe e gere a trava.');
  if (r.estado === 'falha') {
    l.push(`  Falhas conhecidas: ${resumo(r.falhas)}. Ex.: ${[...r.falhas.osv, ...(r.falhas.snyk ?? []).map((f) => f.id)].slice(0, 3).join(', ')}`);
  }
  if (r.estado === 'atrasada') l.push('  Nenhuma falha nas bases, mas há correção mais nova na mesma linha. As bases atrasam: atualize.');
  if (r.estado !== 'ok') {
    if (r.versao && !r.compativel) l.push(r.maisNova ? '  A linha não tem versão disponível. Suba de linha.' : '  Não há outra versão para usar. Troque de pacote.');
    else if (r.compativel && r.compativel.versao !== r.versao) l.push(`  Mesma linha: ${comando(r, r.compativel.versao)}`);
    if (r.compativel?.restam) l.push(`  Não achei versão limpa entre as mais novas da linha. Na ${r.compativel.versao} restam ${resumo(r.compativel.restam)}. Confira no aviso oficial e planeje subir de linha.`);
  }
  const nova = r.maisNova?.versao;
  if (r.maisNova?.restam && nova !== r.compativel?.versao) l.push(`  Até a mais nova tem falha conhecida: ${nova}, com ${resumo(r.maisNova.restam)}. Avalie outro pacote.`);
  if (nova && nova !== r.versao && nova !== r.compativel?.versao) l.push(`  Mais nova: ${r.estado === 'ok' ? nova : comando(r, nova)} (outra linha: leia o guia de migração)`.replace(r.versao ? '' : / \(outra linha.*/, ''));
  for (const c of new Set([r.compativel?.recente, r.maisNova?.recente].filter(Boolean))) if (c !== r.versao) l.push(`  ${c} saiu há menos de ${DIAS_MINIMOS} dias. Leia as notas: se corrige falha, use já. Se não, espere, porque pacote sequestrado costuma ser retirado nesse prazo.`);
  for (const c of new Set([r.compativel, r.maisNova].filter((x) => x?.semData && x.versao !== r.versao).map((x) => x.versao))) l.push(`  Não consegui a data de publicação da ${c}. Confira se ela tem ao menos ${DIAS_MINIMOS} dias.`);
  return l.join('\n');
}

function doArgumento(t) {
  const m = /^(?:(npm|pypi|cargo):)?((?:@[^/@\s]+\/)?[^@\s]+?)(?:(?:@|==)([^@\s]+))?$/.exec(t);
  const eco = m?.[1] ?? 'npm';
  if (!m || !NOMES[eco].test(m[2]) || (m[3] && (!VERSAO.test(m[3]) || (eco !== 'pypi' && !/^\d+\.\d+\.\d+/.test(m[3]))))) throw new Error(`pacote inválido: ${nomeLimpo(t).slice(0, 80)}. Use npm:nome, pypi:nome ou cargo:nome, com @versão completa se quiser`);
  return { eco, nome: eco === 'pypi' ? normalPypi(m[2]) : m[2], versao: m[3] ?? null, onde: ['consulta'] };
}

async function principal(args) {
  const opcoes = args.filter((a) => a.startsWith('--')), pedidos = args.filter((a) => !a.startsWith('--'));
  const ruim = opcoes.find((o) => !['--json', '--sem-snyk', '--so-diretas', '--offline', '--prever'].includes(o));
  if (ruim) throw new Error(`opção desconhecida: ${nomeLimpo(ruim)}. Use --json, --sem-snyk, --so-diretas, --offline ou --prever`);
  const config = lerConfig(), { pacotesPrivados = [] } = config;
  const desligada = offline(config) || opcoes.includes('--offline'), soPrever = opcoes.includes('--prever');
  semRede = desligada || soPrever;
  const { itens, indiretas, fora, faltas: todas, ilegiveis } = pedidos.length ? { itens: pedidos.map(doArgumento), indiretas: [], fora: [], faltas: [], ilegiveis: [] } : dependencias(RAIZ, config);
  const interno = pedidos.length && itens.find((i) => pacotesPrivados.some((p) => i.nome.startsWith(i.eco === 'pypi' ? normalPypi(p) : p)));
  if (interno) throw new Error(`${interno.nome} está marcado como interno e não será consultado`);
  const snyk = opcoes.includes('--sem-snyk') || (desligada && !soPrever) ? null : snykPelaApi(process.env, buscarNaRede) ?? snykPeloPrograma(RAIZ);
  const soDiretas = opcoes.includes('--so-diretas'), vao = soDiretas ? [] : indiretas;
  const { resultados, avisos, snyk: uso } = semRede ? { resultados: itens.map((i) => ({ ...i, estado: i.versao ? 'nao-consultada' : 'sem-versao' })), avisos: [], snyk: null } : await conferir(itens, { snyk });
  const ruins = semRede ? [] : await conferirIndiretas(vao);
  const previsao = soPrever ? prever(itens, vao, snyk) : undefined;
  if (soDiretas && indiretas.length) avisos.push(`${indiretas.length} dependência(s) indireta(s) não conferida(s), a pedido`);
  const bloqueia = resultados.filter((r) => TITULO[r.estado] === 'BLOQUEIA').length + ruins.length;
  const soltas = pedidos.length ? 0 : resultados.filter((r) => r.estado === 'sem-versao').length;
  const lacunas = marcarAceites(todas, config);
  if (semRede) lacunas.push(...(pedidos.length ? semConsulta(itens, vao) : aceitar(semConsulta(itens, vao), config)));
  const resultado = fechar({
    raiz: RAIZ, programa: 'versoes', modo: `${pedidos.length ? 'consulta' : soDiretas ? 'so-diretas' : 'tudo'}${soPrever ? ', só previsão' : desligada ? ', offline' : ''}`, conferidos: semRede ? 0 : itens.length + vao.length, bloqueios: bloqueia + soltas,
    faltas: ilegiveis.length + lacunas.filter((l) => l.falta).length + (!itens.length && fora.length ? 1 : 0), aceitos: lacunas.filter((l) => l.aceito).length,
  });
  if (opcoes.includes('--json')) console.log(JSON.stringify({ resultado, previsao, lacunas, resultados, indiretas: { conferidas: semRede ? 0 : vao.length, comFalha: ruins }, avisos, fora, ilegiveis, snyk: uso }, null, 2));
  else {
    const ordem = Object.keys(TITULO);
    for (const { destino, condicao, nomes } of previsao ?? []) console.log(`Iria para ${destino}${condicao ? `, ${condicao}` : ''}: ${nomes.length} nome(s)\n${nomes.map((n) => `  ${nomeLimpo(n)}`).join('\n')}`);
    if (previsao?.length) console.log('As versões mais novas desses mesmos pacotes também seriam consultadas. Sem a rede não dá para saber quais.');
    for (const r of resultados.filter((x) => TITULO[x.estado]).toSorted((a, b) => ordem.indexOf(a.estado) - ordem.indexOf(b.estado))) if (r.estado !== 'ok' || pedidos.length) console.log(nomeLimpoEmLinhas(formatarItem(r)));
    for (const r of ruins) console.log(nomeLimpoEmLinhas(formatarIndireta(r)));
    for (const f of fora) console.log(`Não consultado: ${nomeLimpo(f)}`);
    mostrarPulados(lacunas);
    for (const f of ilegiveis) console.log(`NÃO ENTENDI: ${nomeLimpo(f)}`);
    for (const a of avisos) console.log(`AVISO: ${nomeLimpo(a)}`);
    if (!semRede && !snyk && !opcoes.includes('--sem-snyk')) console.log('AVISO: Snyk não configurado. Só a OSV foi consultada.');
    if (semRede) console.log(`\nSecureCode: ${soPrever ? 'só previsão' : 'modo offline'}. Nada saiu do computador, e nenhuma falha conhecida foi procurada. ${itens.length} dependência(s) direta(s) e ${vao.length} indireta(s) sem consulta, ${soltas} sem versão fixa.`);
    else console.log(`\nSecureCode: ${resultados.length} dependência(s) direta(s) e ${soDiretas ? 0 : indiretas.length} indireta(s) conferida(s), ${bloqueia} bloqueio(s), ${soltas} sem versão fixa, ${resultados.filter((r) => r.estado === 'atrasada').length} atrasada(s). Fontes: OSV${uso ? ` e ${uso.nome} (${uso.consultados} consulta(s))` : ''}.`);
    if (!semRede) console.log('Indireta é conferida só na OSV, e só quando há arquivo de trava. Falha recente pode não estar em nenhuma base: confira o aviso oficial do projeto.');
    mostrarResultado(resultado);
  }
  if (resultado.faltas) console.error('SecureCode: a conferência ficou incompleta. Não conte como aprovada.');
  return resultado.codigo;
}
const nomeLimpoEmLinhas = (t) => t.split('\n').map(nomeLimpo).join('\n');

if (chamadoDireto(import.meta.url)) {
  try {
    process.exitCode = await principal(process.argv.slice(2));
  } catch (e) {
    console.error(`SecureCode: a conferência de versões não foi feita: ${nomeLimpo(e.message)}`);
    process.exitCode = 2;
  }
}
