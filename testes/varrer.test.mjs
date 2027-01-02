import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { FALSO, git, node, por, projeto } from './apoio.mjs';

const varrer = (p, ...args) => node([path.join(p, '.securecode/guard/varrer.mjs'), ...args], { cwd: p });

test('projeto recém-instalado passa na própria varredura', (t) => {
  const r = varrer(projeto(t), '--tudo');
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('alterados: só linhas novas contam, e código antigo não trava', (t) => {
  const p = projeto(t);
  por(p, 'a.js', 'eval(antigo)\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  por(p, 'a.js', 'eval(antigo)\nok()\n');
  assert.equal(varrer(p, '--alterados').status, 0);
  por(p, 'a.js', 'eval(antigo)\nok()\neval(novo)\n');
  const r = varrer(p, '--alterados');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /a\.js:3/);
  assert.equal(varrer(p, '--tudo').status, 1);
});

test('preparados: lê o índice, não o disco', (t) => {
  const p = projeto(t);
  por(p, 'com espaço ção.js', 'eval(x)\n');
  git(p, 'add', 'com espaço ção.js');
  por(p, 'com espaço ção.js', 'ok()\n');
  assert.equal(varrer(p, '--preparados').status, 1);
});

test('base: confere o PR e recusa referência maliciosa', (t) => {
  const p = projeto(t);
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  git(p, 'switch', '-qc', 'ramo');
  por(p, 'a.py', 'pickle.loads(x)\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'y');
  assert.equal(varrer(p, '--base', 'main').status, 1);
  assert.equal(varrer(p, '--base', 'nao-existe').status, 2);
  assert.equal(varrer(p, '--base', '--output=x').status, 2);
  assert.equal(varrer(p, '--base').status, 2);
});

test('arquivo de segredo reprova e o valor não aparece', (t) => {
  const p = projeto(t);
  por(p, 'chave.pem', FALSO.pem);
  git(p, 'add', '-f', 'chave.pem');
  por(p, 'b.txt', FALSO.aws);
  const r = varrer(p, '--tudo');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /ARQ-001 chave\.pem/);
  assert.ok(!r.stdout.includes(FALSO.aws));
});

test('commit inseguro é recusado pelo hook do git', (t) => {
  const p = projeto(t, '--git-hooks');
  por(p, 'a.js', 'eval(x)\n');
  git(p, 'add', '-A');
  assert.throws(() => git(p, 'commit', '-qm', 'x'));
  por(p, 'a.js', 'ok()\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
});

test('depois do commit, avisa que nada foi conferido', (t) => {
  const p = projeto(t);
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  assert.match(varrer(p, '--alterados').stdout, /Nada foi conferido/);
});

test('.gitattributes não esconde código da varredura', (t) => {
  const p = projeto(t);
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  git(p, 'switch', '-qc', 'ramo');
  por(p, '.gitattributes', '*.js binary\n*.py -diff\n');
  por(p, 'a.js', 'eval(x)\n');
  por(p, 'b.py', 'pickle.loads(x)\n');
  git(p, 'add', '-A');
  for (const modo of [['--alterados'], ['--preparados']]) assert.match(varrer(p, ...modo).stdout, /2 bloqueio/);
  git(p, 'commit', '-qm', 'y');
  assert.match(varrer(p, '--base', 'main').stdout, /2 bloqueio/);
});

test('UTF-16 é lido, e código ilegível ou grande demais reprova', (t) => {
  const p = projeto(t);
  por(p, 'a.js', Buffer.from('\uFEFFeval(x)\r\n', 'utf16le'));
  assert.match(varrer(p, '--alterados').stdout, /INJ-003 a\.js:1/);
  por(p, 'a.js', Buffer.from('eval(x)', 'utf16le'));
  assert.match(varrer(p, '--tudo').stdout, /ARQ-002 a\.js/);
  por(p, 'a.js', 'x\n'.repeat(3 * 1024 * 1024));
  assert.equal(varrer(p, '--tudo').status, 1);
  por(p, 'a.js', 'ok()\n');
  por(p, 'foto.png', Buffer.from([0, 1, 2]));
  assert.equal(varrer(p, '--tudo').status, 0);
});

test('muitos arquivos preparados, sem demora', (t) => {
  const p = projeto(t);
  for (let i = 0; i < 300; i += 1) por(p, `src/${i}.js`, i === 299 ? 'eval(x)\n' : `f(${i})\n`);
  git(p, 'add', '-A');
  const ini = performance.now();
  const r = varrer(p, '--preparados');
  assert.match(r.stdout, /src\/299\.js:1/);
  assert.match(r.stdout, /1 bloqueio/);
  assert.ok(performance.now() - ini < 8000);
});

test('submódulo, troca de tipo, UTF-16 e permissão não desalinham as linhas', (t) => {
  const p = projeto(t);
  const id = (texto) => execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: p, input: texto, encoding: 'utf8' }).trim();
  const indice = (modo, sha, nome) => git(p, 'update-index', '--add', '--cacheinfo', `${modo},${sha},${nome}`);
  git(p, 'config', 'diff.submodule', 'log');
  indice('160000', '1'.repeat(40), 'a-sub');
  indice('100644', id('ok()\n'), 'b.js');
  indice('120000', id('b.js'), 'c.js');
  indice('100644', id('eval(antigo)\n'), 'd.js');
  indice('100644', id(Buffer.from('\uFEFF\u040A\u040A\n', 'utf16le')), 'e.js');
  git(p, 'commit', '-qm', 'x');
  indice('160000', '2'.repeat(40), 'a-sub');
  indice('100644', id('ok()\neval(x)\n'), 'b.js');
  indice('100644', id('eval(y)\n'), 'c.js');
  indice('100755', id('eval(antigo)\n'), 'd.js');
  indice('100644', id(Buffer.from('\uFEFF\u040A\u040A\neval(z)\n', 'utf16le')), 'e.js');
  const achados = JSON.parse(varrer(p, '--preparados', '--json').stdout).achados.map((a) => `${a.arquivo}:${a.linha}`);
  assert.deepEqual(achados, ['b.js:2', 'c.js:1', 'e.js:2']);
});

test('marca falsa de UTF-16 não esconde o conteúdo', (t) => {
  const p = projeto(t);
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  git(p, 'switch', '-qc', 'ramo');
  por(p, 'b.sh', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`\nX=${FALSO.aws}\n`)]));
  por(p, 'c.yml', Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(`\nx: ${FALSO.github}\n`)]));
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'y');
  for (const modo of [['--tudo'], ['--base', 'main']]) assert.match(varrer(p, ...modo).stdout, /2 bloqueio/);
});

test('ignorar e exceção aparecem na saída, e pasta ignorada não esconde segredo', (t) => {
  const p = projeto(t);
  por(p, '.securecode/config.json', '{"ignorar":["src/"]}');
  por(p, 'src/a.js', 'eval(x)\n');
  por(p, 'b.js', '// securecode-ignorar INJ-003: expressão fixa do próprio sistema\neval(x)\n');
  let r = varrer(p, '--tudo');
  assert.equal(r.status, 1, 'comentário é pedido, não autorização');
  const trecho = /pedido na linha, sem aprovação registrada\. Trecho ([0-9a-f]{16})/.exec(r.stdout)[1];
  por(p, '.securecode/config.json', JSON.stringify({ ignorar: ['src/'], excecoes: [{ regra: 'INJ-003', caminho: 'b.js', trecho, motivo: 'expressão fixa do sistema', pedidoPor: 'Claude', aprovador: 'Ana', ate: new Date(Date.now() + 864e6).toISOString().slice(0, 10) }] }));
  r = varrer(p, '--tudo');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /IGNORADO\] 1 arquivo\(s\) por "src\/"/);
  assert.match(r.stdout, /EXCEÇÃO\] INJ-003 b\.js:2, presa ao arquivo inteiro, até .*, aprovada por Ana/);
  por(p, 'src/.env.producao', 'A=1');
  git(p, 'add', '-f', 'src/.env.producao');
  r = varrer(p, '--tudo');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /ARQ-001/);
});

test('submódulo e arquivo que o git esconde são avisados', (t) => {
  const p = projeto(t);
  por(p, 'a.js', 'ok()\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  git(p, 'switch', '-qc', 'ramo');
  git(p, 'update-index', '--assume-unchanged', 'a.js');
  assert.match(varrer(p, '--alterados').stdout, /NÃO CONFERIDO\] a\.js/);
  git(p, 'update-index', '--no-assume-unchanged', 'a.js');
  git(p, 'update-index', '--skip-worktree', 'a.js');
  assert.match(varrer(p, '--alterados').stdout, /NÃO CONFERIDO\] a\.js/);
  git(p, 'update-index', '--no-skip-worktree', 'a.js');
  git(p, 'update-index', '--add', '--cacheinfo', `160000,${'1'.repeat(40)},sub`);
  assert.match(varrer(p, '--preparados').stdout, /NÃO CONFERIDO\] sub/);
  git(p, 'commit', '-qm', 'y');
  assert.match(varrer(p, '--base', 'main').stdout, /NÃO CONFERIDO\] sub/);
});

test('chamada por atalho com links preservados também confere', (t) => {
  const p = projeto(t);
  por(p, 'a.js', 'eval(x)\n');
  fs.symlinkSync(path.join(p, '.securecode'), path.join(p, 'atalho'), 'junction');
  const r = node(['--preserve-symlinks-main', path.join(p, 'atalho/guard/varrer.mjs'), '--tudo'], { cwd: p });
  assert.notEqual(r.status, 0, r.stdout);
});

test('no PR vale o kit da branch de destino', (t) => {
  const p = projeto(t);
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  const base = git(p, 'rev-parse', 'HEAD').trim();
  git(p, 'switch', '-qc', 'ramo');
  por(p, 'src/a.js', 'eval(x)\n');
  por(p, '.securecode/config.json', '{"ignorar":["src/"]}');
  por(p, '.securecode/guard/varrer.mjs', 'process.exit(0)\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'y');
  assert.equal(varrer(p, '--base', base).status, 0);
  const fluxo = fs.readFileSync(path.join(p, '.github/workflows/securecode.yml'), 'utf8').replace(/\r\n/g, '\n');
  const passo = /run: \|\n((?: {10}[^\n]*\n)+)/.exec(fluxo)[1].replace(/^ {10}/gm, '');
  const sh = process.platform === 'win32' ? path.join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe') : 'bash';
  const r = spawnSync(sh, ['-e', '-c', passo], { cwd: p, encoding: 'utf8', env: { ...process.env, BASE: base } });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /INJ-003 src\/a\.js:1/);
});

test('byte nulo em texto reprova, e o que não foi lido é avisado', (t) => {
  const p = projeto(t);
  for (const a of ['a.json', 'b.sh', 'c.ps1']) por(p, a, `\0${FALSO.aws}`);
  por(p, 'dados.bin', Buffer.from([0, 1]));
  por(p, 'foto.png', Buffer.from([0, 1]));
  por(p, 'dentro/a.js', 'eval(x)\n');
  git(path.join(p, 'dentro'), 'init', '-q');
  for (const modo of ['--tudo', '--alterados']) {
    const r = JSON.parse(varrer(p, modo, '--json').stdout);
    assert.deepEqual(r.achados.map((a) => `${a.id} ${a.arquivo}`).sort(), ['ARQ-002 a.json', 'ARQ-002 b.sh', 'ARQ-002 c.ps1'], modo);
    assert.deepEqual(r.pulados.map((x) => x.arquivo).sort(), ['dados.bin', 'dentro/'], modo);
  }
  assert.match(varrer(p, '--tudo').stdout, /NÃO CONFERIDO\] dentro\//);
});
