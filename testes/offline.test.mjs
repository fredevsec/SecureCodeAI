import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { git, node, pasta, por, projeto } from './apoio.mjs';
import { offline, prever, semConsulta } from '../kit/securecode/guard/versoes.mjs';

// Toda saída para a rede, e todo programa que não seja o git, é anotada e barrada. Assim o teste prova o que foi tentado.
const ESPIAO = `
import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; import cp from 'node:child_process';
import net from 'node:net'; import dns from 'node:dns';
const anotar = (t) => fs.appendFileSync(process.env.ANOTA, t + '\\n');
globalThis.fetch = async (u) => { anotar('fetch ' + u); throw new Error('barrado'); };
net.Socket.prototype.connect = function () { anotar('socket'); throw new Error('barrado'); };
dns.lookup = () => { anotar('dns'); throw new Error('barrado'); };
const antes = cp.execFile; cp.execFile = (p, ...r) => { anotar('programa ' + p); return antes(p, ...r); };
syncBuiltinESMExports();
`;
function preparar(t) {
  const p = projeto(t), fora = pasta(t);
  por(fora, 'espiao.mjs', ESPIAO);
  por(p, 'package.json', '{"dependencies":{"left-pad":"1.3.0","interno-da-casa":"2.0.0"}}');
  por(p, 'package-lock.json', JSON.stringify({ lockfileVersion: 3, packages: { '': {}, 'node_modules/left-pad': { version: '1.3.0' }, 'node_modules/interno-da-casa': { version: '2.0.0' }, 'node_modules/indireta': { version: '1.0.0' } } }));
  const anota = path.join(fora, 'anota.txt');
  const rodar = (args = [], env = {}) => {
    fs.rmSync(anota, { force: true });
    const { SECURECODE_OFFLINE: _, ...limpo } = process.env;
    const r = node(['--import', pathToFileURL(path.join(fora, 'espiao.mjs')).href, '.securecode/guard/versoes.mjs', ...args], { cwd: p, env: { ...limpo, ANOTA: anota, ...env } });
    return { ...r, saiu: fs.existsSync(anota) ? fs.readFileSync(anota, 'utf8') : '' };
  };
  return { p, fora, rodar };
}
const SNYK = { SNYK_TOKEN: 'falso', SNYK_ORG_ID: '00000000-0000-0000-0000-000000000000' };

test('com a rede ligada o espião vê a saída, senão o teste não provaria nada', (t) => {
  const { rodar } = preparar(t);
  const r = rodar(['npm:left-pad@1.3.0', '--sem-snyk']);
  assert.match(r.saiu, /fetch https:\/\/registry\.npmjs\.org\/left-pad/);
  assert.equal(r.status, 2);
});

test('offline por qualquer dos três caminhos: nada sai, e nunca é aprovado', (t) => {
  const { p, fora, rodar } = preparar(t);
  // Um snyk no PATH não pode ser chamado.
  por(fora, 'bin/snyk', '#!/bin/sh\nexit 0\n');
  fs.chmodSync(path.join(fora, 'bin/snyk'), 0o755);
  por(fora, 'bin/snyk.exe', 'x');
  const env = { ...SNYK, PATH: `${path.join(fora, 'bin')}${path.delimiter}${process.env.PATH ?? process.env.Path}` };
  const conferir = (r, caso) => {
    assert.equal(r.saiu, '', caso);
    assert.equal(r.status, 2, caso);
    assert.match(r.stdout + r.stderr, /Nada saiu do computador|nada foi enviado/, caso);
  };
  conferir(rodar(['--offline'], env), 'opção');
  for (const v of ['1', 'true', 'sim', ' x ']) conferir(rodar([], { ...env, SECURECODE_OFFLINE: v }), `variável ${v}`);
  por(p, '.securecode/config.json', '{"ignorar":[],"offline":true}');
  conferir(rodar([], env), 'configuração');
  conferir(rodar([], { ...env, SECURECODE_OFFLINE: '0' }), 'a variável não desliga a configuração');
  conferir(rodar(['npm:left-pad@1.3.0'], env), 'pacote pedido');
  conferir(rodar(['npm:left-pad'], env), 'pacote pedido sem versão');
  conferir(rodar(['--so-diretas'], env), 'só diretas');
  // Sem token, o fluxo normal usaria o programa snyk, e a previsão o encontra.
  const semToken = { SNYK_TOKEN: '', SNYK_ORG_ID: '', PATH: env.PATH };
  conferir(rodar([], semToken), 'programa snyk');
  por(p, '.securecode/config.json', '{"ignorar":[]}');
  const previa = rodar(['--prever'], semToken);
  assert.equal(previa.saiu, '');
  assert.match(previa.stdout, /Iria para serviço do Snyk, pelo programa instalado/);
});

test('offline ainda bloqueia o que dá para ver sem rede', (t) => {
  const { p, rodar } = preparar(t);
  por(p, 'outro/package.json', '{"dependencies":{"solta":"^1.0.0"}}');
  fs.rmSync(path.join(p, 'package-lock.json'));
  const r = rodar(['--offline', '--json']);
  const j = JSON.parse(r.stdout);
  assert.deepEqual([r.status, j.resultado.estado, j.resultado.bloqueios, j.resultado.conferidos, r.saiu], [1, 'reprovado-e-incompleto', 1, 0, '']);
});

test('a lacuna do offline é por arquivo, e a saída não diz que foi conferido', (t) => {
  const { p, rodar } = preparar(t);
  const aceitar = (...l) => por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], offline: true, naoConferido: l.map((caminho) => ({ caminho, motivo: 'conferido pelo OSV no CI' })) }));
  aceitar('package.json');
  let r = rodar();
  assert.equal(r.status, 2);
  assert.match(r.stdout, /NÃO CONFERIDO\] package-lock\.json: 1 pacote/);
  aceitar('package.json', 'package-lock.json');
  r = rodar();
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Resultado: nada foi conferido aqui/);
  assert.equal(r.saiu, '');
});

test('"ignorar" não esconde pacote que seria consultado', (t) => {
  const { p, rodar } = preparar(t);
  fs.rmSync(path.join(p, 'package.json'));
  fs.rmSync(path.join(p, 'package-lock.json'));
  por(p, 'requirements.txt', '-r deps/base.txt\n');
  por(p, 'deps/base.txt', 'flask==3.0.0\n');
  for (const args of [['--offline'], ['--prever']]) {
    por(p, '.securecode/config.json', '{"ignorar":["deps/"]}');
    const r = rodar(args);
    assert.equal(r.status, 2, args[0]);
    assert.match(r.stdout, /NÃO CONFERIDO\] deps\/base\.txt/);
  }
});

test('aceite de arquivo não aprova pacote pedido', (t) => {
  const { p, rodar } = preparar(t);
  por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], offline: true, naoConferido: [{ caminho: '*.js', motivo: 'arquivos gerados' }] }));
  const r = rodar(['npm:bignumber.js@9.0.0']);
  assert.equal(r.status, 2);
  assert.ok(!r.stdout.includes('LACUNA ACEITA'));
});

test('prever mostra cada nome e destino, não envia nada e não aprova', (t) => {
  const { p, rodar } = preparar(t);
  let r = rodar(['--prever', '--json'], SNYK);
  let j = JSON.parse(r.stdout);
  assert.deepEqual([r.status, r.saiu], [2, '']);
  const de = (d) => j.previsao.find((x) => x.destino === d)?.nomes;
  assert.deepEqual(de('registry.npmjs.org'), ['npm:indireta', 'npm:interno-da-casa', 'npm:left-pad']);
  assert.deepEqual(de('api.osv.dev'), ['npm:indireta@1.0.0', 'npm:interno-da-casa@2.0.0', 'npm:left-pad@1.3.0']);
  assert.deepEqual(de('api.snyk.io (API do Snyk, com o identificador da sua organização)'), ['npm:interno-da-casa@2.0.0', 'npm:left-pad@1.3.0']);
  assert.ok(!r.stdout.includes('falso'), 'o token não aparece');
  por(p, '.securecode/config.json', '{"ignorar":[],"offline":true,"pacotesPrivados":["interno-"]}');
  r = rodar(['--prever'], SNYK);
  assert.ok(!/^ {2}npm:interno/m.test(r.stdout), 'o marcado como interno já não sairia');
  assert.match(r.stdout, /Iria para api\.osv\.dev: 2 nome\(s\)/);
});

test('tudo o que sai de verdade estava na previsão, com falha em todas', async () => {
  const { conferir, conferirIndiretas } = await import('../kit/securecode/guard/versoes.mjs');
  const item = (eco, nome, extra = {}) => ({ eco, nome, versao: '1.0.0', onde: ['x'], ...extra });
  const itens = [item('npm', 'a'), item('npm', '@b/c'), item('pypi', 'd'), item('cargo', 'serde'), item('npm', 'solta', { versao: null })];
  const indiretas = [item('npm', 'ind'), item('npm', '@e/f', { confirmar: true }), item('pypi', 'g'), item('cargo', 'tokio')];
  const ECO = { npm: 'npm', PyPI: 'pypi', 'crates.io': 'cargo' };
  const saiu = new Set();
  const buscar = async (url, { corpo, metodo } = {}) => {
    const u = new URL(url), h = u.hostname, c = decodeURIComponent(u.pathname);
    if (corpo) {
      for (const q of corpo.queries) saiu.add(`${h} ${ECO[q.package.ecosystem]}:${q.package.name}`);
      return { status: 200, texto: JSON.stringify({ results: corpo.queries.map((q) => (q.version === '1.0.0' ? { vulns: [{ id: 'X-1' }] } : {})) }) };
    }
    const nome = h === 'registry.npmjs.org' ? `npm:${c.slice(1).replace(/\/-\/.*/, '')}` : h === 'pypi.org' ? `pypi:${c.split('/')[2]}` : `cargo:${c.split('/').at(-1)}`;
    saiu.add(`${h} ${nome}`);
    if (metodo === 'HEAD') return { status: 200, texto: '', data: '2026-01-01T00:00:00Z' };
    const v = ['1.0.0', '1.2.0'];
    const texto = nome.startsWith('npm:') ? JSON.stringify({ versions: Object.fromEntries(v.map((x) => [x, { dist: { tarball: `https://registry.npmjs.org/${nome.slice(4)}/-/p-${x}.tgz` } }])), 'dist-tags': { latest: '1.2.0' } })
      : nome.startsWith('pypi:') ? JSON.stringify({ releases: Object.fromEntries(v.map((x) => [x, [{ upload_time_iso_8601: '2026-01-01T00:00:00Z' }]])) })
        : v.map((vers) => JSON.stringify({ vers, yanked: false })).join('\n');
    return { status: 200, texto };
  };
  const snyk = { nome: 'teste', destino: 'snyk', obrigatorio: true, consultar: async (i) => { saiu.add(`snyk ${i.eco}:${i.nome}`); return []; } };
  await conferir(itens, { buscar, snyk });
  await conferirIndiretas(indiretas, { buscar });
  const dito = new Set(prever(itens, indiretas, snyk).flatMap(({ destino, nomes }) => nomes.map((n) => `${destino} ${n.replace(/(?<=.)@1\.0\.0$/, '')}`)));
  assert.deepEqual([...saiu].sort(), [...dito].sort());
  assert.deepEqual(prever([], [item('npm', 'ind')], null).find((x) => x.condicao), { destino: 'registry.npmjs.org', condicao: 'só se a OSV apontar falha', nomes: ['npm:ind'] });
});

test('valor que não é true ou false é recusado, e a função decide igual', (t) => {
  const { p, rodar } = preparar(t);
  for (const v of ['"sim"', '1', 'null', '"false"']) {
    por(p, '.securecode/config.json', `{"ignorar":[],"offline":${v}}`);
    const r = rodar(['--sem-snyk']);
    assert.deepEqual([r.status, r.saiu], [2, ''], v);
  }
  assert.deepEqual([offline({}, {}), offline({ offline: false }, { SECURECODE_OFFLINE: '0' }), offline({}, { SECURECODE_OFFLINE: '' }), offline({ offline: false }, { SECURECODE_OFFLINE: '1' })], [false, false, false, true]);
  assert.deepEqual(semConsulta([], []), []);
});

test('só o versoes usa a rede, e sem dependência o offline não reprova', (t) => {
  const p = projeto(t);
  git(p, 'add', '-A');
  assert.equal(node(['.securecode/guard/versoes.mjs', '--offline'], { cwd: p }).status, 0);
  const guard = path.join(p, '.securecode/guard');
  const usam = fs.readdirSync(guard).filter((a) => /\bfetch\(|from 'node:(?:https?|http2|net|tls|dns|dgram)'/.test(fs.readFileSync(path.join(guard, a), 'utf8')));
  assert.deepEqual(usam, ['versoes.mjs']);
});
