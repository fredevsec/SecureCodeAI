// Lê as dependências diretas do projeto, as versões das travas e os pacotes indiretos que elas trazem. Não usa a rede.
// O que é interno ou de outra origem aparece em `fora`, o que não é lido, em `faltas`, e o que não foi entendido, em `ilegiveis`. Nada some calado.
import fs from 'node:fs';
import { arvore } from './arvore.mjs';
import path from 'node:path';
import { barras, ignorado } from './motor.mjs';

export const NOMES = {
  npm: /^(?:@[a-z0-9~_][\w.~-]{0,100}\/)?[a-zA-Z0-9~_][\w.~-]{0,213}$/,
  pypi: /^[a-zA-Z0-9](?:[\w.-]{0,100}[a-zA-Z0-9])?$/,
  cargo: /^[a-zA-Z][\w-]{0,63}$/,
};
export const VERSAO = /^(?:\d{1,4}!)?\d{1,9}(?:\.\d{1,9}){0,5}[-+.\w]{0,60}$/;
export const normalPypi = (nome) => nome.toLowerCase().replace(/[-_.]+/g, '-');
const MAIOR = 50 * 1024 * 1024;
const LINHA = 4000;
const LIDOS = /^(?:package\.json|[\w.-]{0,80}requirements[\w.-]{0,80}\.(?:txt|in)|pyproject\.toml|Pipfile|Cargo\.toml)$/;
const NAO_COBERTOS = /^(?:go\.mod|composer\.json|Gemfile|pom\.xml|build\.gradle(?:\.kts)?|[^/]{1,100}\.(?:csproj|fsproj|vbproj)|packages\.config|Directory\.Packages\.props|go\.work|gems\.rb|build\.sbt|Cartfile|pubspec\.yaml|Package\.swift|Podfile|mix\.exs|conanfile\.(?:txt|py)|environment\.ya?ml|bun\.lockb?|deno\.jsonc?)$/;
const TRAVAS = /^(?:npm-shrinkwrap\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|(?:uv|poetry|pdm|Pipfile|Cargo)\.lock)$/;
const TERCEIROS = new Set(['node_modules', '__pycache__', 'site-packages']);
const GERADAS = new Set(['vendor', 'dist', 'build', 'target', 'out']);

// ---------- TOML: o suficiente para manifestos e travas, em uma passada, e com erro no que não entender
export function lerToml(t) {
  let i = t.charCodeAt(0) === 0xfeff ? 1 : 0;
  const raiz = Object.create(null);
  const abertas = new WeakSet();
  let atual = raiz;
  const erro = () => new Error('TOML não entendido');
  const casar = (re) => { re.lastIndex = i; const m = re.exec(t); if (m) i = re.lastIndex; return m?.[0]; };
  const brancos = () => casar(/[ \t]+/y);
  const vazios = () => { while (casar(/[ \t\r\n]+|#[^\n]*/y)); };
  const texto = () => {
    const tres = t.startsWith('"""', i) || t.startsWith("'''", i), q = t[i], fim = tres ? q.repeat(3) : q;
    i += fim.length;
    const partes = [];
    for (;;) {
      const inicio = i;
      while (i < t.length && t[i] !== q && t[i] !== '\\' && (tres || t[i] !== '\n')) i++;
      partes.push(t.slice(inicio, i));
      if (i >= t.length || (!tres && t[i] === '\n')) throw erro();
      if (t.startsWith(fim, i)) { if (tres) for (let k = 0; k < 2 && t[i + 3] === q; k++) partes.push(t[i++]); i += fim.length; return partes.join(''); }
      if (t[i] === '\\' && q === '"') {
        const u = casar(/\\u[0-9a-fA-F]{4}|\\U[0-9a-fA-F]{8}/y);
        if (u) { const n = parseInt(u.slice(2), 16); if (n > 0x10ffff) throw erro(); partes.push(String.fromCodePoint(n)); } else { partes.push({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' }[t[i + 1]] ?? t[i + 1] ?? ''); i += 2; }
      } else partes.push(t[i++]);
    }
  };
  const chave = () => {
    const c = [];
    do { brancos(); const k = t[i] === '"' || t[i] === "'" ? texto() : casar(/[\w-]+/y); if (k === undefined) throw erro(); c.push(k); brancos(); } while (t[i] === '.' && ++i);
    return c;
  };
  const descer = (o, c) => { for (const k of c) { o = o[k] ??= Object.create(null); if (Array.isArray(o)) o = o.at(-1); if (typeof o !== 'object') throw erro(); } return o; };
  const valor = (nivel) => {
    if (nivel > 40) throw erro();
    if (t[i] === '"' || t[i] === "'") return texto();
    if (t[i] === '[') {
      const l = []; i++;
      for (;;) { vazios(); if (t[i] === ']') { i++; return l; } l.push(valor(nivel + 1)); vazios(); if (t[i] === ',') i++; else if (t[i] !== ']') throw erro(); }
    }
    if (t[i] === '{') {
      const o = Object.create(null); i++;
      for (;;) { vazios(); if (t[i] === '}') { i++; return o; } par(o, nivel + 1); vazios(); if (t[i] === ',') i++; else if (t[i] !== '}') throw erro(); }
    }
    const v = casar(/\d{4}-\d\d-\d\d[ T][\d:.Z+-]+|[^\s,\]}#]+/y);
    if (v === undefined) throw erro();
    return v === 'true' ? true : v === 'false' ? false : v; // número e data ficam como texto
  };
  const par = (o, nivel) => {
    const c = chave();
    if (t[i] !== '=') throw erro();
    i++; brancos();
    const dono = descer(o, c.slice(0, -1));
    if (c.at(-1) in dono) throw erro();
    dono[c.at(-1)] = valor(nivel);
  };
  for (;;) {
    vazios();
    if (i >= t.length) return raiz;
    if (t[i] === '[') {
      const varios = t[i + 1] === '['; i += varios ? 2 : 1;
      const c = chave();
      if (!t.startsWith(varios ? ']]' : ']', i)) throw erro();
      i += varios ? 2 : 1;
      if (varios) {
        const dono = descer(raiz, c.slice(0, -1)), lista = dono[c.at(-1)] ??= [];
        if (!Array.isArray(lista)) throw erro();
        lista.push(atual = Object.create(null));
      } else { atual = descer(raiz, c); if (abertas.has(atual)) throw erro(); abertas.add(atual); }
    } else par(atual, 0);
    brancos(); casar(/#[^\n]*/y);
    if (i < t.length && !casar(/\r?\n/y)) throw erro();
  }
}

// ---------- origem dos pacotes
const oficialNpm = (u) => /^https?:\/\/registry\.(?:npmjs\.org|yarnpkg\.com)(?:\/|$)/.test(u);
const oficialPypi = (u) => /^https:\/\/(?:pypi\.org|pypi\.python\.org)\/simple\/?$/.test(u);
const oficialCargo = (u) => /^(?:registry\+https:\/\/github\.com\/rust-lang\/crates\.io-index|sparse\+https:\/\/index\.crates\.io\/?)$/.test(u);
const semAspas = (t) => t.trim().replace(/^['"]|['"]$/g, '');
const lista = (v) => (Array.isArray(v) ? v : []);
const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// yarn.lock (1 e berry): descritor -> { versao, interno }
function lerYarn(texto) {
  const mapa = new Map();
  let e = null;
  for (const l of texto.split(/\r?\n/)) {
    if (l === ':' && e) continue; // chave longa do berry: "? descritores" em uma linha e ":" na outra
    if (l.startsWith('? ')) { e = {}; for (const d of semAspas(l.slice(2)).split(',')) mapa.set(semAspas(d), e); continue; }
    if (/^[^\s#]/.test(l) && l.endsWith(':')) { e = {}; for (const d of l.slice(0, -1).split(',')) mapa.set(semAspas(d), e); continue; }
    const m = e && /^ {2}"?(version|resolved|resolution)"?:? (.+)$/.exec(l);
    if (!m) continue;
    const v = semAspas(m[2]);
    if (m[1] === 'version') { e.versao = v; continue; }
    // O nome vem do endereço ou da resolução: o descritor pode ser um apelido.
    e.nome = (m[1] === 'resolved' ? /^https?:\/\/[^/]+\/((?:@[^/%]+(?:\/|%2f))?[^/@]+)\/-\//i.exec(v)?.[1].replace(/%2f/i, '/') : /^((?:@[^/@]+\/)?[^@]+)@/.exec(v)?.[1]) ?? e.nome;
    if (m[1] === 'resolved') { e.provada = true; e.interno ||= !oficialNpm(v); } else e.interno ||= !/@npm:/.test(v) || (v.includes('__archiveUrl') && !oficialNpm(decodeURIComponent(v.split('__archiveUrl=')[1] ?? '')));
  }
  return mapa;
}

// pnpm-lock.yaml: pasta -> nome -> versão, e os pacotes vindos de outro endereço.
// O arquivo pode ter vários documentos: YAML (5, 6 e 9) ou JSON com vírgula sobrando (13). Formato desconhecido é erro.
function lerPnpm(texto) {
  const r = { pastas: new Map(), externos: new Set(), faixas: new Map(), pacotes: new Set(), trocas: false };
  const documentos = texto.replace(/^\ufeff/, '').split(/^---[ \t]*\r?$/m).filter((d) => d.trim());
  if (!documentos.length) throw new Error('trava vazia');
  for (const d of documentos) {
    if (d.trimStart().startsWith('{')) pnpmJson(d, r);
    else if (/^lockfileVersion: ['"]?(?:5|6|9)(?:\.\d+)?['"]?[ \t]*\r?$/m.test(d)) pnpmYaml(d, r);
    else throw new Error('formato de trava desconhecido');
  }
  return { ...r, faixas: r.trocas ? new Map() : r.faixas };
}
// Tira a vírgula sobrando sem mexer no que está entre aspas. Uma passada só, para texto hostil não travar.
function semVirgulaSobrando(t) {
  const partes = [];
  let i = 0, inicio = 0;
  while (i < t.length) {
    if (t[i] === '"') {
      for (i++; t[i] !== '"'; i++) { if (i >= t.length) throw new Error('aspas sem fechar'); if (t[i] === '\\') i++; }
      i++;
    } else if (t[i] === ',') {
      let k = i + 1;
      while (/\s/.test(t[k] ?? '')) k++;
      if (t[k] === '}' || t[k] === ']') { partes.push(t.slice(inicio, i)); inicio = i + 1; }
      i = k;
    } else i++;
  }
  return partes.join('') + t.slice(inicio);
}
function pnpmJson(texto, r) {
  const j = JSON.parse(semVirgulaSobrando(texto));
  if (!/^13(?:\.|$)/.test(j.lockfileVersion) || !j.projects || typeof j.projects !== 'object') throw new Error('formato de trava desconhecido');
  r.trocas ||= Object.keys(objeto(objeto(j.settings).overrides)).length > 0 || Object.keys(objeto(j.overrides)).length > 0;
  for (const [pasta, p] of Object.entries(j.projects)) for (const g of ['dependencies', 'devDependencies', 'optionalDependencies']) for (const [nome, d] of Object.entries(objeto(objeto(p)[g]))) {
    const versao = typeof d === 'string' ? d : d?.version; // pedido exato vem como texto
    if (typeof versao !== 'string') throw new Error('formato de trava desconhecido');
    if (!r.pastas.has(pasta)) r.pastas.set(pasta, new Map());
    r.pastas.get(pasta).set(nome, versao);
    r.faixas.set(`${pasta}\n${nome}`, d.specifier ?? versao);
  }
  for (const [k, e] of Object.entries(objeto(j.packages))) {
    const chave = k.replace(/\(.*/, ''), u = objeto(e).tarball ?? objeto(objeto(e).resolution).tarball;
    r.pacotes.add(chave);
    if (u !== undefined && !oficialNpm(String(u))) r.externos.add(chave);
  }
}
function pnpmYaml(texto, r) {
  const { pastas, externos, faixas, pacotes } = r;
  let topo = '', pasta = '.', grupo = false, nome = null, pacote = '';
  for (const l of texto.split(/\r?\n/)) {
    if (!l.trim()) continue;
    const recuo = l.length - l.trimStart().length;
    const corte = l.trim().search(/:(?:\s|$)/);
    const chave = corte < 0 ? '' : semAspas(l.trim().slice(0, corte)), resto = corte < 0 ? '' : semAspas(l.trim().slice(corte + 1));
    const ehGrupo = (k) => /^(?:dev|optional)?dependencies$/i.test(k);
    if (recuo === 0) { topo = chave; r.trocas ||= chave === 'overrides'; pasta = '.'; grupo = ehGrupo(chave); nome = null; continue; }
    if (topo === 'packages') { if (recuo === 2) pacotes.add(pacote = chave.replace(/^\//, '').replace(/\(.*/, '')); const u = /tarball: ['"]?([^\s'",}]+)/.exec(l); if (u && !oficialNpm(u[1])) externos.add(pacote.replace(/\(.*/, '')); continue; }
    const base = topo === 'importers' ? 6 : ehGrupo(topo) ? 2 : 0;
    if (!base) continue;
    if (base === 6 && recuo === 2) { pasta = chave; grupo = false; continue; }
    if (base === 6 && recuo === 4) { grupo = ehGrupo(chave); continue; }
    if (!grupo) continue;
    if (recuo === base) nome = chave;
    if (recuo === base + 2 && chave === 'specifier') faixas.set(`${pasta}\n${nome}`, resto);
    const v = recuo === base ? resto : recuo === base + 2 && chave === 'version' ? resto : '';
    if (v && nome) { if (!pastas.has(pasta)) pastas.set(pasta, new Map()); pastas.get(pasta).set(nome, v); }
  }
}

const lerJson = (t) => JSON.parse(t.replace(/^\ufeff/, ''));
// Categorias do Pipfile.lock, inclusive as que o projeto criou. O índice de cada pacote está em _meta.
const doPipfile = (d) => Object.entries(objeto(d)).filter(([g]) => g !== '_meta').flatMap(([, g]) => Object.entries(objeto(g)));
const foraDoPypi = (v, d) => !v.version || ['path', 'git', 'file', 'url', 'editable', 'ref'].some((k) => k in v) || lista(objeto(d._meta).sources).some((s) => (v.index === undefined || s.name === v.index) && !oficialPypi(String(s.url ?? '')));
// uv e poetry gravam a origem em `source`, e o pdm, no próprio pacote.
const outroIndice = (p) => ['path', 'git', 'url', 'editable'].some((k) => k in p) || (p.source !== undefined && !oficialPypi(String(objeto(p.source).registry ?? '')));
// Todos os pacotes de uma trava: [nome, versão, origem]. 'publica' está escrita na trava. 'presumida': o formato só grava o endereço
// quando ele é outro, ou o campo não veio. Nesse caso o registro oficial confirma o nome antes da OSV.
function pacotesDaTrava({ nome: trava, dados: d }) {
  const deNpm = (e) => (e.link || e.inBundle || e.bundled || /^(?:file|git|https?|github)/.test(e.version ?? '') ? 'outra' : e.resolved ? (oficialNpm(e.resolved) ? 'publica' : 'outra') : 'presumida');
  const l = [];
  if (d instanceof Map) {
    const entradas = new Map();
    for (const [descritor, e] of d) {
      if (descritor === '__metadata') continue;
      if (!entradas.has(e)) entradas.set(e, false);
      const m = /^((?:@[^/@]+\/)?[^@]+)@(?:npm:((?:@[^/@]+\/)?[^@]+)@)?/.exec(descritor);
      if (m) { entradas.set(e, true); l.push([e.nome ?? m[2] ?? m[1], e.versao, e.interno || /^(?:@[^/@]+\/)?[^@]+@(?:file|link|portal|workspace):/.test(descritor) ? 'outra' : e.provada ? 'publica' : 'presumida']); }
    }
    if ([...entradas.values()].includes(false)) throw new Error('entrada sem nome');
  } else if (d.pacotes) {
    for (const k of d.pacotes) {
      const m = /^((?:@[^/@]+\/)?[^/@:]+)[@/](\d[^@/_:]*)(?:_.*)?$/.exec(k);
      l.push(m ? [m[1], m[2], d.externos.has(k) ? 'outra' : 'presumida'] : [k.slice(0, 80), null, 'outra']);
    }
  } else if (d.packages) {
    for (const [k, e] of Object.entries(d.packages)) if (/(?:^|\/)node_modules\//.test(k)) l.push([e.name ?? k.split('node_modules/').at(-1), e.version, deNpm(e)]);
  } else if (['package-lock.json', 'npm-shrinkwrap.json'].includes(trava)) {
    const descer = (o, n) => { if (n > 200) throw new Error('trava funda demais'); for (const [k, e] of Object.entries(objeto(o))) { const a = /^npm:(.+)@([^@]+)$/.exec(e.version ?? ''); l.push([a?.[1] ?? k, a?.[2] ?? e.version, deNpm(e)]); descer(e.dependencies, n + 1); } };
    descer(d.dependencies, 0);
  } else if (trava === 'Pipfile.lock') {
    for (const [k, v] of doPipfile(d)) l.push([k, v.version?.replace(/^==/, ''), foraDoPypi(v, d) ? 'outra' : 'presumida']);
  } else {
    const cargo = trava === 'Cargo.lock';
    for (const p of lista(d.package)) l.push([String(p.name), p.version, cargo ? (oficialCargo(String(p.source ?? '')) ? 'publica' : 'outra') : outroIndice(p) ? 'outra' : p.source === undefined ? 'presumida' : 'publica']);
  }
  return l;
}
const LEITOR = { 'package-lock.json': lerJson, 'npm-shrinkwrap.json': lerJson, 'pnpm-lock.yaml': lerPnpm, 'yarn.lock': lerYarn, 'Pipfile.lock': lerJson, 'uv.lock': lerToml, 'poetry.lock': lerToml, 'pdm.lock': lerToml, 'Cargo.lock': lerToml };

// { versao, interno, velha }. Sem resposta: {}.
function versaoNpm(trava, dir, nome, bruta) {
  if (!trava) return {};
  const rel = path.posix.relative(trava.dir, dir), d = trava.dados;
  if (d instanceof Map) return d.get(`${nome}@${bruta}`) ?? d.get(`${nome}@npm:${bruta}`) ?? {};
  if (d.pastas) {
    let v = d.pastas.get(rel || '.')?.get(nome);
    if (!v || v.length > LINHA) return {};
    if (/^(?:link|file|workspace|git|https?):|^[\w-]{1,100}\.[\w.-]{1,200}\/.*\//.test(v)) return { interno: true };
    v = v.replace(/\(.*/, '').replace(/^\//, '');
    const versao = /(?:^|[@/])(\d[^@/_]*)(?:_.*)?$/.exec(v)?.[1];
    const gravada = d.faixas.get(`${rel || '.'}\n${nome}`);
    return { versao, velha: gravada !== undefined && gravada !== bruta, interno: [v, `${nome}@${versao}`, `${nome}/${versao}`].some((k) => d.externos.has(k)) };
  }
  let e;
  if (d.packages) {
    if (rel && !Object.hasOwn(d.packages, rel)) return {};
    for (let p = rel; !e; p = path.posix.dirname(p)) { e = d.packages[`${p && p !== '.' ? `${p}/` : ''}node_modules/${nome}`]; if (!p || p === '.') break; }
  } else if (!rel) e = objeto(d.dependencies)[nome];
  if (!e) return {};
  if (e.link || (e.resolved && !oficialNpm(e.resolved)) || /^(?:file|git|https?|github)/.test(e.version ?? '')) return { interno: true };
  const meu = objeto(d.packages?.[rel]);
  const gravada = ['dependencies', 'optionalDependencies', 'devDependencies'].map((g) => objeto(meu[g])[nome]).find((x) => x !== undefined);
  return { velha: gravada !== undefined && gravada !== bruta, versao: String(e.version ?? '').replace(/^npm:.*@/, '') };
}

const ehManifesto = (n) => { const b = path.posix.basename(n); return LIDOS.test(b) || NAO_COBERTOS.test(b) || TRAVAS.test(b); };
// Pasta que começa com ponto costuma ser cache. Só entra a que tem manifesto que o git guarda.
function pastasComPonto(raiz) {
  const saida = new Set();
  if (fs.existsSync(path.join(raiz, '.git'))) for (const n of arvore(raiz, 'disco').itens.keys()) if (/(?:^|\/)\./.test(n) && ehManifesto(n)) for (let d = path.posix.dirname(n); d !== '.' && !saida.has(d); d = path.posix.dirname(d)) saida.add(d);
  return saida;
}
// O que o git ignora é resto de compilação na máquina, e não parte do projeto. Dentro de outro repositório não dá para saber: fica.
function semIgnorados(raiz, faltas) {
  if (!faltas.length || !fs.existsSync(path.join(raiz, '.git'))) return faltas;
  const { itens } = arvore(raiz, 'disco');
  const manifestos = [], repos = [];
  for (const [n, { modo }] of itens) if (n.endsWith('/') || modo === '160000') repos.push(`${n.replace(/\/$/, '')}/`); else if (ehManifesto(n)) manifestos.push(n);
  return faltas.filter(({ arquivo: a }) => itens.has(a.replace(/\/$/, '')) || repos.some((n) => a.startsWith(n) || (a.endsWith('/') && n.startsWith(a))) || (a.endsWith('/') && manifestos.some((n) => n.startsWith(a))));
}

export function dependencias(raiz, { pacotesPrivados = [], ignorar = [] } = {}) {
  const itens = new Map(), fora = [], faltas = [], ilegiveis = [], arquivos = [];
  const ler = (rel) => {
    const p = path.join(raiz, rel), s = fs.lstatSync(p, { throwIfNoEntry: false });
    if (!s) return null;
    if (!s.isFile() || s.size > MAIOR) throw new Error('não é arquivo comum ou é grande demais');
    return fs.readFileSync(p, 'utf8');
  };
  const acima = (dir) => { const l = [dir]; while (dir !== '.') l.push(dir = path.posix.dirname(dir)); return l; };
  const cache = new Map();
  const travaDe = (dir, nomes) => {
    for (const d of acima(dir)) {
      const juntas = nomes.filter((n) => fs.existsSync(path.join(raiz, d, n)));
      if (juntas.length > 1) ilegiveis.push(`${path.posix.join(d, juntas[0])}: há mais de uma trava na pasta (${juntas.join(', ')}). Deixe só a que o projeto usa`);
      for (const nome of juntas) {
      const rel = path.posix.join(d, nome);
      if (!cache.has(rel)) {
        let r = null;
        try { const t = ler(rel); if (t !== null) r = { nome, dir: d, dados: LEITOR[nome](t) }; } catch { ilegiveis.push(`${rel}: arquivo de trava não entendido`); }
        cache.set(rel, r);
      }
      if (cache.get(rel)) { (cache.get(rel).usos ??= new Set()).add(dir); return cache.get(rel); }
      }
    }
    return null;
  };

  const deTerceiros = (dir, nome) => TERCEIROS.has(nome) || fs.existsSync(path.join(dir, nome, 'pyvenv.cfg'));
  const temManifesto = (dir) => fs.readdirSync(dir, { withFileTypes: true }).some((d) => (d.isFile() ? LIDOS.test(d.name) || NAO_COBERTOS.test(d.name) : d.isDirectory() && !deTerceiros(dir, d.name) && temManifesto(path.join(dir, d.name))));
  const travas = [], comPonto = pastasComPonto(raiz), proprios = new Set(), real = fs.realpathSync.native(raiz);
  const fica = (p) => { const r = path.relative(real, p); return r.split(path.sep)[0] !== '..' && !path.isAbsolute(r); };
  const andar = (rel) => {
    for (const d of fs.readdirSync(path.join(raiz, rel), { withFileTypes: true })) {
      const p = path.posix.join(rel, d.name);
      if (ignorado(d.isDirectory() ? `${p}/` : p, { ignorar }) || (d.isSymbolicLink() && ignorado(`${p}/`, { ignorar }))) continue;
      if (d.isDirectory()) {
        if (deTerceiros(path.join(raiz, rel), d.name) || (d.name.startsWith('.') && !comPonto.has(p))) continue;
        if (GERADAS.has(d.name)) { if (temManifesto(path.join(raiz, p))) faltas.push({ arquivo: `${p}/`, motivo: 'pasta de código gerado ou de terceiros, com manifesto dentro' }); } else if (p.split('/').length > 12) faltas.push({ arquivo: `${p}/`, motivo: 'pasta funda demais' }); else andar(p);
      } else if (d.isSymbolicLink() && !deTerceiros(path.join(raiz, rel), d.name) && !d.name.startsWith('.') && fs.statSync(path.join(raiz, p), { throwIfNoEntry: false })?.isDirectory()) {
        if (!fica(fs.realpathSync.native(path.join(raiz, p)))) faltas.push({ arquivo: `${p}/`, motivo: 'pasta que é um link para fora do projeto' });
      } else if (TRAVAS.test(d.name)) travas.push(p);
      else if (LIDOS.test(d.name) || (/\.(?:txt|in)$/.test(d.name) && path.posix.basename(rel) === 'requirements')) arquivos.push(p);
      else if (NAO_COBERTOS.test(d.name)) faltas.push({ arquivo: p, motivo: 'este tipo não é lido aqui. Use o verificador de dependências do CI ou o da linguagem' });
      else if (/^setup\.(?:py|cfg)$/.test(d.name) && /install_requires/.test(ler(p) ?? '')) ilegiveis.push(`${p}: install_requires não é lido. Mova para o pyproject.toml`);
    }
  };
  andar('.');
  arquivos.sort();

  const privados = pacotesPrivados.map((p) => [p, normalPypi(p)]);
  const por = (eco, bruto, versao, onde, extra = {}) => {
    const nome = eco === 'pypi' ? normalPypi(bruto) : bruto;
    if (privados.some(([p, n]) => bruto.startsWith(p) || (eco === 'pypi' && nome.startsWith(n)))) return void fora.push(`${nome} (${onde}): marcado como interno`);
    if (!NOMES[eco].test(nome)) return void ilegiveis.push(`${nome.slice(0, 80)} (${onde}): nome fora do padrão`);
    const v = versao && VERSAO.test(versao) ? versao : null;
    const k = `${eco}:${nome}@${v}`;
    if (!itens.has(k)) itens.set(k, { eco, nome, versao: v, onde: [onde], ...extra });
    else if (!itens.get(k).onde.includes(onde)) itens.get(k).onde.push(onde);
  };
  const pulados = new Set();
  const pular = (nome, onde, motivo) => { pulados.add(`${path.posix.dirname(onde)}\n${nome}`); fora.push(`${nome} (${onde}): ${motivo}`); };

  // Registros privados declarados no projeto
  const registros = (dir) => {
    const escopos = new Set();
    let geral = false;
    const anotar = (escopo, url) => { if (!oficialNpm(url)) { if (escopo) escopos.add(escopo); else geral = true; } };
    for (const d of acima(dir)) {
      for (const l of (ler(path.posix.join(d, '.npmrc')) ?? '').split(/\r?\n/)) { const [k, ...v] = l.split('='); const m = /^(?:(@[\w.~-]+):)?registry$/.exec(k.trim()); if (m) anotar(m[1], semAspas(v.join('='))); }
      for (const l of (ler(path.posix.join(d, '.yarnrc')) ?? '').split(/\r?\n/)) { const m = /^"?(?:(@[\w.~-]+):)?registry"? (.+)$/.exec(l); if (m) anotar(m[1], semAspas(m[2])); }
      for (const arq of ['.yarnrc.yml', 'pnpm-workspace.yaml']) {
        let bloco = '', filho = 0;
        for (const l of (ler(path.posix.join(d, arq)) ?? '').split(/\r?\n/)) {
          const m = /^(\s{0,8})['"]?(@?[\w.~-]+)['"]?:(.*)$/.exec(l);
          if (!m) continue;
          if (!m[1] || filho === 0) filho = m[1].length;
          if (!m[1] && /^(?:npmScopes|registries)$/.test(m[2]) && /^\s*[^\s#]/.test(m[3])) { geral = true; ilegiveis.push(`${path.posix.join(d, arq)}: registros em uma linha só. Escreva um por linha`); }
          if (!m[1]) { bloco = m[2]; if (bloco === 'npmRegistryServer') anotar(null, semAspas(m[3])); } else if (bloco === 'npmScopes' && m[1].length === filho) escopos.add(`@${m[2].replace(/^@/, '')}`);
          else if (bloco === 'registries' && m[1].length === filho) anotar(m[2] === 'default' ? null : m[2], semAspas(m[3]));
        }
      }
    }
    return (nome) => geral || escopos.has(nome.split('/')[0]);
  };
  const doProjeto = new Set();
  for (const a of arquivos) if (a.endsWith('package.json')) try { const { name } = lerJson(ler(a)); if (typeof name === 'string') doProjeto.add(name); } catch { /* acusado na leitura abaixo */ }

  const npm = (arq, dir) => {
    const j = lerJson(ler(arq));
    const trava = travaDe(dir, ['npm-shrinkwrap.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']);
    const privado = registros(dir);
    for (const [apelido, f] of Object.entries({ ...objeto(j.devDependencies), ...objeto(j.optionalDependencies), ...objeto(j.dependencies) })) {
      const bruta = String(f);
      const troca = /^npm:((?:@[^/@]+\/)?[^@]+)(?:@(.*))?$/.exec(bruta);
      const nome = troca ? troca[1] : apelido, faixa = (troca ? troca[2] ?? '' : bruta).trim();
      const r = versaoNpm(trava, dir, apelido, bruta);
      if (privado(nome)) { pular(nome, arq, 'registro privado no projeto'); continue; }
      if (r.interno || (doProjeto.has(nome) && !r.versao)) { pular(nome, arq, 'pacote do próprio projeto ou de outro registro'); continue; }
      if (/[:/@\\]/.test(faixa) && !(faixa.startsWith('catalog:') && r.versao)) { pular(nome, arq, 'não vem do registro público, ou usa catálogo sem trava'); continue; }
      if (r.velha) ilegiveis.push(`${nome} (${arq}): a trava não acompanha o manifesto. Gere a trava de novo`);
      const gerente = { 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn' }[trava?.nome] ?? 'npm';
      const exata = /^[=v]*\d+\.\d+\.\d+(?:[-+][\w.+-]*)?$/.test(faixa) ? faixa.replace(/^[=v]+/, '') : null;
      if (exata && r.versao && exata !== r.versao) { fora.push(`${nome} (${arq}): a trava está velha, com outra versão. As duas foram conferidas`); por('npm', nome, exata, arq, { gerente }); }
      por('npm', nome, r.versao || exata, arq, { gerente });
    }
  };

  // Python: `usar` recebe nome e restrição, e resolve pela trava
  const python = (arq, dir, { trava = null, geral = false, fontes = {} } = {}) => (nome, resto = '', { poetry = false, construcao = false } = {}) => {
    const n = normalPypi(nome);
    if (geral) return pular(n, arq, 'o projeto usa outro índice de pacotes');
    if (Object.keys(fontes).some((k) => normalPypi(k) === n)) return pular(n, arq, 'não vem do PyPI');
    const limpo = resto.trim().replace(/^\((.*)\)$/, '$1').trim();
    const exata = /^={2,3}\s*v?([\w.+!-]+)$/.exec(limpo)?.[1] ?? (poetry ? /^v?(\d[\w.+!-]*)$/.exec(limpo)?.[1] : undefined);
    let achadas = [];
    if (trava?.nome === 'Pipfile.lock') achadas = doPipfile(trava.dados).filter(([k]) => normalPypi(k) === n).map(([, v]) => ({ version: v.version?.replace(/^==/, ''), interno: foraDoPypi(v, trava.dados) }));
    else if (trava) {
      trava.porNome ??= Map.groupBy(lista(trava.dados.package), (p) => normalPypi(String(p.name)));
      achadas = (trava.porNome.get(n) ?? []).map((p) => ({ version: p.version, interno: outroIndice(p) }));
    }
    if (achadas.some((a) => a.interno)) return pular(n, arq, 'não vem do PyPI, segundo a trava');
    if (construcao && !exata) return void fora.push(`${n} (${arq}): ferramenta de construção sem versão fixa`);
    if (exata && achadas.length && !achadas.some((a) => a.version === exata)) fora.push(`${n} (${arq}): a trava está velha, com outra versão. As duas foram conferidas`);
    for (const v of new Set([...achadas.map((a) => a.version), ...(exata ? [exata] : [])])) por('pypi', nome, v, arq);
    if (!achadas.length && !exata) por('pypi', nome, null, arq);
  };
  const requisito = (texto, arq, usar, extra) => {
    const m = texto.length < LINHA && /^([A-Za-z0-9][\w.-]*)(.*)$/s.exec(texto.trim());
    if (!m) return void ilegiveis.push(`${arq}: linha não entendida`);
    const nome = m[1];
    let resto = m[2].trim();
    if (resto.startsWith('[')) { const f = resto.indexOf(']'); if (f < 0) return void ilegiveis.push(`${arq}: linha não entendida`); resto = resto.slice(f + 1).trim(); }
    if (resto.startsWith('@')) return void pular(normalPypi(nome), arq, 'não vem do PyPI');
    resto = resto.split(';')[0].split(/\s--?[a-z]/)[0].trim();
    if (resto && !/^[(=<>~!]/.test(resto)) return void ilegiveis.push(`${arq}: linha não entendida`);
    usar(nome, resto, extra);
  };

  // Índice privado vale para a pasta e para as de baixo, seja no uv, no poetry, no pdm ou no pip.
  const externo = (x) => !oficialPypi(String(x.url ?? '')) && !(x.name === 'PyPI' && !x.url);
  const indices = (dir) => {
    let geral = false;
    const fontes = {};
    for (const d of acima(dir)) {
      const arquivo = (n) => { const x = ler(path.posix.join(d, n)); return x === null ? {} : lerToml(x); };
      const tool = objeto(arquivo('pyproject.toml').tool);
      for (const uv of [objeto(tool.uv), arquivo('uv.toml')]) {
        const urls = [uv, objeto(uv.pip)].flatMap((o) => [o['index-url'], ...lista(o['extra-index-url']), ...lista(o['find-links'])]);
        geral ||= lista(uv.index).some((x) => x.explicit !== true && externo(x)) || urls.some((u) => typeof u === 'string' && !oficialPypi(u));
        Object.assign(fontes, objeto(uv.sources));
      }
      geral ||= lista(objeto(tool.poetry).source).some((x) => x.priority !== 'explicit' && externo(x)) || lista(objeto(tool.pdm).source).some(externo);
      for (const n of ['pip.conf', 'pip.ini']) {
        let continua = false;
        for (const l of (ler(path.posix.join(d, n)) ?? '').split(/\r?\n/)) {
          const m = /^(index-url|extra-index-url|find-links)\s*[=:](.*)$/.exec(l.trim());
          if (l.trim()) continua = m ? true : continua && /^\s/.test(l);
          if (continua && (m ? m[2] : l).trim().split(/\s+/).some((u) => u && !oficialPypi(u))) geral = true;
        }
      }
    }
    return { geral, fontes };
  };

  const OPCOES = ['--requirement', '--constraint', '--index-url', '--pypi-url', '--extra-index-url', '--find-links', '--editable', '--no-index', '--no-binary', '--only-binary', '--prefer-binary', '--require-hashes', '--pre', '--trusted-host', '--use-feature'];
  const CURTAS = { r: '--requirement', c: '--constraint', i: '--index-url', f: '--find-links', e: '--editable' };
  // O pip aceita -rarquivo, --opcao=valor e o começo da opção longa.
  const opcao = (l) => {
    if (l[1] !== '-') return [CURTAS[l[1]], l.slice(2).replace(/^\s*=?\s*/, '')];
    const f = l.search(/[\s=]/), nome = f < 0 ? l : l.slice(0, f);
    const achadas = OPCOES.includes(nome) ? [nome] : OPCOES.filter((o) => o.startsWith(nome));
    return [achadas.length === 1 ? achadas[0] : undefined, f < 0 ? '' : l.slice(f + 1).trim()];
  };
  const requirements = () => {
    const fila = arquivos.filter((a) => /\.(?:txt|in)$/.test(a)), linhasDe = new Map();
    let geral = false;
    for (const arq of fila) {
      const dir = path.posix.dirname(arq);
      const texto = ler(arq);
      if (texto === null) { ilegiveis.push(`${arq}: citado e não encontrado`); continue; }
      const linhas = texto.replace(/^\ufeff/, '').replace(/\\\r?\n/g, ' ').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => { const c = l.search(/\s#/); return c < 0 ? l : l.slice(0, c); });
      linhasDe.set(arq, linhas.filter((l) => !l.startsWith('-')));
      for (const l of linhas.filter((x) => x.startsWith('-'))) {
        const [op, bruto] = l.length < LINHA ? opcao(l) : [];
        if (!op) { ilegiveis.push(`${arq}: opção não entendida`); continue; }
        const alvo = barras(semAspas(bruto));
        if (/^--(?:index-url|pypi-url|extra-index-url|find-links)$/.test(op)) geral ||= !oficialPypi(alvo);
        else if (op === '--editable') fora.push(`${arq}: pacote local em modo editável`);
        else if (/^--(?:requirement|constraint)$/.test(op)) {
          const p = path.posix.join(dir, alvo);
          if (!alvo || p.startsWith('..') || path.posix.isAbsolute(alvo) || alvo.includes(':')) ilegiveis.push(`${arq}: cita lista de fora do projeto`); else if (!fila.includes(p)) fila.push(p);
        }
      }
    }
    for (const [arq, linhas] of linhasDe) {
      const usar = python(arq, path.posix.dirname(arq), { geral: geral || indices(path.posix.dirname(arq)).geral });
      for (const l of linhas) if (/^(?:\.|\/|[a-z+]{2,10}:|[\w./\\-]+\.(?:whl|zip|gz)$)/i.test(l.slice(0, LINHA))) fora.push(`${arq}: pacote local ou de endereço direto`); else requisito(l, arq, usar);
    }
  };

  const pyproject = (arq, dir) => {
    const t = lerToml(ler(arq)), tool = objeto(t.tool), uv = objeto(tool.uv), poetry = objeto(tool.poetry), projeto = objeto(t.project);
    for (const n of [projeto.name, poetry.name]) if (typeof n === 'string') proprios.add(`pypi:${normalPypi(n)}`);
    const usar = python(arq, dir, { trava: travaDe(dir, ['uv.lock', 'poetry.lock', 'pdm.lock']), ...indices(dir) });
    const grupos = [projeto.dependencies, ...Object.values(objeto(projeto['optional-dependencies'])), ...Object.values(objeto(t['dependency-groups'])), uv['dev-dependencies'], ...Object.values(objeto(objeto(tool.pdm)['dev-dependencies'])), ...Object.values(objeto(objeto(tool.hatch).envs)).flatMap((e) => [objeto(e).dependencies, objeto(e)['extra-dependencies']])];
    for (const r of grupos.flatMap(lista)) if (typeof r === 'string') requisito(r, arq, usar);
    for (const r of lista(objeto(t['build-system']).requires)) requisito(String(r), arq, usar, { construcao: true });
    if (lista(projeto.dynamic).some((d) => /dependencies$/.test(d))) ilegiveis.push(`${arq}: dependências declaradas como dinâmicas`);
    for (const g of [poetry, { dependencies: poetry['dev-dependencies'] }, ...Object.values(objeto(poetry.group))]) tabelaPy(objeto(g.dependencies), arq, usar);
  };
  const tabelaPy = (tabela, arq, usar) => {
    for (const [nome, v] of Object.entries(tabela)) {
      if (nome === 'python') continue;
      for (const d of Array.isArray(v) ? v : [v]) {
        if (typeof d === 'string') usar(nome, d, { poetry: true });
        else if (['git', 'path', 'url', 'file', 'source', 'index', 'editable', 'ref'].some((k) => k in objeto(d))) pular(normalPypi(nome), arq, 'não vem do PyPI');
        else usar(nome, String(objeto(d).version ?? ''), { poetry: true });
      }
    }
  };
  const pipfile = (arq, dir) => {
    const t = lerToml(ler(arq));
    const usar = python(arq, dir, { trava: travaDe(dir, ['Pipfile.lock']), geral: indices(dir).geral || lista(t.source).some(externo) });
    for (const [g, tabela] of Object.entries(t)) if (!['source', 'requires', 'scripts', 'pipenv'].includes(g)) tabelaPy(objeto(tabela), arq, usar);
  };

  const cargoTrocado = (dir) => acima(dir).some((d) => ['config.toml', 'config'].some((n) => { const c = ler(path.posix.join(d, '.cargo', n)); return c !== null && 'replace-with' in objeto(objeto(lerToml(c).source)['crates-io']); }));
  const cargo = (arq, dir) => {
    const t = lerToml(ler(arq)), trava = travaDe(dir, ['Cargo.lock']);
    if (typeof objeto(t.package).name === 'string') proprios.add(`cargo:${t.package.name}`);
    if (trava) trava.porNome ??= Map.groupBy(lista(trava.dados.package), (p) => String(p.name));
    const trocado = cargoTrocado(dir);
    const alvos = [t, objeto(t.workspace), ...Object.values(objeto(t.target))];
    for (const [apelido, v] of alvos.flatMap((a) => ['dependencies', 'dev-dependencies', 'build-dependencies'].flatMap((k) => Object.entries(objeto(a[k]))))) {
      const d = typeof v === 'string' ? { version: v } : objeto(v), nome = String(d.package ?? apelido);
      if (d.workspace === true) continue;
      if (trocado || ['path', 'git', 'registry', 'registry-index'].some((k) => k in d)) { pular(nome, arq, 'não vem do crates.io'); continue; }
      const achadas = trava?.porNome.get(nome) ?? [];
      if (achadas.length && achadas.every((p) => !oficialCargo(String(p.source ?? '')))) { pular(nome, arq, 'não vem do crates.io, segundo a trava'); continue; }
      const publicas = achadas.filter((p) => oficialCargo(String(p.source ?? ''))).map((p) => p.version);
      const pedida = /^[\^~=\s]*(\d+(?:\.\d+)?)/.exec(d.version ?? '')?.[1] ?? '';
      const minhas = publicas.filter((p) => `${p}.`.startsWith(pedida.startsWith('0.') ? `${pedida}.` : `${pedida.split('.')[0]}.`));
      for (const p of minhas.length ? minhas : publicas.length ? publicas : [/^=\s*(\d+\.\d+\.\d+[\w.+-]*)$/.exec(d.version ?? '')?.[1] ?? null]) por('cargo', nome, p, arq);
    }
  };

  for (const arq of arquivos) {
    const base = path.posix.basename(arq);
    const fn = { 'package.json': npm, 'pyproject.toml': pyproject, Pipfile: pipfile, 'Cargo.toml': cargo }[base];
    try { fn?.(arq, path.posix.dirname(arq)); } catch { ilegiveis.push(`${arq}: não entendido`); }
  }
  try { requirements(); } catch { ilegiveis.push('requirements: não entendido'); }

  // Indiretas: o que está na trava e não foi pedido no manifesto. Passam pelos mesmos filtros de pacote interno.
  const indiretas = new Map();
  for (const [rel, trava] of cache) {
    if (!trava?.usos) continue;
    try {
      const eco = trava.nome === 'Cargo.lock' ? 'cargo' : /^(?:Pipfile|uv|poetry|pdm)\.lock$/.test(trava.nome) ? 'pypi' : 'npm';
      const usos = [...trava.usos];
      const donos = usos.map((d) => (eco === 'npm' ? registros(d) : null));
      const geral = eco === 'pypi' ? usos.some((d) => indices(d).geral || (trava.nome === 'Pipfile.lock' && lista(lerToml(ler(path.posix.join(d, 'Pipfile')) ?? '').source).some(externo))) : eco === 'cargo' && usos.some(cargoTrocado);
      const conta = { outra: 0 };
      for (const [bruto, versao, origem] of pacotesDaTrava(trava)) {
        const nome = eco === 'pypi' ? normalPypi(bruto) : bruto, k = `${eco}:${nome}@${versao}`;
        if (itens.has(k)) continue;
        // Nome igual ao de um pacote do projeto não prova nada: o público com o mesmo nome precisa ser visto.
        const interno = geral || donos.some((f) => f?.(nome)) || (eco === 'pypi' && origem === 'presumida' && usos.some((d) => pulados.has(`${d}\n${nome}`))) || privados.some(([p, n]) => bruto.startsWith(p) || (eco === 'pypi' && nome.startsWith(n)));
        if (origem === 'outra' && proprios.has(`${eco}:${nome}`)) continue; // é o próprio projeto, e não uma dependência
        if (interno || origem === 'outra') { conta.outra++; continue; }
        if (eco === 'npm' && origem === 'presumida' && doProjeto.has(nome)) { ilegiveis.push(`${nome} (${rel}): tem o nome de um pacote do projeto, e a trava não diz de onde veio. Se é interno, ponha em pacotesPrivados. Se não, mude o nome do seu`); continue; }
        if (!NOMES[eco].test(nome) || !VERSAO.test(versao ?? '')) { ilegiveis.push(`${rel}: a trava tem pacote com nome ou versão fora do padrão`); continue; }
        if (!indiretas.has(k)) indiretas.set(k, { eco, nome, versao, onde: [rel], ...(origem === 'presumida' || nome.startsWith('@') ? { confirmar: true } : {}), ...(eco === 'npm' ? { gerente: { 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn' }[trava.nome] ?? 'npm' } : {}) });
        else if (!indiretas.get(k).onde.includes(rel)) indiretas.get(k).onde.push(rel);
      }
      if (conta.outra) fora.push(`${rel}: ${conta.outra} pacote(s) da trava são internos, embutidos ou de outra origem`);
    } catch { ilegiveis.push(`${rel}: não consegui ler os pacotes indiretos`); }
  }
  for (const p of travas) if (!cache.has(p)) faltas.push({ arquivo: p, motivo: 'trava sem manifesto que a use' });
  return { itens: [...itens.values()], indiretas: [...indiretas.values()], fora: [...new Set(fora)], faltas: semIgnorados(raiz, faltas).map((f) => ({ ...f, falta: true })), ilegiveis: [...new Set(ilegiveis)] };
}
