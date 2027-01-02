import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FALSO, git, node, por, projeto } from './apoio.mjs';
import { analisar } from '../kit/securecode/guard/motor.mjs';
import { aplicar, erroNasExcecoes } from '../kit/securecode/guard/excecoes.mjs';

const HOJE = '2027-01-02';
const dias = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const base = { regra: 'INJ-003', caminho: 'a.js', trecho: '0123456789abcdef', motivo: 'expressão fixa do sistema', pedidoPor: 'Claude', aprovador: 'Ana', ate: '2027-06-30' };
const achar = (texto, caminho = 'a.js', linhas = null) => analisar(caminho, texto, linhas, false);
const para = (a, extra = {}) => ({ ...base, regra: a.id, caminho: a.arquivo, trecho: a.trecho, ...extra });
const abertos = (texto, excecoes, caminho, linhas) => aplicar(achar(texto, caminho, linhas), { excecoes }, { hoje: HOJE }).achados.map((a) => a.linha);

test('registro recusa o que não é aprovação de verdade', () => {
  assert.equal(erroNasExcecoes([base], HOJE), null);
  assert.equal(erroNasExcecoes(undefined, HOJE), null);
  const { ate, ...semData } = base;
  const casos = [
    [semData, /campos/], [{ ...base, obs: 'x' }, /campos/], [null, /campos/], ['x', /campos/], [{ ...base, motivo: 5 }, /texto/],
    [{ ...base, regra: 'SEG-002' }, /não aceita/], [{ ...base, regra: 'ARQ-001' }, /não aceita/], [{ ...base, regra: '*' }, /regra/],
    [{ ...base, caminho: 'src/' }, /arquivo só/], [{ ...base, caminho: '*.js' }, /arquivo só/], [{ ...base, caminho: './a.js' }, /arquivo só/], [{ ...base, caminho: ' ' }, /arquivo só/],
    [{ ...base, trecho: '*' }, /trecho/], [{ ...base, trecho: '' }, /trecho/], [{ ...base, motivo: 'ok' }, /motivo/], [{ ...base, motivo: 'x'.repeat(301) }, /motivo/], [{ ...base, motivo: '\u200b'.repeat(12) }, /motivo/],
    [{ ...base, pedidoPor: 'Ana' }, /própria/], [{ ...base, pedidoPor: '@ana' }, /própria/], [{ ...base, pedidoPor: 'A.N.A' }, /própria/],
    ...['Claude', 'claude-code', '@codex', 'GPT 5', 'IA', 'dependabot[bot]', 'meu-bot', 'O Claude', 'Anthropic Claude', 'Assistente de IA', 'Opus 5.6'].map((aprovador) => [{ ...base, pedidoPor: 'Ana', aprovador }, /pessoa|nome/]),
    [{ ...base, aprovador: 'ana@exemplo.test' }, /e-mail/], [{ ...base, aprovador: '' }, /e-mail/],
    [{ ...base, ate: '2027-02-30' }, /data/], [{ ...base, ate: 'sempre' }, /data/], [{ ...base, ate: '9999-12-31' }, /12 meses/], [{ ...base, ate: '2028-01-03' }, /12 meses/],
  ];
  for (const [e, re] of casos) assert.match(erroNasExcecoes([e], HOJE) ?? 'aceito', re, JSON.stringify(e));
  for (const aprovador of ['Iara', 'Aida', 'Agenor', 'Claudete', 'Claude Dupont', 'Ai Nakamura', 'Talbot', "Joana D'Arc", 'Ana D’Ávila', 'José'.normalize('NFD'), 'José da Silva']) assert.equal(erroNasExcecoes([{ ...base, aprovador }], HOJE), null, aprovador);
  assert.equal(erroNasExcecoes([{ ...base, ate: '2028-01-02' }], HOJE), null);
  assert.equal(erroNasExcecoes([{ ...base, ate: '2020-01-01' }], HOJE), null, 'vencida não derruba a configuração');
  assert.match(erroNasExcecoes([base, { ...base, aprovador: 'Bia' }], HOJE), /repete/);
  assert.match(erroNasExcecoes({}, HOJE), /lista/);
});

test('a exceção acompanha a linha, e não se estende a mais nada', () => {
  const t = 'eval(a);\nok();\neval(b);\n';
  const e = [para(achar(t)[0])];
  assert.deepEqual(abertos(t, e), [3], 'vale só para o trecho aprovado');
  assert.deepEqual(abertos(`\n\n  ${t}`, e), [5], 'mudou de linha e de recuo');
  assert.deepEqual(abertos(t.replaceAll('\n', '\r\n'), e), [3]);
  assert.deepEqual(abertos('eval(a + c);\nok();\n', e), [1], 'mudou o código');
  assert.deepEqual(abertos('eval(a);\n', e, 'b.js'), [1], 'outro arquivo');
  assert.deepEqual(abertos('eval(a); eval(c);\n', e), [1], 'mais código na mesma linha');
});

test('cópia colada não pega carona, nem olhando só as linhas novas', () => {
  const e = [para(achar('eval(a)\n')[0])];
  assert.deepEqual(abertos('eval(a)\neval(a)\n', e), [1, 2]);
  assert.deepEqual(abertos('eval(a)\neval(a)\n', e, 'a.js', new Set([1])), [1]);
  const dois = achar('eval(a)\neval(a)\n');
  assert.notEqual(dois[0].trecho, dois[1].trecho);
  assert.deepEqual(abertos('eval(a)\neval(a)\n', [para(dois[0])]), [2]);
});

test('o que está fora da linha também derruba a exceção', () => {
  const casos = [
    ['a.js', 'eval(\n  TABELA\n)\nok()\n', 'TABELA', 'req.body.x'],
    ['a.js', 'eval(")" +\n  A)\n', '  A', '  req.body.x'],
    ['a.js', '}); eval(\n  A\n)\n', '  A', '  req.body.x'],
    ['a.js', 'eval(a\n  || b)\n', 'b)', 'req.q)'],
    ['a.js', 'const f = eval(a)\n  + eval2(b)\n', '(b)', '(req.q)'],
    ['a.py', 'os.system(\n    COMANDO\n)\n', 'COMANDO', 'request.args'],
    ['a.py', 'pickle.loads(\n    FIXO\n)\n', 'FIXO', 'request.data'],
    ['a.js', 'res.cookie("s", v, { httpOnly: false,\n  secure: true })\n', 'secure: true', 'secure: false'],
    ...[
      ['a.js', 'eval( // 1) tabela\n  FIXO\n);'], ['a.js', 'eval( /* fim); */\n  FIXO\n);'], ['a.py', 'os.system(  # roda :)\n  FIXO\n)'],
      ['a.js', 'el.innerHTML = a\n  // nota\n  + FIXO'], ['a.js', 'el.innerHTML = a\n\n  + FIXO;'], ['a.js', 'el.innerHTML = a // x;\n  + FIXO;'], ['a.js', 'el.innerHTML = a\n  - FIXO;'],
      ['a.js', 'eval(s.replace(/\\)/g, "")\n  /* n */ + FIXO);'], ['a.js', 'eval(s.replace(/[)";]/g, a);\n  FIXO);'], ['a.js', 'eval(`\n 1) a ${a}\n`\n , FIXO);'], ['a.js', 'x = `;\n`; eval(`${a};\n ${FIXO}`);'],
      ['a.php', '<?php eval(<<<eot\n ) $a\neot\n . FIXO);'], ['a.php', "<?php eval('\n' . $a . ';\n' . FIXO);"], ['a.rb', 'Marshal.load(<<~eot)\n  FIXO\neot'], ['a.rb', 'system "ls #{a}" or\n  FIXO'], ['a.vue', '<p v-html="\n  FIXO\n"></p>'],
      ['a.py', 'subprocess.run(\n  FIXO,\n  shell=True\n)'], ['a.py', 'subprocess.run(FIXO,\n  shell=True)'], ['a.py', 'x = (\n  os.system(a)\n  + FIXO\n)'], ['a.py', "x = f'''\n{eval(a)}\n{FIXO}\n'''"],
      ['a.js', 'https.request({ host: FIXO,\n  rejectUnauthorized: false });'], ['a.js', 'el.x = FIXO +\n  eval(b);'], ['a.js', 'el.x = FIXO + // nota;\n  eval(b);'], ['a.js', 'el.x = FIXO\n  // nota\n  || eval(b);'],
      ['a.php', '<?php\ncurl_setopt_array($c, [CURLOPT_URL => FIXO,\n  CURLOPT_SSL_VERIFYPEER => false]);'], ['a.go', 'abrir(FIXO,\n  &tls.Config{InsecureSkipVerify: true})'], ['a.go', 'c := FIXO +\n  f(&tls.Config{InsecureSkipVerify: true})'],
      ['a.js', '// uma ` solta\nconst t = `\n eval(${eval(a)});\n ${FIXO}`;'],
      ['a.js', 'const o = { host: FIXO, tls: {\n  rejectUnauthorized: false } };'], ['a.go', 'c := &Cfg{Host: FIXO, TLS: &tls.Config{\n\tInsecureSkipVerify: true}}'], ['a.go', 'c := Cfg{H: &tls.Config{InsecureSkipVerify: true}, O: Opts{\n\tKey: FIXO,\n}}'], ['a.go', 'return &tls.Config{InsecureSkipVerify: true}, Opts{\n\tFIXO,\n}'], ['a.go', 'return md5.New(), Opts{\n\tFIXO,\n}'],
      ['a.js', 'eval(() => { x();\n}, FIXO);'],
    ].map(([n, c]) => [n, `${c}\n`, 'FIXO', 'req.body.x']),
    ['n.ipynb', JSON.stringify({ cells: [{ cell_type: 'code', source: ['eval(\n', '  A\n', ')\n'] }] }), '  A', '  input()'],
  ];
  const semAchado = [];
  for (const [nome, antes, de, por2] of casos) {
    const a = achar(antes, nome);
    if (!a.length) { semAchado.push(antes); continue; }
    const e = a.map((x) => para(x));
    assert.deepEqual(abertos(antes, e, nome), [], nome);
    assert.ok(antes.includes(de));
    assert.ok(abertos(antes.replace(de, por2), e, nome).length, `${nome} ${antes}`);
  }
  assert.deepEqual(semAchado, []);
});

test('o trecho é o mesmo em todo modo, mesmo quando só a segunda linha mudou', () => {
  const t = 'res.cookie("s", v, { httpOnly: false,\n  secure: false })\n';
  const inteiro = achar(t), novo = achar(t, 'a.js', new Set([2]));
  assert.deepEqual(novo.map((a) => a.trecho), inteiro.map((a) => a.trecho));
});

test('com segredo no trecho não há impressão digital nem exceção, em nenhum modo', () => {
  const t = `const k = '${FALSO.aws}'; eval(k)\n`;
  for (const linhas of [null, new Set([1])]) {
    const a = achar(t, 'a.js', linhas);
    assert.deepEqual(a.map((x) => [x.id.slice(0, 3), x.trecho]).sort(), [['INJ', undefined], ['SEG', undefined]]);
  }
  const duas = achar(`eval(\n  '${FALSO.aws}'\n)\n`, 'a.js', new Set([1])).filter((a) => a.id === 'INJ-003');
  assert.deepEqual(duas.map((a) => a.trecho), [undefined]);
});

test('linha claramente fechada fica presa só à linha, e a dúvida prende ao arquivo', () => {
  const alcance = (t, nome) => achar(t, nome).filter((a) => a.trecho).map((a) => a.alcance)[0];
  for (const [nome, t] of [['a.js', 'eval(a);'], ['a.ts', '  if (x) { eval(a);'], ['a.js', 'db.query(`SELECT ${a}`); eval("//" + b);'], ['a.py', 'os.system(a)'], ['a.py', 'if eval(a):'], ['a.js', '// securecode-ignorar INJ-003: expressão fixa\neval(a);'], ['a.js', 'ok(); // it\'s\neval(a);'], ['a.js', 'if (x) {\n  eval(a);'], ['a.py', 'def f(x):\n    """Nota (sem par."""\n    # don\'t\n    eval(a)'], ['a.php', '<?php\nok();\n// don\'t\neval($a);']]) assert.equal(alcance(t, nome), 'linha', t);
  for (const [nome, t] of [['a.js', 'eval(a)'], ['a.js', '}); eval(a);'], ['a.js', 'eval(a); // x'], ['a.js', 'eval(\na);'], ['a.js', 'x = `\n${eval(a)};\n`;'], ['a.py', 'os.system(a) # x'], ['a.py', 'x = [os.system(a),'], ['a.rb', 'Marshal.load(a)'], ['a.js', 'eval(a, [b;']]) assert.equal(alcance(t, nome), 'arquivo', t);
});

test('linha em branco nova não derruba a exceção', () => {
  const t = 'x = 1\n\n`ls #{d}`\n';
  const e = achar(t, 'a.rb').map((a) => para(a));
  assert.ok(e.length);
  assert.deepEqual(abertos(`${t}\n\n`, e, 'a.rb'), []);
});

test('arquivo hostil com muitos achados não trava', () => {
  const muitos = ['eval(a)\n', 'eval(a);\n', 'eval(\n', "eval('(' + `\n"].map((l) => l.repeat(Math.floor(1_600_000 / l.length)));
  for (const l of [...muitos, `eval(a) ${'\\"'.repeat(200_000)}`, `${'eval(\n'.repeat(900)}${'"\''.repeat(300_000)}`]) {
    const ini = performance.now();
    const a = achar(l);
    assert.ok(a.length);
    assert.ok(a.length <= 1000 || !a.some((x) => x.trecho));
    assert.ok(performance.now() - ini < 8000, `${JSON.stringify(l.slice(0, 20))}: ${Math.round(performance.now() - ini)} ms`);
  }
});

test('o pedido no comentário não esconde código da impressão digital', () => {
  const antes = '/* securecode-ignorar INJ-003: expressão fixa */ eval(a)';
  const e = [para(achar(antes)[0])];
  assert.deepEqual(abertos(antes, e), []);
  assert.deepEqual(abertos(antes.replace('eval(a)', 'eval(req.body.x)'), e), [1]);
});

test('vencida reabre no dia seguinte e diz por quê', () => {
  const a = achar('eval(a)');
  const em = (hoje) => aplicar(a, { excecoes: [para(a[0], { ate: HOJE })] }, { hoje });
  assert.equal(em(HOJE).achados.length, 0);
  assert.match(em('2027-01-03').achados[0].excecao, /venceu em 2027-01-02/);
});

test('exceção escrita para segredo não é aplicada nem se passar pela validação', () => {
  const a = achar(`const x = '${FALSO.aws}'`);
  assert.equal(aplicar(a, { excecoes: [{ ...base, regra: a[0].id, trecho: undefined }] }, { hoje: HOJE }).achados.length, 1);
});

test('no projeto: bloqueia, aprova, reabre com cópia, e o registro não some', (t) => {
  const p = projeto(t);
  const varrer = (...a) => { const r = node(['.securecode/guard/varrer.mjs', ...a, '--json'], { cwd: p }); return { status: r.status, erro: r.stderr, ...(r.stdout ? JSON.parse(r.stdout) : {}) }; };
  const registrar = (...excecoes) => por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], excecoes }));
  por(p, 'a.js', 'eval(a)\n');
  git(p, 'add', '-A');
  let r = varrer('--tudo');
  assert.equal(r.status, 1);
  const e = para(r.achados[0], { ate: dias(30) });
  registrar(e);
  for (const modo of ['--tudo', '--alterados', '--preparados']) {
    r = varrer(modo);
    assert.deepEqual([r.status, r.resultado.estado, r.resultado.excecoes, r.excecoes[0]?.aprovador], [0, 'aprovado', 1, 'Ana'], modo);
  }
  assert.deepEqual(varrer('--preparados').semUso, []);
  const texto = node(['.securecode/guard/varrer.mjs', '--tudo'], { cwd: p }).stdout;
  assert.match(texto, /\[EXCEÇÃO\] INJ-003 a\.js:1, presa ao arquivo inteiro, até .*Ana/);
  assert.match(texto, /Há 1 exceção\(ões\) em vigor/);
  assert.ok(!texto.includes('eval(a)'), 'a saída não traz o código');
  por(p, 'a.js', 'eval(a)\neval(a)\n');
  assert.equal(varrer('--tudo').resultado.bloqueios, 2);
  por(p, 'a.js', 'ok()\n');
  r = varrer('--tudo');
  assert.deepEqual([r.status, r.semUso.map((x) => x.trecho)], [0, [e.trecho]]);
  registrar({ ...e, regra: 'XYZ-999' });
  assert.deepEqual(varrer('--tudo').semUso.map((x) => x.id), ['XYZ-999'], 'regra que não existe aparece');
  registrar({ ...e, aprovador: 'Claude' });
  r = varrer('--tudo');
  assert.equal(r.status, 2);
  assert.match(r.erro, /"excecoes", item 1/);
});

test('mudança que derruba a exceção aparece no commit e no PR, mesmo fora das linhas novas', (t) => {
  const p = projeto(t);
  const varrer = (...a) => JSON.parse(node(['.securecode/guard/varrer.mjs', ...a, '--json'], { cwd: p }).stdout);
  por(p, 'a.js', 'eval(\n  TABELA\n);\n');
  por(p, 'velho.js', 'eval(a);\n');
  const e = para(varrer('--tudo').achados.find((a) => a.arquivo === 'a.js'), { ate: dias(30) });
  const config = (ate) => por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], excecoes: [{ ...e, ate }] }));
  config(dias(30));
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  git(p, 'switch', '-qc', 'nova');
  por(p, 'a.js', 'eval(\n  req.body.x\n);\n');
  por(p, 'velho.js', 'eval(a);\nok();\n');
  git(p, 'add', '-A');
  assert.deepEqual(varrer('--alterados').achados.map((a) => a.arquivo), ['a.js'], 'o achado antigo sem exceção continua fora das linhas novas');
  assert.deepEqual(varrer('--preparados').achados.map((a) => `${a.arquivo}:${a.linha}`), ['a.js:1']);
  git(p, 'commit', '-qm', 'y');
  assert.deepEqual(varrer('--base', 'main').achados.map((a) => `${a.arquivo}:${a.linha}`), ['a.js:1']);
  por(p, 'velho.js', 'eval(a);\neval(b);\n');
  por(p, 'a.js', 'ok();\n');
  git(p, 'add', '-A');
  assert.deepEqual(varrer('--preparados').achados.map((a) => a.arquivo), ['velho.js'], 'quem corrigiu não é acusado');
  por(p, 'a.js', 'eval(\n  TABELA\n);\n\n');
  por(p, 'velho.js', 'eval(a);\n');
  git(p, 'add', '-A');
  assert.equal(varrer('--preparados').achados.length, 0, 'voltou ao que foi aprovado');
  config('2020-01-01');
  assert.match(varrer('--preparados').achados[0].excecao, /venceu/);
});

test('corrigir o que estava em exceção não acusa achado antigo do mesmo arquivo', (t) => {
  const p = projeto(t);
  const varrer = (...a) => JSON.parse(node(['.securecode/guard/varrer.mjs', ...a, '--json'], { cwd: p }).stdout);
  por(p, 'a.js', 'eval(a);\neval(b);\nok();\n');
  const e = para(varrer('--tudo').achados[0], { ate: dias(30) });
  por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], excecoes: [e] }));
  git(p, 'add', '-A');
  git(p, 'commit', '-qm', 'x');
  for (const [texto, linhas] of [['ok();\neval(b);\nok();\n', []], ['eval(a);\neval(b);\nok(1);\n', []], ['eval(a + 1);\neval(b);\nok();\n', [1]]]) {
    por(p, 'a.js', texto);
    git(p, 'add', '-A');
    for (const modo of ['--alterados', '--preparados']) assert.deepEqual(varrer(modo).achados.map((a) => a.linha).sort(), linhas, `${modo} ${texto}`);
  }
});

test('corrigir um achado antigo não esconde a queda da exceção de outro', (t) => {
  const p = projeto(t);
  const varrer = (...a) => JSON.parse(node(['.securecode/guard/varrer.mjs', ...a, '--json'], { cwd: p }).stdout);
  for (const [i, [antes, depois, linha]] of [
    ['eval(\n  T\n);\neval(b);\n', 'eval(\n  req.body.x\n);\nok();\n', 1],
    ['eval(a)\neval(b)\n', 'eval(a)\nok()\n', 1],
    ['eval(\n  T\n);\neval(\n  X\n);\n', 'eval(\n  req.body.x\n);\nok();\n', 1],
    // Bloco copiado e colado: o texto do aprovado e o do antigo são iguais.
    ['function f() {\neval(a);\nx();\ny();\n}\nfunction g() {\neval(a);\nx();\ny();\n}\n', 'function f() {\neval(a);\nx();\ny();\n}\nfunction g() {\nok();\nx();\ny();\n}\n', 2],
    ['eval(\n1,\n2,\n3,\n4,\nT\n);\neval(\n1,\n2,\n3,\n4,\nX\n);\n', 'eval(\n1,\n2,\n3,\n4,\nreq.body.x\n);\nok();\n', 1],
  ].entries()) {
    por(p, '.securecode/config.json', '{"ignorar":[]}');
    por(p, 'a.js', antes);
    const e = para(varrer('--tudo').achados[0], { ate: dias(30) });
    por(p, '.securecode/config.json', JSON.stringify({ ignorar: [], excecoes: [e] }));
    git(p, 'add', '-A');
    git(p, 'commit', '-qm', `antes ${i}`);
    git(p, 'branch', '-f', 'base');
    por(p, 'a.js', depois);
    git(p, 'add', '-A');
    for (const modo of ['--alterados', '--preparados']) assert.deepEqual(varrer(modo).achados.map((a) => a.linha), [linha], `${modo} ${antes}`);
    git(p, 'commit', '-qm', `depois ${i}`);
    const r = varrer('--base', 'base');
    assert.deepEqual(r.achados.map((a) => a.linha), [linha]);
    assert.ok(!JSON.stringify(r).includes('req.body'), 'a saída não traz o código');
  }
});

test('em Python o recuo conta, na linha e no arquivo inteiro', () => {
  for (const [fim, alcance] of [['', 'linha'], [' # x', 'arquivo']]) {
    const t = `if ok:\n    y()\n    os.system(a)${fim}\n`;
    const a = achar(t, 'a.py');
    assert.deepEqual(a.map((x) => x.alcance), [alcance]);
    assert.deepEqual(abertos(t, a.map((x) => para(x)), 'a.py'), []);
    assert.deepEqual(abertos(t.replace('    os', 'os'), a.map((x) => para(x)), 'a.py'), [3]);
  }
  const js = achar('if (x) {\n  eval(a);\n}\n').map((x) => para(x));
  assert.deepEqual(abertos('if (x) {\n      eval(a);\n}\n', js), []);
});

test('arquivo do kit instalado inclui o registro', (t) => {
  assert.ok(fs.existsSync(path.join(projeto(t), '.securecode/guard/excecoes.mjs')));
});
