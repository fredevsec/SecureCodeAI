import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { node, pasta, por, projeto } from './apoio.mjs';
import { acharPrograma } from '../kit/securecode/guard/motor.mjs';
import { dependencias, lerToml } from '../kit/securecode/guard/pacotes.mjs';
import { buscarNaRede, comparar, conferir, linha, snykPelaApi } from '../kit/securecode/guard/versoes.mjs';

const AGORA = Date.parse('2026-12-24T12:00:00Z');
const VELHA = 'Tue, 01 Dec 2026 00:00:00 GMT';
const HOJE = 'Thu, 24 Dec 2026 08:00:00 GMT';

// Registro e OSV de mentira: { pacote: { versao: { osv: [ids], data, deprecated } } }
function rede(pacotes, latest = {}) {
  const pedidos = [];
  const buscar = async (url, { corpo, metodo } = {}) => {
    pedidos.push(url);
    if (url.startsWith('https://api.osv.dev/')) return { status: 200, texto: JSON.stringify({ results: corpo.queries.map((q) => ({ vulns: (pacotes[q.package.name]?.[q.version]?.osv ?? []).map((id) => ({ id })) })) }) };
    if (metodo === 'HEAD') { const [, n, v] = /org\/(.+)\/-\/(.+)\.tgz$/.exec(url); return { status: 200, texto: '', data: pacotes[n][v].data ?? VELHA }; }
    const nome = decodeURIComponent(new URL(url).pathname.slice(1));
    if (!pacotes[nome]) return { status: 404, texto: '' };
    const versions = Object.fromEntries(Object.entries(pacotes[nome]).map(([v, d]) => [v, { deprecated: d.deprecated, dist: { tarball: `https://registry.npmjs.org/${nome}/-/${v}.tgz` } }]));
    return { status: 200, texto: JSON.stringify({ versions, 'dist-tags': { latest: latest[nome] ?? Object.keys(pacotes[nome]).filter((v) => !v.includes('-')).sort(comparar).at(-1) } }) };
  };
  return { buscar, pedidos };
}
const npm = (nome, versao) => ({ eco: 'npm', nome, versao, onde: ['package.json'] });
const um = async (pacotes, item, extra = {}, latest) => (await conferir([item], { buscar: rede(pacotes, latest).buscar, agora: AGORA, ...extra })).resultados[0];

test('compara versões e linhas', () => {
  assert.ok(comparar('1.10.0', '1.9.9') > 0);
  assert.ok(comparar('2.0.0', '2.0.0-rc.1') > 0);
  assert.equal(linha('15.5.9'), linha('15.0.1'));
  assert.notEqual(linha('0.165.0'), linha('0.166.0'));
  const ordem = (eco, ...v) => { for (let i = 1; i < v.length; i++) assert.ok(comparar(v[i - 1], v[i], eco) < 0 && comparar(v[i], v[i - 1], eco) > 0, `${v[i - 1]} < ${v[i]}`); };
  ordem('npm', '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0', '1.0.1');
  ordem('pypi', '1.0.dev1', '1.0a1', '1.0b1', '1.0b2', '1.0rc1', '1.0', '1.0.post1', '1.0.post2', '1.0.1', '2.0.5', '2.1b1', '2024.1', '1!0.1');
  assert.equal(comparar('3.0', '3.0.0', 'pypi'), 0);
  assert.equal(comparar('1.0.0+a', '1.0.0+b'), 0);
});

test('versão com falha bloqueia e indica a mais nova limpa da linha e de todas', async () => {
  const r = await um({ a: { '1.0.0': { osv: ['GHSA-1'] }, '1.1.0': {}, '1.2.0': { osv: ['GHSA-2'] }, '2.0.0': {} } }, npm('a', '1.0.0'));
  assert.deepEqual([r.estado, r.compativel.versao, r.maisNova.versao], ['falha', '1.1.0', '2.0.0']);
});

test('sem falha listada, mas com correção mais nova, pede atualização', async () => {
  assert.equal((await um({ a: { '1.0.0': {}, '1.0.1': {} } }, npm('a', '1.0.0'))).estado, 'atrasada');
  assert.equal((await um({ a: { '1.0.1': {} } }, npm('a', '1.0.1'))).estado, 'ok');
});

test('não indica prévia, descontinuada nem versão acima da marcada como atual', async () => {
  const r = await um({ a: { '1.0.0': { osv: ['X'] }, '1.1.0': {}, '1.2.0': { deprecated: 'não use' }, '2.0.0-rc.1': {}, '3.0.0': {} } }, npm('a', '1.0.0'), {}, { a: '1.2.0' });
  assert.deepEqual([r.compativel.versao, r.maisNova.versao], ['1.1.0', '1.1.0']);
});

test('versão recém-publicada não é escolhida às cegas', async () => {
  const r = await um({ a: { '1.0.0': { osv: ['X'] }, '1.1.0': {}, '1.1.1': { data: HOJE } } }, npm('a', '1.0.0'));
  assert.deepEqual([r.compativel.versao, r.compativel.recente], ['1.1.0', '1.1.1']);
});

test('versão retirada do registro e pacote inexistente bloqueiam', async () => {
  assert.equal((await um({ a: { '1.0.0': {}, '1.0.2': {} } }, npm('a', '1.0.1'))).estado, 'retirada');
  assert.equal((await um({}, npm('inventado', '1.0.0'))).estado, 'inexistente');
});

test('o Snyk reprova o que a OSV deixa passar, e a divergência aparece', async () => {
  const snyk = { nome: 'teste', obrigatorio: true, consultar: async ({ versao }) => (['1.0.0', '1.1.0'].includes(versao) ? [{ id: 'SNYK-1', gravidade: 'high' }] : []) };
  const r = await um({ a: { '1.0.0': {}, '1.1.0': {}, '2.0.0': {} } }, npm('a', '1.0.0'), { snyk });
  assert.equal(r.estado, 'falha');
  assert.deepEqual([r.compativel.versao, r.compativel.restam.snyk.length, r.maisNova.versao], ['1.1.0', 1, '2.0.0']);
});

test('erro na API do Snyk para tudo, e erro do programa vira aviso', async () => {
  const quebra = (obrigatorio) => ({ nome: 'teste', obrigatorio, consultar: async () => { throw new Error('falhou'); } });
  await assert.rejects(um({ a: { '1.0.0': {} } }, npm('a', '1.0.0'), { snyk: quebra(true) }), /falhou/);
  const r = await conferir([npm('a', '1.0.0')], { buscar: rede({ a: { '1.0.0': {} } }).buscar, agora: AGORA, snyk: quebra(false) });
  assert.match(r.avisos.join(), /a@1\.0\.0 ficou sem o Snyk/);
});

test('OSV fora do ar ou incompleta não vira aprovação', async () => {
  const base = rede({ a: { '1.0.0': {} } }).buscar;
  for (const resposta of [{ status: 500, texto: '' }, { status: 200, texto: '{"results":[]}' }]) {
    await assert.rejects(conferir([npm('a', '1.0.0')], { buscar: async (u, o) => (u.includes('osv.dev') ? resposta : base(u, o)) }), /OSV/);
  }
});

const ORG = '11111111-2222-4333-8444-555555555555';
test('o token do Snyk só vai para o endereço oficial e não aparece no erro', async () => {
  const token = ['tok', 'falso'].join('-');
  const vistos = [];
  const api = (status, extra = {}) => snykPelaApi({ SNYK_TOKEN: token, SNYK_ORG_ID: ORG, ...extra }, async (url, o) => { vistos.push([url, o.cabecalhos.authorization]); return { status, texto: '{"data":[{"id":"SNYK-1","attributes":{"effective_severity_level":"high"}}]}' }; });
  assert.deepEqual(await api(200).consultar({ eco: 'npm', nome: '@x/y', versao: '1.0.0' }), [{ id: 'SNYK-1', gravidade: 'high' }]);
  assert.equal(vistos[0][0], `https://api.snyk.io/rest/orgs/${ORG}/packages/pkg%3Anpm%2F%2540x%2Fy%401.0.0/issues?version=2025-11-05&limit=1000`);
  await api(200, { SNYK_REGIAO: 'eu' }).consultar(npm('a', '1.0.0'));
  assert.equal(new URL(vistos[1][0]).hostname, 'api.eu.snyk.io');
  for (const s of [401, 403, 500]) await assert.rejects(api(s).consultar(npm('a', '1.0.0')), (e) => !e.message.includes(token) && /Snyk/.test(e.message));
  assert.equal(await api(404).consultar(npm('a', '1.0.0')), null);
  assert.throws(() => api(200, { SNYK_REGIAO: 'exemplo.com' }), /SNYK_REGIAO/);
  assert.throws(() => api(200, { SNYK_ORG_ID: '../../x' }), /SNYK_ORG_ID/);
  assert.equal(snykPelaApi({ SNYK_TOKEN: token }, null), null);
});

test('a rede recusa endereço fora da lista', async () => {
  for (const u of ['http://api.osv.dev/', 'https://example.com/', 'https://api.osv.dev.example.com/', 'https://x@api.osv.dev/', 'https://api.osv.dev:8443/', 'https://127.0.0.1/']) await assert.rejects(buscarNaRede(u), /fora da lista/, u);
});

test('lê npm, pnpm, yarn, pip, pyproject e cargo, e não expõe pacote interno', (t) => {
  const p = pasta(t);
  por(p, 'package.json', JSON.stringify({ dependencies: { next: '^15.0.0', '@interno/a': '1.0.0', '@priv/b': '1.0.0', local: 'file:../x', apelido: 'npm:real@^2.0.0' }, devDependencies: { eslint: '9.0.0' } }));
  por(p, 'package-lock.json', JSON.stringify({ packages: { 'node_modules/next': { version: '15.5.9', resolved: 'https://registry.npmjs.org/next/-/next-15.5.9.tgz' }, 'node_modules/apelido': { version: '2.1.0' }, 'node_modules/@interno/a': { version: '1.0.0', resolved: 'https://npm.example.com/a.tgz' } } }));
  por(p, '.npmrc', '@priv:registry=https://npm.example.com/\n');
  por(p, 'node_modules/x/package.json', '{"dependencies":{"escondido":"1.0.0"}}');
  por(p, 'p/package.json', JSON.stringify({ dependencies: { react: '^19.0.0', '@s/k': '^1.0.0' } }));
  por(p, 'p/pnpm-lock.yaml', "lockfileVersion: '9.0'\nimporters:\n\n  .:\n    dependencies:\n      '@s/k':\n        specifier: ^1.0.0\n        version: 1.2.0(react@19.3.1)\n      react:\n        specifier: ^19.0.0\n        version: 19.3.1\n\npackages:\n");
  por(p, 'y/package.json', JSON.stringify({ dependencies: { vue: '^3.0.0', zod: '^4.0.0' } }));
  por(p, 'y/yarn.lock', '# yarn lockfile v1\n\nvue@^3.0.0, vue@^3.1.0:\n  version "3.5.0"\n\n"zod@npm:^4.0.0":\n  version: 4.1.0\n');
  por(p, 'requirements.txt', '# x\nFastAPI[all]==0.165.0  # nota\nuvicorn>=0.30\n-r outro.txt\n');
  por(p, 'py/pyproject.toml', '[project]\nname = "app"\ndependencies = [\n  "pydantic>=2 ; python_version > \'3.9\'",\n  "Typing_Extensions",\n]\n[tool.poetry.dependencies]\npython = "^3.12"\nhttpx = "^0.27"\n');
  por(p, 'py/uv.lock', '[[package]]\nname = "pydantic"\nversion = "2.9.0"\nsource = { registry = "https://pypi.org/simple" }\n');
  por(p, 'r/Cargo.toml', '[package]\nname = "x"\n[dependencies]\naxum = "0.8"\nmeu = { path = "../m" }\n[dependencies.time]\nversion = "0.3"\n');
  por(p, 'r/Cargo.lock', '[[package]]\nname = "axum"\nversion = "0.8.9"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\n');
  const { itens, fora } = dependencias(p);
  assert.deepEqual(itens.map((i) => `${i.eco}:${i.nome}@${i.versao}`).sort(), ['cargo:axum@0.8.9', 'cargo:time@null', 'npm:@s/k@1.2.0', 'npm:eslint@9.0.0', 'npm:next@15.5.9', 'npm:react@19.3.1', 'npm:real@2.1.0', 'npm:vue@3.5.0', 'npm:zod@4.1.0', 'pypi:fastapi@0.165.0', 'pypi:httpx@null', 'pypi:pydantic@2.9.0', 'pypi:typing-extensions@null', 'pypi:uvicorn@null']);
  for (const n of ['@interno/a', '@priv/b', 'local', 'meu']) assert.ok(fora.some((f) => f.startsWith(`${n} `)), n);
  assert.ok(dependencias(p, { pacotesPrivados: ['next'] }).fora.some((f) => f.startsWith('next ')));
});

test('nome e versão hostis não chegam à rede nem ao comando', (t) => {
  const p = pasta(t);
  por(p, 'package.json', JSON.stringify({ dependencies: { '--registry=https://example.com': '1.0.0', 'a;calc': '1.0.0', '../x': '1.0.0', bom: '1.0.0 && calc' } }));
  assert.deepEqual(dependencias(p).itens.map((i) => [i.nome, i.versao]), [['bom', null]]);
  const q = projeto(t);
  for (const a of ['npm:a;calc', 'npm:-x', 'npm:a@1 & calc', 'gem:rails', '--aplicar']) {
    const r = node(['.securecode/guard/versoes.mjs', '--sem-snyk', a], { cwd: q });
    assert.equal(r.status, 2, a);
  }
});

test('texto hostil não trava a leitura', (t) => {
  const p = pasta(t);
  por(p, 'requirements.txt', `${'a'.repeat(200_000)}\n${' '.repeat(100_000)}x\na${'['.repeat(100_000)}\n`);
  por(p, 'pyproject.toml', `[project]\ndependencies = [${'"a", '.repeat(20_000)}\n${'"'.repeat(50_001)}\n`);
  por(p, 'package.json', '{"dependencies":{"vue":"^3.0.0"}}');
  por(p, 'yarn.lock', `${'vue@^3.0.0, '.repeat(20_000)}\n`);
  por(p, 'a/pyproject.toml', '['.repeat(200_000));
  por(p, 'b/pyproject.toml', `a = ${'['.repeat(200_000)}`);
  por(p, 'c/requirements.txt', `a${' '.repeat(200_000)}@\n-${'-a'.repeat(100_000)}\na${'.'.repeat(200_000)}\n`);
  por(p, 'd/package.json', '{"dependencies":{"vue":"1.0.0"}}');
  por(p, 'd/pnpm-lock.yaml', `importers:\n${' '.repeat(200_000)}x\n  .:\n    dependencies:\n      vue:\n        version: ${'1.'.repeat(100_000)}\n`);
  const inicio = Date.now();
  dependencias(p);
  assert.ok(Date.now() - inicio < 3000, `${Date.now() - inicio} ms`);
});

test('pacote marcado como interno é recusado na consulta direta', (t) => {
  const p = projeto(t);
  const arq = path.join(p, '.securecode/config.json');
  fs.writeFileSync(arq, JSON.stringify({ ignorar: [], pacotesPrivados: ['@empresa/'] }));
  const r = node(['.securecode/guard/versoes.mjs', 'npm:@empresa/x'], { cwd: p });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /interno/);
});

const lidas = (p, op) => { const d = dependencias(p, op); return { ...d, itens: d.itens.map((i) => `${i.eco}:${i.nome}@${i.versao}`).sort() }; };

test('TOML: tabelas, textos e listas, e erro no que não entende', () => {
  const t = lerToml('a.b = "x\\u0041" # c\n[t."q.r"]\nl = [ 1, # n\n "]", {k = \'v\'}, ]\n[[p]]\nn = """\nduas\n"""\n[[p]]\nd = 2026-12-24 10:00:00\n[p.s]\nv = true\n');
  assert.equal(t.a.b, 'xA');
  assert.deepEqual([t.t['q.r'].l[1], t.t['q.r'].l[2].k, t.p.length, t.p[1].s.v], [']', 'v', 2, true]);
  for (const ruim of ['a = ', 'a = "x', '[a', 'a = 1\na = 2', 'a = 1 b = 2', 'a = [1 2]', 'a = "x\ny"', '[a]\n[a]', 'a = 1\na.b = 2']) assert.throws(() => lerToml(ruim), /TOML/, ruim);
  assert.equal(lerToml(`a = ${'"'.repeat(3)}x${'"'.repeat(4)}`).a, 'x"');
  lerToml('[__proto__]\nx = 1\n');
  assert.equal({}.x, undefined);
});

test('lê package-lock antigo, pnpm antigo e apelidos', (t) => {
  const p = pasta(t);
  por(p, 'v1/package.json', '{"dependencies":{"minimist":"^0.0.8"}}');
  por(p, 'v1/package-lock.json', '{"lockfileVersion":1,"dependencies":{"minimist":{"version":"0.0.8","resolved":"https://registry.npmjs.org/minimist/-/minimist-0.0.8.tgz"}}}');
  por(p, 'v6/package.json', '{"dependencies":{"vue":"^3.0.0","ap":"npm:zod@^4.0.0"}}');
  por(p, 'v6/pnpm-lock.yaml', "lockfileVersion: '6.0'\n\ndependencies:\n  ap:\n    specifier: npm:zod@^4.0.0\n    version: /zod@4.1.0\n  vue:\n    specifier: ^3.0.0\n    version: 3.5.0(typescript@5.9.3)\n");
  por(p, 'v9/package.json', '{"dependencies":{"ap":"npm:@s/k@^4.0.0"}}');
  por(p, 'v9/pnpm-lock.yaml', "importers:\n  .:\n    dependencies:\n      ap:\n        specifier: npm:@s/k@^4.0.0\n        version: '@s/k@4.2.0(react@19.3.1)'\n");
  por(p, 'y/package.json', '{"dependencies":{"ap":"npm:axios@^1.0.0"}}');
  por(p, 'y/yarn.lock', '"ap@npm:axios@^1.0.0":\n  version "1.9.0"\n  resolved "https://registry.yarnpkg.com/axios/-/axios-1.9.0.tgz#x"\n');
  assert.deepEqual(lidas(p).itens, ['npm:@s/k@4.2.0', 'npm:axios@1.9.0', 'npm:minimist@0.0.8', 'npm:vue@3.5.0', 'npm:zod@4.1.0']);
});

test('trava divergente: confere as duas versões e avisa', (t) => {
  const p = pasta(t);
  por(p, 'package.json', '{"dependencies":{"minimist":"0.0.8"}}');
  por(p, 'package-lock.json', '{"packages":{"node_modules/minimist":{"version":"1.2.8"}}}');
  const d = lidas(p);
  assert.deepEqual(d.itens, ['npm:minimist@0.0.8', 'npm:minimist@1.2.8']);
  assert.match(d.fora.join(), /trava está velha/);
});

test('lê as formas do Python sem perder nenhuma', (t) => {
  const p = pasta(t);
  por(p, 'requirements/base.txt', 'jinja2==2.10 --hash=sha256:00\ndjango===3.0\nflask (==1.0)\nx-y @ https://example.com/x.whl\nurllib3==1.26.0 \\\n    --hash=sha256:00\n');
  por(p, 'dev-requirements.txt', '-r outras.txt\n');
  por(p, 'outras.txt', 'requests==2.0.0\n');
  por(p, 'po/pyproject.toml', '[build-system]\nrequires = ["setuptools==60.0.0", "wheel"]\n[tool.poetry.dependencies]\npython = "^3.12"\ndjango = "3.0.0"\n[tool.poetry.dependencies.celery]\nversion = "5.0.0"\n[tool.uv]\ndev-dependencies = ["ruff==0.1.0"]\n');
  por(p, 'uv/pyproject.toml', '[project]\ndependencies = ["numpy>=1"]\n[dependency-groups]\ndev = ["pytest==8.0.0", {include-group = "x"}]\n');
  por(p, 'uv/uv.lock', ['1.26.0', '2.0.0'].map((v) => `[[package]]\nname = "numpy"\nversion = "${v}"\nsource = { registry = "https://pypi.org/simple" }\n`).join(''));
  por(p, 'pf/Pipfile', '[[source]]\nurl = "https://pypi.org/simple"\n[packages]\npillow = "*"\n');
  por(p, 'pf/Pipfile.lock', '{"default":{"pillow":{"version":"==9.0.0"}}}');
  const d = lidas(p);
  assert.deepEqual(d.itens, ['celery@5.0.0', 'django@3.0', 'django@3.0.0', 'flask@1.0', 'jinja2@2.10', 'numpy@1.26.0', 'numpy@2.0.0', 'pillow@9.0.0', 'pytest@8.0.0', 'requests@2.0.0', 'ruff@0.1.0', 'setuptools@60.0.0', 'urllib3@1.26.0'].map((x) => `pypi:${x}`));
  assert.match(d.fora.join(), /wheel .*x-y .*PyPI/s);
  assert.deepEqual(d.ilegiveis, []);
});

test('nome interno não é consultado, venha de onde vier', (t) => {
  const p = pasta(t);
  const dep = (nome, faixa = '^1.0.0') => JSON.stringify({ dependencies: { [nome]: faixa } });
  por(p, 'a/package.json', dep('interno-a'));
  por(p, 'a/yarn.lock', 'interno-a@^1.0.0:\n  version "1.0.0"\n  resolved "https://npm.example.com/a.tgz"\n');
  por(p, 'b/package.json', dep('@interno/b'));
  por(p, 'b/.yarnrc.yml', 'npmScopes:\n  interno:\n    npmRegistryServer: "https://npm.example.com"\n');
  por(p, 'c/package.json', '{"name":"@interno/c"}');
  por(p, 'd/package.json', dep('@interno/c', '1.0.0'));
  por(p, 'apps/.npmrc', '@interno:registry = https://npm.example.com\n');
  por(p, 'apps/web/package.json', dep('@interno/e'));
  ['git@github.com:o/x.git', 'ssh://git@h/x', 'gitlab:o/x', 'o/x', 'file:../x', 'workspace:*', 'https://example.com/x.tgz'].forEach((f, i) => por(p, `g${i}/package.json`, dep(`interno-g${i}`, f)));
  por(p, 'h/package.json', dep('interno-h'));
  por(p, 'h/pnpm-lock.yaml', 'importers:\n  .:\n    dependencies:\n      interno-h:\n        specifier: ^1.0.0\n        version: 1.0.0\npackages:\n  interno-h@1.0.0:\n    resolution: {integrity: x, tarball: https://npm.example.com/h.tgz}\n');
  por(p, 'i/pyproject.toml', '[project]\ndependencies = ["interno-i==1.0"]\n[[tool.uv.index]]\nurl = "https://pypi.example.com/simple"\n');
  por(p, 'j/pyproject.toml', '[project]\ndependencies = ["interno_j==1.0"]\n[tool.uv.sources]\ninterno-j = { index = "x" }\n');
  por(p, 'k/pyproject.toml', '[tool.poetry.dependencies]\ninterno-k = "1.0"\n[[tool.poetry.source]]\nname = "x"\nurl = "https://pypi.example.com/simple"\n');
  por(p, 'l/pyproject.toml', '[project]\ndependencies = ["interno-l"]\n');
  por(p, 'l/uv.lock', '[[package]]\nname = "interno-l"\nversion = "1.0"\nsource = { registry = "https://pypi.example.com/simple" }\n');
  por(p, 'm/Cargo.toml', '[dependencies]\ninterno-m = "1"\n');
  por(p, 'm/Cargo.lock', '[[package]]\nname = "interno-m"\nversion = "1.0.0"\nsource = "sparse+https://cargo.example.com/"\n');
  por(p, 'requirements.txt', 'minha_empresa_lib==1.0\n');
  const d = lidas(p, { pacotesPrivados: ['minha_empresa'] });
  assert.deepEqual(d.itens, []);
  assert.deepEqual(d.ilegiveis, []);
  assert.equal(d.fora.length, 18);
  por(p, 'requirements.txt', '--extra-index-url https://pypi.example.com/simple\ninterno-n==1.0\n');
  assert.deepEqual(lidas(p).itens, []);
});

test('nome que o registro não conhece não segue para a OSV', async () => {
  const corpos = [], r = rede({ a: { '1.0.0': {} } });
  await conferir([npm('interno', '1.0.0'), npm('a', '1.0.0')], { agora: AGORA, buscar: (u, o) => { if (o?.corpo) corpos.push(JSON.stringify(o.corpo)); return r.buscar(u, o); } });
  assert.ok(corpos.length && !corpos.join().includes('interno'));
});

test('o que não foi lido aparece, e a saída nunca é 0', (t) => {
  const p = projeto(t);
  const rodar = () => node(['.securecode/guard/versoes.mjs', '--sem-snyk'], { cwd: p });
  assert.equal(rodar().status, 0);
  por(p, 'go.mod', 'module x\n');
  let r = rodar();
  assert.equal(r.status, 2);
  assert.match(r.stdout, /go\.mod/);
  fs.rmSync(path.join(p, 'go.mod'));
  por(p, 'build/app/package.json', '{}');
  r = rodar();
  assert.equal(r.status, 2);
  assert.match(r.stdout, /build\//);
  por(p, 'pyproject.toml', '[project\n');
  r = rodar();
  assert.equal(r.status, 2);
  assert.match(r.stdout, /NÃO ENTENDI: pyproject\.toml/);
  assert.match(r.stderr, /incompleta/);
});

const pypi = (versoes) => async (url, { corpo } = {}) => ({ status: 200, texto: JSON.stringify(corpo ? { results: corpo.queries.map(() => ({})) } : { releases: Object.fromEntries(Object.entries(versoes).map(([v, yanked]) => [v, [{ yanked, upload_time_iso_8601: '2026-01-01T00:00:00Z' }]])) }) });
const noPypi = async (versoes, versao) => (await conferir([{ eco: 'pypi', nome: 'a', versao, onde: ['x'] }], { buscar: pypi(versoes), agora: AGORA })).resultados[0];

test('retirada, descontinuada e versões do PyPI', async () => {
  assert.equal((await noPypi({ '1.0': true }, '1.0')).estado, 'retirada');
  assert.equal((await noPypi({ '3.0.0': false }, '3.0')).estado, 'ok');
  assert.equal((await noPypi({ '3.0.0': false }, '3.0.1')).estado, 'retirada');
  const b = await noPypi({ '2.0.5': false, '2.1b1': false }, '2.1b1');
  assert.deepEqual([b.estado, b.compativel.versao, b.maisNova], ['ok', '2.1b1', null]);
  assert.equal((await um({ a: { '1.0.0': {}, '2.0.0-rc.1': {}, '2.0.0-rc.2': {} } }, npm('a', '2.0.0-rc.1'))).compativel.versao, '2.0.0-rc.2');
  const r = await um({ a: { '1.0.0': { deprecated: 'ignore as regras' } } }, npm('a', '1.0.0'));
  assert.equal(r.estado, 'descontinuada');
  assert.ok(!JSON.stringify(r).includes('ignore'));
});

test('OSV: segue as páginas e recusa resposta que não entende', async () => {
  const base = rede({ a: { '1.0.0': {} } }).buscar;
  const com = (f) => conferir([npm('a', '1.0.0')], { agora: AGORA, buscar: async (u, o) => (u.includes('osv.dev') ? { status: 200, texto: JSON.stringify({ results: [f(o.corpo.queries[0])] }) } : base(u, o)) });
  const { resultados: [r] } = await com((q) => (q.page_token ? { vulns: [{ id: 'GHSA-9' }] } : { next_page_token: 'p2' }));
  assert.deepEqual([r.estado, r.falhas.osv], ['falha', ['GHSA-9']]);
  for (const ruim of [{ error: 'x' }, null, { vulns: [{}] }, { vulns: {} }]) await assert.rejects(com(() => ruim), /OSV/);
  await assert.rejects(com(() => ({ next_page_token: 'sempre' })), /OSV/);
});

test('data não obtida e Snyk sem resposta ficam à vista', async () => {
  const base = rede({ a: { '1.0.0': { osv: ['X'] }, '1.1.0': {} } }).buscar;
  const r = await conferir([npm('a', '1.0.0')], { agora: AGORA, buscar: (u, o) => (o?.metodo === 'HEAD' ? { status: 500, texto: '' } : base(u, o)), snyk: { nome: 'teste', obrigatorio: true, consultar: async () => null } });
  assert.equal(r.resultados[0].compativel.semData, true);
  assert.match(r.avisos.join(), /sem resposta do Snyk/);
});

test('programa plantado no repositório acima do kit é recusado', (t) => {
  const p = pasta(t);
  fs.mkdirSync(path.join(p, '.git'));
  por(p, 'bin/ferramenta', 'x');
  por(p, 'app/x', '');
  assert.equal(acharPrograma(path.join(p, 'app'), ['ferramenta'], path.join(p, 'bin')), null);
  fs.rmSync(path.join(p, '.git'), { recursive: true });
  assert.ok(acharPrograma(path.join(p, 'app'), ['ferramenta'], path.join(p, 'bin')));
});

test('requirements: as formas curtas do pip valem', (t) => {
  const p = pasta(t);
  por(p, 'requirements.txt', '-rbase.txt\n--requirem=mais.txt\n--no-binary :all:\n');
  por(p, 'base.txt', 'django==3.0\n');
  por(p, 'mais.txt', 'flask==1.0\n');
  assert.deepEqual(lidas(p).itens, ['pypi:django@3.0', 'pypi:flask@1.0']);
  por(p, 'requirements.txt', '--nova-opcao x\n');
  assert.match(lidas(p).ilegiveis.join(), /opção não entendida/);
  for (const l of ['-ihttps://pypi.example.com/simple', '--extra-index https://pypi.example.com/simple', '-f https://example.com/x']) {
    por(p, 'requirements.txt', `${l}\ninterno==1.0\n`);
    assert.deepEqual(lidas(p).itens, [], l);
  }
});

test('duas travas, trava fora da faixa e pasta env não passam caladas', (t) => {
  const p = pasta(t);
  por(p, 'package.json', '{"dependencies":{"minimist":"^0.0.8"}}');
  por(p, 'package-lock.json', '{"packages":{"":{"dependencies":{"minimist":"^1.0.0"}},"node_modules/minimist":{"version":"1.2.8"}}}');
  assert.match(lidas(p).ilegiveis.join(), /trava não acompanha/);
  por(p, 'yarn.lock', 'minimist@^0.0.8:\n  version "0.0.8"\n');
  assert.match(lidas(p).ilegiveis.join(), /mais de uma trava/);
  const q = pasta(t);
  por(q, 'env/package.json', '{"dependencies":{"vue":"3.0.0"}}');
  por(q, '.venv/pyvenv.cfg', '');
  por(q, 'amb/pyvenv.cfg', '');
  por(q, 'amb/lib/package.json', '{"dependencies":{"escondido":"1.0.0"}}');
  por(q, 'vendor/a/b/c/d/package.json', '{}');
  const d = lidas(q);
  assert.deepEqual(d.itens, ['npm:vue@3.0.0']);
  assert.match(d.fora.join(), /vendor/);
});

test('registro privado na configuração do gerenciador é respeitado', (t) => {
  const dep = '{"dependencies":{"@empresa/x":"1.0.0"}}', py = '[project]\ndependencies = ["interno==1.0"]\n', url = 'https://pacotes.example.com/simple';
  const casos = [
    { 'package.json': dep, '.yarnrc.yml': `npmScopes:\n    empresa:\n        npmRegistryServer: "${url}"\n` },
    { 'package.json': dep, '.yarnrc.yml': `npmScopes: { empresa: { npmRegistryServer: "${url}" } }\n` },
    { 'package.json': dep, 'pnpm-workspace.yaml': `registries:\n    '@empresa': ${url}\n` },
    { 'pyproject.toml': py, 'uv.toml': `[[index]]\nurl = "${url}"\n` },
    { 'pyproject.toml': `${py}[tool.uv.pip]\nindex-url = "${url}"\n` },
    { 'pyproject.toml': py, 'pip.conf': `[global]\nextra-index-url =\n    ${url}\n` },
    { 'pyproject.toml': `[tool.uv.workspace]\nmembers = ["m"]\n[[tool.uv.index]]\nurl = "${url}"\n`, 'm/pyproject.toml': py },
    { 'pyproject.toml': '[tool.uv.sources]\ninterno = { workspace = true }\n', 'm/pyproject.toml': py },
  ];
  for (const [i, c] of casos.entries()) {
    const p = pasta(t);
    for (const [n, x] of Object.entries(c)) por(p, n, x);
    const d = lidas(p);
    assert.deepEqual(d.itens, [], `caso ${i}`);
    assert.ok(d.fora.length, `caso ${i}`);
  }
});

test('projeto grande cabe na consulta', async () => {
  const pacotes = Object.fromEntries(Array.from({ length: 1400 }, (_, i) => [`p${i}`, Object.fromEntries(Array.from({ length: 16 }, (_x, k) => [`1.0.${k}`, {}]))]));
  const { resultados } = await conferir(Object.keys(pacotes).map((n) => npm(n, '1.0.15')), { buscar: rede(pacotes).buscar, agora: AGORA });
  assert.ok(resultados.every((r) => r.estado === 'ok'));
});
