import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from './apoio.mjs';

const PASTA = path.join(REPO, 'kit/securecode/guias');
const guias = fs.readdirSync(PASTA).map((f) => ({ nome: f.replace(/\.md$/, ''), texto: fs.readFileSync(path.join(PASTA, f), 'utf8') }));
const semCodigo = (t) => t.replace(/^```[\s\S]*?^```$/gm, '').replace(/`[^`\n]*`/g, '');

test('a lista das instruções e a pasta de guias são iguais', () => {
  const instrucoes = fs.readFileSync(path.join(REPO, 'kit/instrucoes.md'), 'utf8');
  const trecho = instrucoes.slice(instrucoes.indexOf('- **Linguagens:**'), instrucoes.indexOf('O guia envelhece'));
  const citados = [...trecho.matchAll(/`([a-z-]+)`/g)].map((m) => m[1]);
  assert.deepEqual(citados.toSorted(), guias.map((g) => g.nome).toSorted());
});

test('toda regra de área está na tabela das instruções, e a tabela não cita regra que não existe', () => {
  const instrucoes = fs.readFileSync(path.join(REPO, 'kit/instrucoes.md'), 'utf8');
  const citadas = [...instrucoes.matchAll(/^\|.*`\.securecode\/regras\/([a-z-]+\.md)` \|/gm)].map((m) => m[1]);
  assert.deepEqual(citadas.toSorted(), fs.readdirSync(path.join(REPO, 'kit/securecode/regras')).toSorted());
});

test('a regra de código correto tem fonte, não é longa e só libera o SonarQube com autorização', () => {
  const t = fs.readFileSync(path.join(REPO, 'kit/securecode/regras/codigo-correto.md'), 'utf8');
  assert.match(t, /Conferido em \d\d\/\d\d\/\d{4}/);
  assert.ok(t.length < 7500, `${t.length} caracteres`);
  assert.doesNotMatch(semCodigo(t.replace(/^---[\s\S]*?\n---\n/, '')), /[—–;]/);
  assert.doesNotMatch(t, /\]\((?!https:\/\/)/);
  assert.ok((t.match(/\]\(https:/g) ?? []).length >= 12, 'regra sem fonte');
  const sonar = t.split('\n').filter((l) => /sonar/i.test(l));
  assert.equal(sonar.length, 2, 'linha nova sobre o SonarQube: confira a licença e atualize este teste');
  assert.match(sonar[0], /Não mude a configuração nem marque achado como falso positivo/);
  assert.match(sonar[1], /só leia com a pessoa autorizando, e pelo servidor MCP oficial/);
  assert.match(fs.readFileSync(path.join(REPO, 'kit/instrucoes.md'), 'utf8'), /Erro nunca é engolido, promessa nunca fica sem destino/);
  assert.match(fs.readFileSync(path.join(REPO, 'kit/skills/revisar-seguranca/SKILL.md'), 'utf8'), /\*\*Correção:\*\*.*codigo-correto\.md/);
});

for (const { nome, texto } of guias) {
  test(`guia ${nome} tem data, seções, exemplo e fonte oficial`, () => {
    assert.match(texto, /^# .+\n\nConferido em \d\d\/\d\d\/\d{4}, para /);
    for (const s of ['Faça', 'Não faça', 'Exemplo', 'Muda entre versões', 'Manual oficial']) assert.ok(texto.includes(`\n## ${s}\n`), s);
    assert.match(texto, /errado/);
    assert.ok(texto.length < 7500, `${texto.length} caracteres: guia longo não é lido`);
    assert.equal((texto.match(/^```/gm) ?? []).length % 2, 0);
    assert.doesNotMatch(semCodigo(texto), /[—–;]/);
    assert.doesNotMatch(texto, /\]\((?!https:\/\/)/);
    const regras = texto.slice(texto.indexOf('## Faça'), texto.indexOf('## Exemplo')).split('\n').filter((l) => l.startsWith('- '));
    const comFonte = regras.filter((l) => l.includes('](https://')).length;
    assert.ok(regras.length >= 12 && comFonte / regras.length >= 0.7, `${comFonte} de ${regras.length} regras com fonte`);
  });
}
