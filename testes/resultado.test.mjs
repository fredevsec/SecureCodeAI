import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { analisarFluxo } from '../kit/securecode/guard/fluxo.mjs';
import { fechar } from '../kit/securecode/guard/resultado.mjs';
import { FALSO, git, node, por, projeto } from './apoio.mjs';

const rodar = (p, programa, ...args) => { const r = node([path.join(p, `.securecode/guard/${programa}.mjs`), ...args, '--json'], { cwd: p }); return { status: r.status, erro: r.stderr, ...JSON.parse(r.stdout || '{}') }; };
const aceitar = (p, ...lista) => por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], naoConferido: lista.map((caminho) => ({ caminho, motivo: 'conferido em outro lugar' })) }));
const grande = (texto = 'x\n') => texto.repeat(3 * 1024 * 1024);
const blob = (p, conteudo) => execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: p, input: conteudo, encoding: 'utf8' }).trim();
// Direto no índice: aceita nome que este sistema não criaria no disco.
const indice = (p, modo, id, nome) => execFileSync('git', ['-c', 'core.protectNTFS=false', 'update-index', '-z', '--index-info'], { cwd: p, input: Buffer.concat([Buffer.from(`${modo} ${id}\t`), Buffer.from(nome, 'latin1'), Buffer.from([0])]) });
const comCommit = (t) => { const p = projeto(t); git(p, 'add', '-A'); git(p, 'commit', '-qm', 'x'); git(p, 'switch', '-qc', 'ramo'); return p; };
const faltou = (r) => r.pulados.filter((x) => x.falta).map((x) => x.arquivo).sort();
const link = (p, nome, destino) => {
  indice(p, '120000', blob(p, destino), nome);
};

test('os cinco estados, o código de saída e o que o resultado registra', (t) => {
  const p = projeto(t);
  const f = (conferidos, bloqueios, faltas) => { const r = fechar({ raiz: p, programa: 'x', modo: 'tudo', conferidos, bloqueios, faltas }); return [r.estado, r.codigo]; };
  assert.deepEqual([f(1, 0, 0), f(1, 1, 0), f(1, 0, 1), f(1, 1, 1), f(0, 0, 0), f(0, 0, 1)], [['aprovado', 0], ['reprovado', 1], ['incompleto', 2], ['reprovado-e-incompleto', 1], ['nao-se-aplica', 0], ['incompleto', 2]]);
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  const a = rodar(p, 'varrer', '--tudo').resultado;
  assert.deepEqual([a.esquema, a.programa, a.modo, a.estado, a.commit, a.comMudancas], [1, 'varrer', 'tudo', 'aprovado', git(p, 'rev-parse', 'HEAD').trim(), false]);
  assert.match(`${a.kit} ${a.politica}`, /^[0-9a-f]{64} [0-9a-f]{64}$/);
  fs.appendFileSync(path.join(p, '.securecode/opengrep/go.yml'), '\n# outra\n');
  aceitar(p, 'x.csv');
  const b = rodar(p, 'varrer', '--tudo').resultado;
  assert.ok(b.kit !== a.kit && b.politica !== a.politica && b.comMudancas === true);
});

test('arquivo de dados grande demais deixa incompleto, e com bloqueio junto os dois aparecem', (t) => {
  const p = projeto(t);
  por(p, 'dados.csv', grande());
  for (const modo of ['--tudo', '--alterados']) assert.deepEqual([rodar(p, 'varrer', modo).status, rodar(p, 'varrer', modo).resultado.estado], [2, 'incompleto'], modo);
  git(p, 'add', 'dados.csv');
  assert.equal(rodar(p, 'varrer', '--preparados').status, 2);
  por(p, 'a.js', 'eval(x)\n');
  const r = rodar(p, 'varrer', '--tudo');
  assert.deepEqual([r.status, r.resultado.estado, r.resultado.faltas], [1, 'reprovado-e-incompleto', 1]);
  const texto = node([path.join(p, '.securecode/guard/varrer.mjs'), '--tudo'], { cwd: p }).stdout;
  assert.match(texto, /NÃO CONFERIDO\] dados\.csv[\s\S]*Resultado: reprovado, e INCOMPLETO/);
});

test('foto grande e binário não deixam incompleto', (t) => {
  const p = projeto(t);
  por(p, 'foto.png', Buffer.alloc(6e6, 0xff));
  por(p, 'dados.bin', Buffer.from([0, 1]));
  por(p, 'app.wasm', Buffer.alloc(6e6));
  for (const modo of ['--tudo', '--preparados']) {
    const r = rodar(p, 'varrer', modo);
    assert.deepEqual([r.status, r.pulados.map((x) => [x.arquivo, x.falta ?? false])], [0, [['app.wasm', false], ['dados.bin', false]]], modo);
    git(p, 'add', '-A');
  }
});

test('texto grande com nome de mídia, e acento fora do UTF-8, deixam incompleto', (t) => {
  const p = projeto(t);
  por(p, 't.pdf', grande(`${FALSO.aws}\n`.slice(0, 2)));
  por(p, 'lista.dados', Buffer.alloc(6e6, Buffer.from('caf\xe9\n', 'latin1')));
  assert.deepEqual(rodar(p, 'varrer', '--tudo').pulados.map((x) => [x.arquivo, x.falta]), [['lista.dados', true], ['t.pdf', true]]);
  git(p, 'add', '-A');
  assert.equal(rodar(p, 'varrer', '--preparados').status, 2);
});

test('link não some: para dentro é dispensado, para fora deixa incompleto', (t) => {
  const p = projeto(t);
  por(p, 'src/a.js', 'ok()\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  git(p, 'switch', '-qc', 'ramo');
  link(p, 'dentro.js', 'src/a.js');
  link(p, 'pasta', './src');
  assert.equal(rodar(p, 'varrer', '--preparados').status, 0);
  for (const [nome, destino] of [['fora.js', '../fora.js'], ['abs.js', '/etc/passwd'], ['win.js', 'C:\\x\\y.js'], ['oculto.js', 'node_modules/x.js']]) link(p, nome, destino);
  const r = rodar(p, 'varrer', '--preparados');
  assert.deepEqual([r.status, r.pulados.filter((x) => x.falta).map((x) => x.arquivo)], [2, ['abs.js', 'fora.js', 'oculto.js', 'win.js']]);
  git(p, 'commit', '-qm', 'y');
  assert.equal(rodar(p, 'varrer', '--base', 'main').status, 2);
});

test('link em cadeia, por dentro de outro link, em volta, com barra invertida ou para o que não está no git', (t) => {
  const p = comCommit(t);
  link(p, 'velho.js', '../fora.js');
  git(p, 'commit', '-qm', 'base');
  git(p, 'branch', '-f', 'main');
  indice(p, '100644', blob(p, 'ok()\n'), 'top/x.js');
  indice(p, '100644', blob(p, 'ok()\n'), 'q/r/s/k.js');
  por(p, 'solto.js', 'eval(x)\n');
  const ruins = { 'novo.js': 'velho.js', 'q/r/s/t/a.js': 'd/../../k.js', 'volta1': 'volta2', 'volta2': 'volta1', 'inv.js': 'a\\b/../top/x.js', 'nada.js': 'nada/../top/x.js', 'l.js': 'solto.js', 'arq.js': 'top/x.js/../x.js' };
  for (const [nome, destino] of Object.entries({ ...ruins, 'q/r/s/t/d': '../../../../top', 'bom.js': 'q/r/s/t/d/x.js', 'bom2': './q//r/' })) link(p, nome, destino);
  const r = rodar(p, 'varrer', '--preparados');
  assert.deepEqual([r.status, faltou(r)], [2, Object.keys(ruins).sort()]);
  git(p, 'commit', '-qm', 'y');
  assert.deepEqual(faltou(rodar(p, 'varrer', '--base', 'main')), Object.keys(ruins).sort());
});

test('link não troca as regras: o destino precisa ser lido com o mesmo rigor', (t) => {
  const p = comCommit(t);
  const k = blob(p, 'eval(x)\n');
  for (const a of ['nota.txt', 'src/tests/b.js', 'README.md', 'bin/cli.js', 'src/c.ts']) indice(p, '100644', a === 'nota.txt' || a.includes('tests') ? k : blob(p, 'ok()\n'), a);
  const bons = { 'CLAUDE.md': 'README.md', '.cursorrules': 'README.md', LICENSE: 'nota.txt', 'bin/cli': 'cli.js', 'c.js': 'src/c.ts', 'tests/b.js': '../src/tests/b.js' };
  for (const [n, d] of Object.entries({ ...bons, 'a.js': 'nota.txt', 'src/b.js': 'tests/b.js', 'src/pasta': 'tests', Dockerfile: 'nota.txt' })) link(p, n, d);
  const ruins = ['Dockerfile', 'a.js', 'src/b.js', 'src/pasta'];
  assert.deepEqual(faltou(rodar(p, 'varrer', '--preparados')), ruins);
  git(p, 'commit', '-qm', 'y');
  assert.deepEqual(faltou(rodar(p, 'varrer', '--base', 'main')), ruins);
  git(p, 'config', 'core.symlinks', 'false');
  git(p, 'checkout', '--', '.');
  assert.deepEqual(faltou(rodar(p, 'varrer', '--tudo')), ruins);
  const r = comFalso(p, { paths: { scanned: ['bin/cli.js', 'src/c.ts'] } });
  assert.deepEqual(faltou(r), ruins);
});

test('link com nome de configuração, e link de pasta com regra que depende do caminho', (t) => {
  const p = comCommit(t);
  por(p, 'nota.txt', 'x\n');
  por(p, 'app/src/debug/AndroidManifest.xml', '<application android:usesCleartextTraffic="true"/>\n');
  por(p, 'pacotes/a/index.js', 'ok()\n');
  git(p, 'add', '-A');
  for (const [n, d] of Object.entries({ '.npmrc': 'nota.txt', Jenkinsfile: 'nota.txt', 'app/src/main': 'debug', LEIAME: 'nota.txt', 'usa/a': '../pacotes/a' })) link(p, n, d);
  assert.deepEqual(faltou(rodar(p, 'varrer', '--preparados')), ['.npmrc', 'Jenkinsfile', 'app/src/main']);
});

test('CR no conteúdo não desalinha as linhas novas', (t) => {
  const p = comCommit(t);
  por(p, 'a.js', 'eval(x)\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'velho');
  por(p, 'a.js', 'eval(x)\nok()\n');
  por(p, 'z.txt', 'x\rdiff --git a b\r@@ -1 +1 @@\n');
  git(p, 'add', '-A');
  assert.deepEqual(rodar(p, 'varrer', '--preparados').achados, []);
});

test('link que o git gravou como texto no disco continua sendo link', (t) => {
  const p = comCommit(t);
  link(p, 'f.js', '../fora.js');
  git(p, 'commit', '-qm', 'y');
  git(p, 'config', 'core.symlinks', 'false');
  git(p, 'checkout', '--', 'f.js');
  assert.ok(fs.lstatSync(path.join(p, 'f.js')).isFile());
  assert.deepEqual(faltou(rodar(p, 'varrer', '--tudo')), ['f.js']);
  assert.deepEqual(faltou(comFalso(p, { paths: { scanned: ['f.js'] } })), ['f.js'], 'nem o Opengrep dizendo que leu');
});

test('o .gitmodules do PR não esconde submódulo, e a lacuna aceita a forma com barra', (t) => {
  const p = comCommit(t);
  por(p, '.gitmodules', '[submodule "lib"]\n\tpath = lib\n\turl = https://example.com/x.git\n\tignore = all\n');
  git(p, 'add', '.gitmodules');
  indice(p, '160000', '1'.repeat(40), 'lib');
  assert.deepEqual(faltou(rodar(p, 'varrer', '--preparados')), ['lib']);
  git(p, 'commit', '-qm', 'y');
  git(p, 'branch', '-f', 'main');
  indice(p, '160000', '2'.repeat(40), 'lib');
  assert.deepEqual(faltou(rodar(p, 'varrer', '--preparados')), ['lib'], 'troca');
  git(p, 'commit', '-qm', 'z', '--allow-empty');
  assert.deepEqual(faltou(rodar(p, 'varrer', '--base', 'main')), ['lib']);
  aceitar(p, 'lib/');
  assert.equal(rodar(p, 'varrer', '--base', 'main').status, 0);
  por(p, '.securecode/config.json', '{"ignorar":["lib/"]}');
  assert.equal(rodar(p, 'varrer', '--base', 'main').status, 0);
});

test('dois nomes fora do UTF-8 não viram um só', (t) => {
  const p = comCommit(t);
  indice(p, '100644', blob(p, 'eval(x)\n'), 'a\xfe.js');
  indice(p, '100644', blob(p, 'ok()\n'), 'a\xff.js');
  const r = rodar(p, 'varrer', '--preparados');
  assert.deepEqual([r.status, r.lidos, r.achados.map((a) => a.id)], [1, 2, ['INJ-003']]);
  git(p, 'commit', '-qm', 'y');
  assert.equal(rodar(p, 'varrer', '--base', 'main').status, 1);
  assert.equal(faltou(rodar(p, 'varrer', '--tudo')).length, 2);
  for (const campo of ['naoConferido', 'ignorar']) {
    const q = comCommit(t);
    indice(q, '100644', blob(q, 'eval(x)\n'), Buffer.from('ação/a').toString('latin1') + '\xfe.js');
    por(q, '.securecode/config.json', JSON.stringify({ ignorar: [], [campo]: campo === 'ignorar' ? ['ação/'] : [{ caminho: 'ação/', motivo: 'conferido em outro lugar' }] }));
    assert.equal(rodar(q, 'varrer', '--tudo').status, 0, campo);
  }
});

test('nomes que só mudam a maiúscula não contam como dois lidos no mesmo arquivo', (t) => {
  const p = comCommit(t);
  por(p, 'a.js', 'ok()\n');
  if (!fs.existsSync(path.join(p, 'A.JS'))) return t.skip('o disco separa maiúscula de minúscula');
  git(p, 'add', '-A');
  indice(p, '100644', blob(p, 'eval(x)\n'), 'A.js');
  assert.deepEqual(faltou(rodar(p, 'varrer', '--tudo')), ['A.js', 'a.js']);
});

test('ponteiro do Git LFS não conta como lido, e cabeçalho falso não esconde achado', (t) => {
  const p = projeto(t);
  const ponteiro = `version https://git-lfs.github.com/spec/v1\noid sha256:${'a'.repeat(64)}\nsize 99\n`;
  por(p, 'd.csv', ponteiro);
  por(p, 'foto.png', ponteiro);
  por(p, 'a.js', `${ponteiro}eval(x)\n`);
  const r = rodar(p, 'varrer', '--tudo');
  assert.deepEqual([r.status, faltou(r), r.achados.map((a) => a.id)], [1, ['a.js', 'd.csv'], ['INJ-003']]);
});

test('arquivo só apagado do disco não é falta. Fora do checkout parcial, é', (t) => {
  const p = projeto(t);
  por(p, 'a.js', 'ok()\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  fs.rmSync(path.join(p, 'a.js'));
  let r = rodar(p, 'varrer', '--tudo');
  assert.deepEqual([r.status, r.pulados.map((x) => x.arquivo)], [0, ['a.js']]);
  assert.deepEqual(faltou(comFalso(p, {})), ['a.js'], 'o Opengrep só lê o disco');
  indice(p, '100644', blob(p, 'eval(x)\n'), 'aux/c?.js');
  assert.equal(rodar(p, 'varrer', '--tudo').status, 1, 'nome que o Windows não grava');
  git(p, 'rm', '-q', '--cached', 'aux/c?.js');
  link(p, 'sumiu.js', '../fora.js');
  assert.deepEqual(faltou(rodar(p, 'varrer', '--tudo')), ['sumiu.js'], 'link apagado continua sendo link');
  git(p, 'rm', '-q', '--cached', 'sumiu.js');
  git(p, 'update-index', '--skip-worktree', 'a.js');
  r = rodar(p, 'varrer', '--tudo');
  assert.deepEqual([r.status, faltou(r)], [2, ['a.js']]);
});

test('conflito aberto e troca de arquivo por link não passam calados', (t) => {
  const p = comCommit(t);
  por(p, 'velho.js', 'eval(x)\n');
  por(p, 'a.js', 'a()\n');
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'a');
  for (const [n, e] of [['1', 'a()'], ['2', 'b()'], ['3', 'c()']]) execFileSync('git', ['update-index', '--index-info'], { cwd: p, input: `${n === '1' ? `0 ${'0'.repeat(40)}\ta.js\n` : ''}100644 ${blob(p, `${e}\n`)} ${n}\ta.js\n` });
  assert.deepEqual(faltou(rodar(p, 'varrer', '--preparados')), ['a.js']);
  git(p, 'reset', '-q', '--hard');
  link(p, 'a.js', '../x');
  por(p, 'velho.js', 'eval(x)\neval(y)\n');
  git(p, 'add', 'velho.js');
  const r = rodar(p, 'varrer', '--preparados');
  assert.deepEqual([faltou(r), r.achados.map((a) => a.linha)], [['a.js'], [2]], 'a troca de tipo não desalinha as linhas novas');
});

test('link no disco também aparece', (t) => {
  const p = projeto(t);
  try { fs.symlinkSync(path.join('..', 'fora.js'), path.join(p, 'fora.js')); } catch { return t.skip('sem permissão para criar link'); }
  for (const modo of ['--tudo', '--alterados']) assert.equal(rodar(p, 'varrer', modo).status, 2, modo);
});

test('lacuna aceita continua à vista, vale só para o caminho e não esconde achado', (t) => {
  const p = projeto(t);
  por(p, 'dados.csv', grande());
  aceitar(p, 'dados.csv');
  let r = rodar(p, 'varrer', '--tudo');
  assert.deepEqual([r.status, r.resultado.aceitos, r.pulados[0].aceito], [0, 1, 'conferido em outro lugar']);
  por(p, 'outro/dados.csv', grande());
  assert.equal(rodar(p, 'varrer', '--tudo').status, 2);
  aceitar(p, '*.csv', '*.js', '*.txt');
  por(p, 'a.js', 'eval(x)\n');
  por(p, 'b.txt', FALSO.aws);
  por(p, 'c.js', grande('ok()\n'));
  r = rodar(p, 'varrer', '--tudo');
  assert.deepEqual([r.status, r.resultado.bloqueios, r.resultado.faltas], [1, 3, 0], 'aceitar a lacuna não dispensa regra, segredo nem código que não pôde ser lido');
});

test('configuração com campo estranho, motivo curto ou caminho amplo demais é recusada', (t) => {
  const p = projeto(t);
  const motivo = 'conferido em outro lugar';
  for (const ruim of [{ ignora: [] }, { naoConferido: {} }, { naoConferido: [{ caminho: 'a', motivo: 'ok' }] }, { naoConferido: [{ caminho: 'a' }] }, { naoConferido: [{ caminho: 'a', motivo, ate: '2030' }] }, ...['*', '**', '/', '.', './', '', '*.', 'a/*', '../x', ' '].map((caminho) => ({ naoConferido: [{ caminho, motivo }] }))]) {
    por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], ...ruim }));
    assert.equal(node([path.join(p, '.securecode/guard/varrer.mjs'), '--tudo'], { cwd: p }).status, 2, JSON.stringify(ruim));
  }
  aceitar(p, '.github/x.yml', 'go.mod', 'vendor/', '*.vue', 'com espaço.csv');
  assert.equal(rodar(p, 'varrer', '--tudo').status, 0);
});

// Um Opengrep de mentira: o node recebe "scan" como arquivo e devolve o que o teste mandar.
const comFalso = (p, saida) => {
  por(p, 'scan', `console.log(${JSON.stringify(JSON.stringify({ results: [], errors: [], paths: { scanned: [] }, ...saida }))})\n`);
  return analisarFluxo({ raiz: p, programa: process.execPath });
};

test('fluxo: linguagem sem regra, leitura parcial e arquivo grande são falta. Pasta de teste não', (t) => {
  const p = projeto(t);
  por(p, 'a.js', 'ok()\n');
  por(p, 'tests/b.js', 'ok()\n');
  por(p, 'q.py', 'def f(:\n');
  por(p, 'g.js', grande('ok()\n'));
  for (const a of ['A.vue', 'B.vue', 'src/main.rs']) por(p, a, 'x\n');
  const saida = { errors: [{ path: 'q.py', type: 'PartialParsing', level: 'warn' }], paths: { scanned: ['a.js', 'q.py'] } };
  let r = comFalso(p, saida);
  assert.deepEqual([faltou(r), r.semRegra, r.lidos], [['*.rs', '*.vue', 'g.js', 'q.py'], 3, 2]);
  assert.ok(r.pulados.some((x) => x.arquivo === 'tests/b.js' && !x.falta));
  aceitar(p, '*.vue', 'src/main.rs', 'q.py', 'g.js');
  r = comFalso(p, saida);
  assert.deepEqual([faltou(r), r.pulados.filter((x) => x.aceito).length], [[], 4]);
  aceitar(p, 'A.vue', '*.rs', 'q.py', 'g.js');
  assert.deepEqual(faltou(comFalso(p, saida)), ['*.vue'], 'aceitar um arquivo não aceita a linguagem');
});

test('fluxo: o que o Opengrep não leu só é fora do alcance se está na lista dele', (t) => {
  const p = projeto(t);
  for (const a of ['src/a.js', 'B.JS', 'src/n.ipynb', 'x.jsp', 'dist/c.js', 'x.min.js', 'y_test.go', 'contests/d.js', 'x.sh']) por(p, a, 'x\n');
  git(p, 'add', '-Af');
  const r = comFalso(p, {});
  assert.deepEqual([faltou(r), r.lidos], [['*.ipynb', '*.jsp', 'B.JS', 'contests/d.js', 'src/a.js'], 0]);
  assert.ok(r.pulados.some((x) => x.arquivo === '*.sh' && !x.falta));
  assert.ok(!faltou(comFalso(p, { paths: { scanned: ['./src/a.js'] } })).includes('src/a.js'));
});

test('versoes: o que o git ignora não conta, e trava solta ou pasta de fora conta', (t) => {
  const p = projeto(t);
  por(p, '.gitignore', 'dist/\n');
  por(p, 'dist/package.json', '{"name":"x"}');
  por(p, 'dist/go.mod', 'module x\n');
  const ver = () => rodar(p, 'versoes', '--sem-snyk');
  assert.deepEqual([ver().status, ver().lacunas], [0, []]);
  git(p, 'add', '-f', 'dist/go.mod');
  assert.deepEqual([ver().status, ver().lacunas.map((l) => l.arquivo)], [2, ['dist/']]);
  git(p, 'rm', '-qf', 'dist/go.mod');
  for (const a of ['x.vbproj', 'gems.rb', 'build.sbt', 'go.work', 'solta/Cargo.lock']) por(p, a, 'x\n');
  por(p, 'repo/build/go.mod', 'module y\n');
  git(path.join(p, 'repo'), 'init', '-q');
  const fora = `${p}-fora`;
  fs.mkdirSync(fora);
  t.after(() => fs.rmSync(fora, { recursive: true, force: true }));
  por(fora, 'go.mod', 'module z\n');
  fs.symlinkSync(fora, path.join(p, 'app'), 'junction');
  assert.deepEqual(ver().lacunas.map((l) => l.arquivo).sort(), ['app/', 'build.sbt', 'gems.rb', 'go.work', 'repo/build/', 'solta/Cargo.lock', 'x.vbproj']);
});

test('versoes: pasta com ponto que está no git é lida, e a que o git ignora não', (t) => {
  const p = projeto(t);
  por(p, '.gitignore', '.cache/\n');
  por(p, '.cache/go.mod', 'module x\n');
  const ver = () => rodar(p, 'versoes', '--sem-snyk');
  assert.equal(ver().status, 0);
  por(p, '.infra/go.mod', 'module x\n');
  por(p, '.infra/app/package.json', '{"dependencies":{"left-pad":"*"}}');
  const r = ver();
  assert.deepEqual([r.status, r.lacunas.map((l) => l.arquivo), r.resultado.bloqueios], [1, ['.infra/go.mod'], 1]);
});

test('versoes: pasta que é link pode ser ignorada, e projeto sem dependência não é incompleto', (t) => {
  const p = projeto(t);
  const fora = `${p}-fora`;
  fs.mkdirSync(fora);
  t.after(() => fs.rmSync(fora, { recursive: true, force: true }));
  por(fora, 'go.mod', 'module z\n');
  fs.symlinkSync(fora, path.join(p, 'app'), 'junction');
  por(p, '.securecode/config.json', '{"ignorar":["app/"]}');
  por(p, 'c/Cargo.toml', '[package]\nname = "meu"\nversion = "0.1.0"\n');
  por(p, 'c/Cargo.lock', 'version = 3\n\n[[package]]\nname = "meu"\nversion = "0.1.0"\n');
  por(p, 'u/pyproject.toml', '[project]\nname = "Meu_Py"\nversion = "1"\n');
  por(p, 'u/uv.lock', 'version = 1\n\n[[package]]\nname = "meu-py"\nversion = "1"\nsource = { virtual = "." }\n');
  const r = rodar(p, 'versoes', '--sem-snyk');
  assert.deepEqual([r.status, r.resultado.estado, r.lacunas, r.fora], [0, 'nao-se-aplica', [], []]);
  por(p, 'c/Cargo.lock', 'version = 3\n\n[[package]]\nname = "meu"\nversion = "0.1.0"\n\n[[package]]\nname = "outro"\nversion = "0.1.0"\n');
  assert.equal(rodar(p, 'versoes', '--sem-snyk').status, 2, 'pacote que não é o projeto continua contando');
});

test('versoes: manifesto que não é lido deixa incompleto, mesmo com outro conferido', (t) => {
  const p = projeto(t);
  por(p, 'go.mod', 'module x\n');
  por(p, 'app/pubspec.yaml', 'name: x\n');
  let r = rodar(p, 'versoes', '--sem-snyk');
  assert.deepEqual([r.status, r.resultado.estado, r.lacunas.map((l) => l.arquivo).sort()], [2, 'incompleto', ['app/pubspec.yaml', 'go.mod']]);
  assert.match(r.erro, /incompleta/);
  aceitar(p, 'go.mod', 'app/');
  r = rodar(p, 'versoes', '--sem-snyk');
  assert.deepEqual([r.status, r.resultado.estado, r.resultado.aceitos], [0, 'lacunas-aceitas', 2]);
});
