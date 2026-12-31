import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, node, pasta, por, projeto } from './apoio.mjs';
import { FICHA, conferirFicha, filtrar, lerAsvs, montarFicha } from '../kit/securecode/guard/asvs.mjs';

const asvs = lerAsvs();
const asvsEm = (p, ...args) => node(['.securecode/guard/asvs.mjs', ...args], { cwd: p });

test('traz os 345 requisitos do ASVS 5.0.0, com os níveis oficiais', () => {
  assert.equal(asvs.requisitos.length, 345);
  assert.equal(new Set(asvs.requisitos.map((r) => r.id)).size, 345);
  assert.deepEqual([1, 2, 3].map((n) => asvs.requisitos.filter((r) => r.nivel === n).length), [70, 183, 92]);
  assert.equal(Object.keys(asvs.capitulos).length, 17);
  for (const r of asvs.requisitos) {
    assert.match(r.texto, /^Verifi.*[.)]$/s, r.id);
    assert.doesNotMatch(r.texto, /\p{L}- \p{L}|\s[,;)]|\( /u, r.id);
    assert.ok(asvs.secoes[`V${r.id.split('.').slice(0, 2).join('.')}`], r.id);
  }
});

test('todo requisito citado pelo kit existe no ASVS', () => {
  const ids = new Set(asvs.requisitos.map((r) => r.id));
  const kit = path.join(REPO, 'kit');
  let citados = 0;
  for (const a of fs.readdirSync(kit, { recursive: true }).filter((n) => /\.(?:md|mjs|yml)$/.test(n))) {
    for (const m of fs.readFileSync(path.join(kit, a), 'utf8').matchAll(/(?<!M)ASVS ((?:\d+\.\d+\.\d+(?:, | e )?)+)/g)) {
      for (const id of m[1].match(/\d+\.\d+\.\d+/g)) {
        if (id === '5.0.0') continue;
        citados += 1;
        assert.ok(ids.has(id), `${a}: ${id}`);
      }
    }
  }
  assert.ok(citados >= 10);
});

test('consulta por nível, capítulo e texto', () => {
  assert.equal(filtrar(asvs, { nivel: 1 }).length, 70);
  assert.equal(filtrar(asvs, { nivel: 2 }).length, 253);
  assert.ok(filtrar(asvs, { capitulo: 'v8' }).every((r) => r.id.startsWith('8.')));
  assert.deepEqual(filtrar(asvs, { capitulo: 'V8.2', nivel: 1 }).map((r) => r.id), ['8.2.1', '8.2.2']);
  assert.ok(filtrar(asvs, { buscar: 'INJECAO' }).some((r) => r.id === '1.2.4'));
  assert.throws(() => filtrar(asvs, { capitulo: 'V99' }));
});

test('ficha: cria uma vez e não sobrescreve', (t) => {
  const p = projeto(t);
  assert.equal(asvsEm(p, '--criar', '--nivel', '1').status, 0);
  por(p, FICHA, 'minha ficha');
  const r = asvsEm(p, '--criar', '--nivel', '1');
  assert.equal(r.status, 2);
  assert.equal(fs.readFileSync(path.join(p, FICHA), 'utf8'), 'minha ficha');
});

test('ficha: não grava por link para fora do projeto', (t) => {
  const p = projeto(t);
  const fora = pasta(t);
  fs.symlinkSync(fora, path.join(p, 'docs'), 'junction');
  assert.equal(asvsEm(p, '--criar', '--nivel', '1').status, 2);
  assert.deepEqual(fs.readdirSync(fora), []);
});

test('ficha nova tem pendência, e a completa com prova passa', (t) => {
  const p = projeto(t);
  asvsEm(p, '--criar', '--nivel', '1');
  const aberta = asvsEm(p, '--conferir', '--nivel', '1');
  assert.equal(aberta.status, 1);
  assert.match(aberta.stdout, /70 não verificado/);
  por(p, 'src/a.ts', 'conferir();\n');
  const cheia = fs.readFileSync(path.join(p, FICHA), 'utf8').replaceAll('| Não verificado | |', '| Atende | src/a.ts:1 |');
  por(p, FICHA, cheia);
  assert.equal(asvsEm(p, '--conferir', '--nivel', '1').status, 0);
  // Pedir o nível 2 com a ficha do nível 1 não passa.
  assert.equal(asvsEm(p, '--conferir', '--nivel', '2').status, 1);
});

test('ficha: recusa prova inventada, motivo vazio, requisito tirado ou repetido', (t) => {
  const p = pasta(t);
  por(p, 'src/a.ts', 'conferir();\n\n');
  por(path.dirname(p), `${path.basename(p)}-fora.ts`, 'x\n');
  t.after(() => fs.rmSync(`${p}-fora.ts`, { force: true }));
  por(p, FICHA, 'x\n');
  por(p, '.securecode/guard/asvs.mjs', 'x\n');
  por(p, '.claude/settings.json', '{}\n');
  por(p, 'AGENTS.md', 'x\n');
  por(p, 'src/d.py', '# confere o dono\n');
  por(p, 'src/e.c', '#define LIMITE 10\n*p = 1;\n');
  por(p, 'src/e.css', '#menu {\n');
  por(p, 'src/c.ts', '// confere o dono\n');
  por(p, 'src/módulo x/ação.ts', 'conferir();\n');
  const base = montarFicha(asvs, 1).replaceAll('| Não verificado | |', '| Atende | src/a.ts:1 |');
  assert.deepEqual(conferirFicha(asvs, base, 1, p).erros, []);
  const com = (de, para) => conferirFicha(asvs, base.replace(de, para), 1, p).erros;
  const linha = '| 8.2.2 | Atende | src/a.ts:1 |';
  assert.ok(base.includes(linha));
  for (const [caso, para] of Object.entries({
    'sem prova': '| 8.2.2 | Atende | |',
    'texto no lugar da prova': '| 8.2.2 | Atende | foi conferido |',
    'arquivo inexistente': '| 8.2.2 | Atende | src/b.ts:1 |',
    'linha inexistente': '| 8.2.2 | Atende | src/a.ts:99 |',
    'linha vazia': '| 8.2.2 | Atende | src/a.ts:2 |',
    'uma prova boa e uma ruim': '| 8.2.2 | Atende | src/a.ts:1, src/b.ts:1 |',
    'fora do projeto': `| 8.2.2 | Atende | ../${path.basename(p)}-fora.ts:1 |`,
    'segunda prova sem extensão': '| 8.2.2 | Atende | src/a.ts:1, src/nada:9 |',
    'intervalo além do fim': '| 8.2.2 | Atende | src/a.ts:1-900 |',
    'a própria ficha': '| 8.2.2 | Atende | docs/seguranca/asvs.md:1 |',
    'arquivo do kit': '| 8.2.2 | Atende | .securecode/guard/asvs.mjs:1 |',
    'configuração do agente': '| 8.2.2 | Atende | .claude/settings.json:1 |',
    'instruções do kit': '| 8.2.2 | Atende | AGENTS.md:1 |',
    'comentário em Python': '| 8.2.2 | Atende | src/d.py:1 |',
    comentário: '| 8.2.2 | Atende | src/c.ts:1 |',
    'motivo sem palavra': '| 8.2.2 | Não se aplica | .......... |',
    'sem motivo': '| 8.2.2 | Não se aplica | |',
    'situação inventada': '| 8.2.2 | Quase | src/a.ts:1 |',
    repetido: `${linha} x |\n${linha}`,
    tirado: '| x |',
  })) assert.equal(com(linha, para).length, 1, caso);
  assert.deepEqual(com(linha, '| 8.2.2 | Atende | `src/módulo x/ação.ts:1`, src/a.ts:1-2, src/e.c:1, src/e.c:2, src/e.css:1 |'), []);
  assert.deepEqual(com(linha, '| 8.2.2 | Não se aplica | o app não guarda registro de usuário |'), []);
});

test('uso errado sai com 2', (t) => {
  const p = projeto(t);
  for (const args of [['--nivel', '4'], ['--criar'], ['--conferir'], ['--x'], ['--nivel'], ['--criar', '--conferir', '--nivel', '1'], ['--capitulo', 'V99'], ['--conferir', '--nivel', '1']]) assert.equal(asvsEm(p, ...args).status, 2, args.join(' '));
});
