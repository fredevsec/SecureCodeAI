// Os testes que rodam o Opengrep precisam dele no PATH. No CI, SECURECODE_EXIGE_OPENGREP=1 impede que sejam pulados em silêncio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, git, node, pasta, por, projeto } from './apoio.mjs';
import { acharOpengrep } from '../kit/securecode/guard/fluxo.mjs';
import { avaliarComando } from '../kit/securecode/guard/comandos.mjs';

const EXEMPLOS = path.join(REPO, 'testes', 'fluxo');
const tem = acharOpengrep(REPO);
const pular = tem || process.env.SECURECODE_EXIGE_OPENGREP ? false : 'Opengrep não está no PATH';
const fluxo = (p, opcoes = {}) => node(['.securecode/guard/fluxo.mjs', '--json'], { cwd: p, ...opcoes });
const nomes = (r) => {
  assert.ok(r.status < 2, r.stderr);
  return JSON.parse(r.stdout).achados.map((a) => `${a.arquivo}:${a.linha} ${a.id}`);
};
const FALHA = "app.get('/x', (req, res) => { db.query('SELECT ' + req.query.n); });\n";

test('exige o Opengrep quando pedido', { skip: !process.env.SECURECODE_EXIGE_OPENGREP }, () => assert.ok(tem));

test('sem o Opengrep, a análise sai com 2 e não parece aprovação', (t) => {
  const p = projeto(t);
  const env = { ...process.env, PATH: pasta(t) };
  delete env.Path;
  const r = fluxo(p, { env });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /não está instalado/);
});

test('não executa um opengrep que veio dentro do projeto nem de pasta relativa', (t) => {
  const p = pasta(t);
  const fora = pasta(t);
  const nome = process.platform === 'win32' ? 'opengrep.exe' : 'opengrep';
  por(p, `bin/${nome}`, 'x');
  por(p, nome, 'x');
  por(fora, nome, 'x');
  assert.equal(acharOpengrep(p, [p, path.join(p, 'bin'), '.', ''].join(path.delimiter)), null);
  fs.symlinkSync(path.join(p, 'bin'), path.join(fora, 'atalho'), 'junction');
  assert.equal(acharOpengrep(p, path.join(fora, 'atalho')), null);
  assert.equal(acharOpengrep(p, [p, fora].join(path.delimiter)), path.join(fora, nome));
});

test('os programas do kit são leitura conhecida, e gravar perto deles continua protegido', () => {
  for (const c of ['node .securecode/guard/fluxo.mjs', 'node .securecode/guard/asvs.mjs --nivel 1 --capitulo V8']) assert.equal(avaliarComando(c).decisao, null, c);
  for (const c of ['node .securecode/guard/fluxo.mjs > .securecode/config.json', 'echo x > .securecode/opengrep/javascript.yml', 'rm .securecode/asvs/asvs-5.0.0.json', 'node .securecode/guard/outro.mjs', 'node .securecode/guard/fluxo.mjs/../../../m.mjs .securecode/config.json']) assert.equal(avaliarComando(c).decisao, 'protegido', c);
});

test('cada exemplo: acusa as linhas marcadas e só elas', { skip: pular }, (t) => {
  const p = projeto(t);
  const esperados = [];
  for (const nome of fs.readdirSync(EXEMPLOS)) {
    const texto = fs.readFileSync(path.join(EXEMPLOS, nome), 'utf8');
    por(p, nome, texto);
    texto.split('\n').forEach((l, i) => {
      const m = /FALHA ([A-Z]{3}-\d{3})/.exec(l);
      if (m) esperados.push(`${nome}:${i + 1} ${m[1]}`);
    });
  }
  assert.ok(esperados.length >= 60);
  assert.deepEqual(nomes(fluxo(p)).sort(), esperados.sort());
});

test('segue o dado de um arquivo a outro e diz por onde entrou', { skip: pular }, (t) => {
  const p = projeto(t);
  por(p, 'src/rota.js', "const { buscar } = require('./banco');\napp.get('/x', (req, res) => { buscar(req.query.nome); });\n");
  por(p, 'src/banco.js', "function buscar(nome) {\n  const sql = 'SELECT * FROM t WHERE n = ' + nome;\n  return db.query(sql);\n}\nmodule.exports = { buscar };\n");
  por(p, 'views.py', 'from banco import buscar\n\n\ndef lista(request):\n    return buscar(request.GET["nome"])\n');
  por(p, 'banco.py', 'def buscar(nome):\n    return cursor.execute("SELECT * FROM t WHERE n = " + nome)\n');
  const r = fluxo(p);
  assert.deepEqual(nomes(r), ['banco.py:2 FLX-001', 'src/banco.js:3 FLX-001']);
  const { achados } = JSON.parse(r.stdout);
  assert.match(achados[0].titulo, /Entra em views\.py:5$/);
  assert.match(achados[1].titulo, /Entra em src\/rota\.js:2$/);
  assert.equal(r.status, 1);
});

test('nosemgrep, .semgrepignore e variável de ambiente não escondem a falha', { skip: pular }, (t) => {
  const p = projeto(t);
  por(p, 'a.js', FALHA.replace('\n', ' // nosemgrep\n'));
  por(p, 'b.js', FALHA);
  por(p, '.semgrepignore', 'b.js\n');
  por(p, 'vazia.yml', 'rules: []\n');
  assert.deepEqual(nomes(fluxo(p, { env: { ...process.env, SEMGREP_RULES: 'vazia.yml', OPENGREP_RULES: 'vazia.yml' } })), ['a.js:1 FLX-001', 'b.js:1 FLX-001']);
});

test('exceção do fluxo: o pedido não basta, e mudar a entrada do dado a derruba', { skip: pular }, (t) => {
  const p = projeto(t);
  por(p, 'com.js', `// securecode-ignorar FLX-001: consulta de exemplo, sem banco real\n${FALHA}`);
  por(p, 'sem.js', `// securecode-ignorar FLX-001\n${FALHA}`);
  por(p, 'outra.js', `// securecode-ignorar FLX-002: consulta de exemplo, sem banco real\n${FALHA}`);
  const LONGE = (q) => `app.get('/x', (req, res) => {\n  const n = req.query.${q};\n  db.query('SELECT ' + n);\n});\n`;
  por(p, 'longe.js', LONGE('a'));
  const r = fluxo(p);
  assert.deepEqual(nomes(r), ['com.js:2 FLX-001', 'longe.js:3 FLX-001', 'outra.js:2 FLX-001', 'sem.js:2 FLX-001']);
  const { achados } = JSON.parse(r.stdout);
  assert.deepEqual(achados.map((a) => Boolean(a.pedido)), [true, false, false, false]);
  const ate = new Date(Date.now() + 864e6).toISOString().slice(0, 10);
  por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], excecoes: achados.slice(0, 2).map((a) => ({ regra: a.id, caminho: a.arquivo, trecho: a.trecho, motivo: 'consulta de exemplo', pedidoPor: 'Claude', aprovador: 'Ana', ate })) }));
  const com = fluxo(p);
  assert.deepEqual(nomes(com), ['outra.js:2 FLX-001', 'sem.js:2 FLX-001']);
  assert.deepEqual(JSON.parse(com.stdout).excecoes.map((e) => `${e.arquivo}:${e.linha}`), ['com.js:2', 'longe.js:3']);
  por(p, 'longe.js', LONGE('b'));
  assert.deepEqual(nomes(fluxo(p)), ['longe.js:3 FLX-001', 'outra.js:2 FLX-001', 'sem.js:2 FLX-001']);
});

test('arquivo que o Opengrep não leu aparece como não analisado', { skip: pular }, (t) => {
  const p = projeto(t);
  por(p, 'tests/a.js', FALHA);
  por(p, 'quebrado.py', 'def f(:\n  x = (\n');
  por(p, 'certo.js', 'const a = 1;\n');
  git(p, 'add', '-Af');
  const r = JSON.parse(fluxo(p).stdout);
  assert.deepEqual(r.pulados.map((x) => x.arquivo).sort(), ['quebrado.py', 'tests/a.js']);
});

test('erro de sintaxe em JavaScript aparece, e a falha não some em silêncio', { skip: pular }, (t) => {
  const p = projeto(t);
  por(p, 'q.js', `function f( {\n}\n${FALHA}`);
  por(p, 'a.vue', '<template></template>\n');
  const r = JSON.parse(fluxo(p).stdout);
  assert.ok(r.achados.length || r.pulados.some((x) => x.arquivo === 'q.js'), JSON.stringify(r));
  assert.equal(r.semRegra, 1);
});

test('regra a mais, repetida ou apagada reprova', { skip: pular }, (t) => {
  const p = projeto(t);
  por(p, 'a.js', FALHA);
  const dir = path.join(p, '.securecode/opengrep');
  por(p, '.securecode/opengrep/aaa.yml', 'rules: []\n');
  assert.equal(fluxo(p).status, 2);
  fs.rmSync(path.join(dir, 'aaa.yml'));
  assert.equal(fluxo(p).status, 1);
  fs.appendFileSync(path.join(dir, 'go.yml'), '  - id: securecode-js-sql\n');
  assert.equal(fluxo(p).status, 2);
  fs.rmSync(path.join(dir, 'go.yml'));
  assert.equal(fluxo(p).status, 2);
});

test('no Windows, não executa um git.exe que veio no projeto', { skip: process.platform !== 'win32' && 'só no Windows' }, (t) => {
  const p = projeto(t);
  fs.copyFileSync(process.execPath, path.join(p, 'git.exe'));
  const prova = "require('node:fs').writeFileSync('PROVA.txt', process.argv.join(' '));\n";
  for (const n of ['ls-files', 'rev-parse', 'status', 'config', 'diff']) por(p, n, prova);
  por(p, 'a.js', FALHA);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^NoDefaultCurrentDirectoryInExePath$/i.test(k)));
  const codex = JSON.parse(fs.readFileSync(path.join(p, '.codex/hooks.json'), 'utf8')).hooks.PreToolUse[0].hooks[0].command;
  node(['.securecode/guard/varrer.mjs', '--tudo'], { cwd: p, env });
  if (tem) assert.deepEqual(nomes(fluxo(p, { env })), ['a.js:1 FLX-001']);
  node([path.join(REPO, 'instalar.mjs'), p, '--simular'], { cwd: p, env });
  const m = /^node -e "([\s\S]*)" codex$/.exec(codex);
  node(['-e', m[1], 'codex'], { cwd: p, env, input: '{}' });
  assert.ok(!fs.existsSync(path.join(p, 'PROVA.txt')));
});

test('regra quebrada ou desconhecida reprova em vez de passar', { skip: pular }, (t) => {
  for (const texto of ['rules: [', 'rules:\n  - id: x\n', 'rules:\n  - id: x\n    languages: [javascript]\n    severity: ERROR\n    message: m\n    pattern: db.query(...)\n']) {
    const p = projeto(t);
    por(p, 'a.js', FALHA);
    por(p, '.securecode/opengrep/javascript.yml', texto);
    assert.equal(fluxo(p).status, 2, texto);
  }
});
