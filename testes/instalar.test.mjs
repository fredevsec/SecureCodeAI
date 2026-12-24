import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { REPO, git, instalar, node, pasta, por, projeto } from './apoio.mjs';

const ler = (p, a) => fs.readFileSync(path.join(p, a), 'utf8');
const existe = (p, a) => fs.existsSync(path.join(p, a));
const retrato = (p) => Object.fromEntries(fs.readdirSync(p, { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && !d.parentPath.includes('.git' + path.sep) && !d.parentPath.endsWith('.git')).map((d) => [path.relative(p, path.join(d.parentPath, d.name)), fs.readFileSync(path.join(d.parentPath, d.name), 'utf8')]));

test('instala para os dois agentes e repetir não muda nada', (t) => {
  const p = projeto(t);
  for (const a of ['AGENTS.md', 'CLAUDE.md', '.claude/settings.json', '.codex/hooks.json', '.codex/rules/securecode.rules', '.agents/skills/desenvolvimento-seguro/SKILL.md', '.claude/skills/desenvolvimento-seguro/SKILL.md', '.claude/agents/revisor-seguranca.md', '.claude/rules/securecode/mobile.md', '.github/workflows/securecode.yml']) assert.ok(existe(p, a), a);
  assert.match(ler(p, 'CLAUDE.md'), /^@AGENTS\.md$/m);
  assert.ok(Buffer.byteLength(ler(p, 'AGENTS.md')) < 32 * 1024);
  const antes = retrato(p);
  assert.match(instalar(p).stdout, /Já estava em dia/);
  assert.deepEqual(retrato(p), antes);
});

test('preserva o que a pessoa já tinha, e remover devolve tudo', (t) => {
  const p = pasta(t);
  git(p, 'init', '-q');
  const meu = { model: 'x', permissions: { allow: ['Bash(ls)'], deny: ['Read(**/*.pem)'] }, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'meu.sh' }] }] } };
  por(p, 'AGENTS.md', '# Meu projeto\n\nTexto.\n');
  por(p, 'CLAUDE.md', 'Minhas notas\n');
  por(p, '.claude/settings.json', `${JSON.stringify(meu, null, 2)}\n`);
  por(p, '.gitignore', 'node_modules\n');
  const antes = retrato(p);
  assert.equal(instalar(p).status, 0);
  const s = JSON.parse(ler(p, '.claude/settings.json'));
  assert.equal(s.model, 'x');
  assert.equal(s.hooks.PreToolUse.length, 2);
  assert.match(ler(p, 'AGENTS.md'), /# Meu projeto/);
  assert.equal(instalar(p).status, 0);
  assert.equal(instalar(p, '--remover').status, 0);
  const depois = retrato(p);
  assert.match(depois['.gitignore'], /^node_modules\n/);
  delete depois['.gitignore'];
  delete antes['.gitignore'];
  assert.deepEqual(depois, antes);
});

test('CLAUDE.md que já importa AGENTS.md não é alterado', (t) => {
  const p = pasta(t);
  por(p, 'CLAUDE.md', '@AGENTS.md\n');
  assert.equal(instalar(p).status, 0);
  assert.equal(ler(p, 'CLAUDE.md'), '@AGENTS.md\n');
});

test('conflito, JSON quebrado e simulação não gravam nada', (t) => {
  const p = pasta(t);
  por(p, '.github/workflows/securecode.yml', 'meu: fluxo\n');
  let antes = retrato(p);
  assert.equal(instalar(p).status, 1);
  assert.deepEqual(retrato(p), antes);
  assert.equal(instalar(p, '--forcar').status, 0);

  const q = pasta(t);
  por(q, '.claude/settings.json', '{quebrado');
  antes = retrato(q);
  assert.equal(instalar(q).status, 1);
  assert.deepEqual(retrato(q), antes);

  const v = pasta(t);
  assert.equal(instalar(v, '--simular').status, 0);
  assert.deepEqual(retrato(v), {});
});

test('recusa gravar por link simbólico', (t) => {
  const p = pasta(t);
  const fora = pasta(t);
  fs.symlinkSync(fora, path.join(p, '.claude'), 'junction');
  assert.equal(instalar(p).status, 1);
  assert.deepEqual(fs.readdirSync(fora), []);
  assert.ok(!existe(p, 'AGENTS.md'));
});

test('remover não apaga arquivo do kit alterado pela pessoa', (t) => {
  const p = projeto(t);
  fs.appendFileSync(path.join(p, '.securecode/regras/web.md'), '\nminha regra\n');
  assert.equal(instalar(p, '--remover').status, 0);
  assert.match(ler(p, '.securecode/regras/web.md'), /minha regra/);
  assert.ok(!existe(p, '.securecode/guard/hook.mjs'));
});

test('não toma o lugar de outro gerenciador de hooks do git', (t) => {
  const p = pasta(t);
  git(p, 'init', '-q');
  git(p, 'config', 'core.hooksPath', '.husky');
  assert.equal(instalar(p, '--git-hooks').status, 1);
  assert.equal(git(p, 'config', 'core.hooksPath').trim(), '.husky');
  assert.ok(!existe(p, 'AGENTS.md'));
});

test('uso errado e pasta inexistente', () => {
  assert.equal(instalar().status, 2);
  assert.equal(instalar('.', '--xis').status, 2);
  assert.equal(instalar(path.join(REPO, 'nao-existe')).status, 1);
});

test('ações do CI fixadas por SHA', () => {
  for (const a of ['kit/github/workflows/securecode.yml', '.github/workflows/ci.yml']) {
    for (const m of ler(REPO, a).matchAll(/uses:\s*(\S+)/g)) assert.match(m[1], /@[0-9a-f]{40}$/, a);
  }
});

test('arquivo que não é UTF-8 não é tocado', (t) => {
  for (const [nome, dados] of [['AGENTS.md', Buffer.from('n\xe3o', 'latin1')], ['.gitignore', Buffer.from('\uFEFFnode_modules', 'utf16le')]]) {
    const p = pasta(t);
    por(p, nome, dados);
    assert.equal(instalar(p).status, 1);
    assert.deepEqual(fs.readdirSync(p), [nome]);
    assert.ok(fs.readFileSync(path.join(p, nome)).equals(dados));
  }
});

test('BOM do AGENTS.md volta igual depois de remover', (t) => {
  const p = pasta(t);
  por(p, 'AGENTS.md', '\uFEFF# Meu\r\n');
  assert.equal(instalar(p).status, 0);
  assert.equal(instalar(p).stdout.includes('Já estava em dia'), true);
  assert.equal(instalar(p, '--remover').status, 0);
  assert.equal(ler(p, 'AGENTS.md'), '\uFEFF# Meu\r\n');
});

test('não desliga hooks que já existem em .git/hooks', (t) => {
  const p = pasta(t);
  git(p, 'init', '-q');
  por(p, '.git/hooks/commit-msg', '#!/bin/sh\n');
  const r = instalar(p, '--git-hooks');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /commit-msg/);
  assert.ok(!existe(p, 'AGENTS.md'));
  assert.equal(instalar(p).status, 0);
});

test('manifesto adulterado não apaga fora do projeto', (t) => {
  const fora = pasta(t);
  por(fora, 'vitima.txt', 'x');
  por(fora, 'p/x/a', '');
  const h = createHash('sha256').update('x').digest('hex');
  for (const chave of ['x\\..\\..\\vitima.txt', 'x/../../vitima.txt', '../vitima.txt', path.join(fora, 'vitima.txt')]) {
    por(fora, 'p/.securecode/manifesto.json', JSON.stringify({ arquivos: { [chave]: h } }));
    assert.equal(instalar(path.join(fora, 'p')).status, 1, chave);
    assert.equal(instalar(path.join(fora, 'p'), '--remover').status, 1, chave);
    assert.ok(existe(fora, 'vitima.txt'));
  }
});

test('gravação que falha no meio não deixa sobra e pode ser repetida', { skip: process.platform !== 'win32' }, (t) => {
  const p = pasta(t);
  por(p, '.gitignore', 'x\n');
  fs.chmodSync(path.join(p, '.gitignore'), 0o444);
  const r = instalar(p);
  fs.chmodSync(path.join(p, '.gitignore'), 0o666);
  assert.equal(r.status, 1);
  assert.ok(!fs.readdirSync(p).some((n) => n.includes('securecode-tmp')));
  assert.equal(instalar(p).status, 0);
  assert.equal(instalar(p, '--remover').status, 0);
  assert.ok(!existe(p, '.claude/settings.json'));
});

test('recusa subpasta de um repositório', (t) => {
  const p = pasta(t);
  git(p, 'init', '-q');
  por(p, 'sub/a', '');
  assert.equal(instalar(path.join(p, 'sub')).status, 1);
});

test('atualização que falha no meio pode ser repetida', { skip: process.platform !== 'win32' }, (t) => {
  const p = projeto(t);
  const novo = pasta(t);
  fs.cpSync(path.join(REPO, 'kit'), path.join(novo, 'kit'), { recursive: true });
  fs.copyFileSync(path.join(REPO, 'instalar.mjs'), path.join(novo, 'instalar.mjs'));
  for (const r of ['api', 'dados', 'mobile', 'web']) fs.appendFileSync(path.join(novo, `kit/securecode/regras/${r}.md`), '\nversão nova\n');
  const preso = path.join(p, '.securecode/regras/dados.md');
  fs.chmodSync(preso, 0o444);
  assert.equal(node([path.join(novo, 'instalar.mjs'), p]).status, 1);
  fs.chmodSync(preso, 0o666);
  assert.equal(node([path.join(novo, 'instalar.mjs'), p]).status, 0);
  assert.match(ler(p, '.securecode/regras/dados.md'), /versão nova/);
  assert.match(node([path.join(novo, 'instalar.mjs'), p]).stdout, /Já estava em dia/);
  assert.equal(instalar(p, '--remover').status, 0);
  assert.deepEqual(fs.readdirSync(p).sort(), ['.git', '.gitignore']);
});

test('manifesto adulterado não apaga arquivo do projeto nem do git', (t) => {
  const p = projeto(t);
  por(p, 'app.js', 'x');
  const h = (a) => createHash('sha256').update(ler(p, a)).digest('hex');
  const bom = ler(p, '.securecode/manifesto.json');
  for (const alvo of ['app.js', '.git/HEAD', '.claude/skills/minha/SKILL.md']) {
    if (!existe(p, alvo)) por(p, alvo, 'x');
    const m = JSON.parse(bom);
    m.arquivos[alvo] = h(alvo);
    por(p, '.securecode/manifesto.json', JSON.stringify(m));
    for (const op of [[], ['--forcar'], ['--remover']]) {
      const r = instalar(p, ...op);
      assert.equal(r.status, 1, alvo);
      assert.match(r.stderr, /não é do kit/);
      assert.ok(existe(p, alvo), alvo);
    }
  }
});

test('arquivo antigo do kit dentro de .securecode é apagado na atualização', (t) => {
  const p = projeto(t);
  por(p, '.securecode/regras/velha.md', 'x');
  const m = JSON.parse(ler(p, '.securecode/manifesto.json'));
  m.arquivos['.securecode/regras/velha.md'] = createHash('sha256').update('x').digest('hex');
  por(p, '.securecode/manifesto.json', JSON.stringify(m));
  assert.equal(instalar(p).status, 0);
  assert.ok(!existe(p, '.securecode/regras/velha.md'));
});

test('remover: recusa combinação errada e hook editado que ainda chama o kit', (t) => {
  const p = projeto(t, '--git-hooks');
  assert.equal(instalar(p, '--remover', '--git-hooks').status, 1);
  fs.appendFileSync(path.join(p, '.githooks/pre-commit'), '\n# meu\n');
  assert.match(instalar(p, '--remover').stderr, /todo commit falharia/);
  assert.ok(existe(p, '.securecode/guard/varrer.mjs'));
  por(p, '.githooks/pre-commit', '#!/bin/sh\n');
  assert.equal(instalar(p, '--remover').status, 0);
});

test('arquivo no lugar de pasta para antes de gravar', (t) => {
  const p = pasta(t);
  por(p, '.codex', 'x');
  const r = instalar(p);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Nada foi gravado: \.codex é um arquivo/);
  assert.deepEqual(fs.readdirSync(p), ['.codex']);
});

test('permissões: hook executável e modo do arquivo mantido', { skip: process.platform === 'win32' }, (t) => {
  const p = pasta(t);
  git(p, 'init', '-q');
  por(p, 'AGENTS.md', 'x\n');
  fs.chmodSync(path.join(p, 'AGENTS.md'), 0o600);
  assert.equal(instalar(p, '--git-hooks').status, 0);
  const modo = (a) => fs.statSync(path.join(p, a)).mode & 0o777;
  assert.equal(modo('AGENTS.md'), 0o600);
  assert.ok(modo('.githooks/pre-commit') & 0o100);
  fs.chmodSync(path.join(p, '.githooks/pre-commit'), 0o644);
  assert.equal(instalar(p).status, 0);
  assert.ok(modo('.githooks/pre-commit') & 0o100);
});
