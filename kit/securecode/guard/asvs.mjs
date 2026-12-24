#!/usr/bin/env node
// Consulta o OWASP ASVS 5.0.0 e confere a ficha de verificação do projeto.
// Saída 0: consulta feita ou ficha completa. 1: ficha com pendência. 2: uso errado ou falha.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAIZ, barras, chamadoDireto, nomeLimpo } from './motor.mjs';

export const FICHA = 'docs/seguranca/asvs.md';
const DADOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'asvs', 'asvs-5.0.0.json');
const ESTADOS = ['Atende', 'Não atende', 'Não se aplica', 'Não verificado'];
const LIMITE = 5 * 1024 * 1024;

export const lerAsvs = () => JSON.parse(fs.readFileSync(DADOS, 'utf8'));
const capituloDe = (id) => `V${id.split('.')[0]}`;
const secaoDe = (id) => `V${id.split('.').slice(0, 2).join('.')}`;
const simples = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Nível é cumulativo: o 2 inclui o 1.
export function filtrar(asvs, { nivel = 3, capitulo = null, buscar = null } = {}) {
  const alvo = capitulo?.toUpperCase().replace(/^V?/, 'V');
  if (alvo && !asvs.capitulos[alvo] && !asvs.secoes[alvo]) throw new Error('capítulo inexistente. Use de V1 a V17, ou uma seção como V8.2');
  const texto = buscar && simples(buscar);
  return asvs.requisitos.filter((r) => r.nivel <= nivel && (!alvo || capituloDe(r.id) === alvo || secaoDe(r.id) === alvo) && (!texto || simples(`${r.texto} ${asvs.secoes[secaoDe(r.id)]}`).includes(texto)));
}

const celula = (t) => t.replace(/\|/g, '\\|');

export function montarFicha(asvs, nivel) {
  const linhas = [
    `# Ficha ASVS ${asvs.versao}, nível ${nivel}`, '',
    'Preencha só com o que foi conferido no código ou na configuração. Situações: Atende, Não atende, Não se aplica, Não verificado.',
    '"Atende" pede a prova: `caminho/arquivo.ext:linha`. As outras situações pedem o motivo ou o que falta.', '',
    'Texto dos requisitos: OWASP ASVS 5.0.0, tradução de Frederico Monteiro, CC BY-SA 4.0. Esta ficha não é certificação da OWASP.',
  ];
  let secao = '';
  for (const r of filtrar(asvs, { nivel })) {
    if (secaoDe(r.id) !== secao) {
      secao = secaoDe(r.id);
      linhas.push('', `## ${secao} ${asvs.secoes[secao]}`, '', '| Requisito | Situação | Prova ou motivo | Texto |', '|---|---|---|---|');
    }
    linhas.push(`| ${r.id} | Não verificado | | ${celula(r.texto)} |`);
  }
  return `${linhas.join('\n')}\n`;
}

const DO_KIT = /^(?:\.(?:securecode|git|claude|codex|agents|githooks)\/|(?:AGENTS|CLAUDE)\.md$)/i;
const CERQUILHA = /(?:^|\/)[^./]+$|\.(?:py|rb|sh|ya?ml|toml|tf|php|conf|ini|properties)$/i; // onde # abre comentário
const ehComentario = (arquivo, l) => /^\s*(?:\/\/|\/\*|<!--|--\s)/.test(l) || (!/\.(?:css|scss|less)$/i.test(arquivo) && /^\s*\*(?:[\s/]|$)/.test(l)) || (CERQUILHA.test(arquivo) && /^\s*#(?!\[)/.test(l));

// A prova precisa apontar para uma linha de código ou de configuração que existe, dentro do projeto. Várias se separam por vírgula.
function provaFalha(raiz, prova) {
  const real = fs.realpathSync.native(raiz);
  const refs = prova.replace(/`/g, '').split(',').map((r) => r.trim());
  for (const ref of refs) {
    const m = /^([^:]{1,300}):(\d{1,7})(?:-(\d{1,7}))?$/.exec(ref);
    if (!m) return 'a prova pede só caminho/arquivo.ext:linha, separados por vírgula';
    const [, arquivo] = m;
    const completo = path.resolve(real, arquivo);
    const info = fs.statSync(completo, { throwIfNoEntry: false });
    if (path.isAbsolute(arquivo) || !info?.isFile() || info.size > LIMITE) return `a prova ${arquivo} não existe no projeto`;
    const relativo = barras(path.relative(real, fs.realpathSync.native(completo)));
    if (relativo.startsWith('../') || path.isAbsolute(relativo)) return `a prova ${arquivo} fica fora do projeto`;
    if (DO_KIT.test(relativo) || relativo.toLowerCase() === FICHA) return `a prova ${arquivo} é do próprio kit ou da ficha`;
    const texto = fs.readFileSync(completo, 'utf8').split('\n');
    const [ini, fim] = [Number(m[2]), Number(m[3] ?? m[2])];
    if (ini < 1 || fim < ini || fim > texto.length) return `a linha ${m[3] ? `${ini}-${fim}` : ini} de ${arquivo} não existe`;
    const trecho = texto.slice(ini - 1, fim).filter((l) => l.trim());
    if (!trecho.length || (!/\.(?:md|txt)$/i.test(arquivo) && trecho.every((l) => ehComentario(arquivo, l)))) return `a linha ${ini} de ${arquivo} está vazia ou é só comentário`;
  }
  return null;
}

export function conferirFicha(asvs, texto, nivel, raiz = RAIZ) {
  const erros = [];
  const total = Object.fromEntries(ESTADOS.map((e) => [e, 0]));
  const abertos = [];
  const vistos = new Map();
  for (const linha of texto.split(/\r?\n/)) {
    const m = /^\|\s*V?(\d{1,2}\.\d{1,2}\.\d{1,2})\s*\|/.exec(linha);
    if (!m) continue;
    const [, , situacao = '', prova = ''] = linha.split(/(?<!\\)\|/).map((c) => c.trim());
    if (vistos.has(m[1])) erros.push(`${m[1]}: aparece mais de uma vez`);
    vistos.set(m[1], { situacao, prova });
  }
  for (const r of filtrar(asvs, { nivel })) {
    const f = vistos.get(r.id);
    if (!f) erros.push(`${r.id}: não está na ficha`);
    else if (!ESTADOS.includes(f.situacao)) erros.push(`${r.id}: situação desconhecida`);
    else {
      total[f.situacao] += 1;
      if (f.situacao === 'Atende') {
        const falha = provaFalha(raiz, f.prova);
        if (falha) erros.push(`${r.id}: ${falha}`);
      } else if (f.situacao === 'Não se aplica') {
        if ((f.prova.match(/\p{L}/gu) ?? []).length < 10) erros.push(`${r.id}: "Não se aplica" pede o motivo`);
      } else abertos.push(`${r.id}: ${f.situacao.toLowerCase()}`);
    }
  }
  return { erros, abertos, total };
}

// Nunca segue link: a ficha não pode ser gravada fora do projeto.
function criar(raiz, asvs, nivel) {
  let atual = raiz;
  for (const parte of FICHA.split('/')) {
    atual = path.join(atual, parte);
    if (fs.lstatSync(atual, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${FICHA} passa por um link simbólico`);
  }
  fs.mkdirSync(path.dirname(atual), { recursive: true });
  try {
    fs.writeFileSync(atual, montarFicha(asvs, nivel), { flag: 'wx' });
  } catch (erro) {
    throw erro.code === 'EEXIST' ? new Error(`${FICHA} já existe. Nada foi mudado`) : erro;
  }
}

const USO = `Uso: node .securecode/guard/asvs.mjs [--nivel 1|2|3] [--capitulo V8 ou V8.2] [--buscar texto]
     node .securecode/guard/asvs.mjs --criar --nivel 1|2|3      cria ${FICHA}
     node .securecode/guard/asvs.mjs --conferir --nivel 1|2|3   confere ${FICHA}`;

function principal(args) {
  const o = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--criar' || args[i] === '--conferir') o.acao = o.acao ? 'erro' : args[i].slice(2);
    else if (['--nivel', '--capitulo', '--buscar'].includes(args[i]) && args[i + 1]) o[args[i].slice(2)] = args[i += 1];
    else o.acao = 'erro';
  }
  if (o.acao === 'erro' || (o.nivel && !/^[123]$/.test(o.nivel)) || (o.acao && (!o.nivel || o.capitulo || o.buscar))) {
    console.error(USO);
    return 2;
  }
  const asvs = lerAsvs();
  const nivel = Number(o.nivel ?? 3);
  if (o.acao === 'criar') {
    criar(RAIZ, asvs, nivel);
    console.log(`Criada ${FICHA}, com ${filtrar(asvs, { nivel }).length} requisitos do nível ${nivel}, todos como "Não verificado".`);
    return 0;
  }
  if (o.acao === 'conferir') {
    const completo = path.join(RAIZ, FICHA);
    if (!fs.existsSync(completo)) throw new Error(`${FICHA} não existe. Crie com --criar`);
    const r = conferirFicha(asvs, fs.readFileSync(completo, 'utf8'), nivel);
    for (const e of r.erros) console.log(`[FICHA] ${nomeLimpo(e)}`);
    for (const a of r.abertos) console.log(`[ABERTO] ${a}`);
    console.log(`ASVS ${asvs.versao}, nível ${nivel}: ${ESTADOS.map((e) => `${r.total[e]} ${e.toLowerCase()}`).join(', ')}. ${r.erros.length} erro(s) na ficha.`);
    console.log('Isto confere se a ficha está completa e se a prova existe. Quem julga se a prova basta é a revisão.');
    return r.erros.length || r.abertos.length ? 1 : 0;
  }
  const lista = filtrar(asvs, { nivel, capitulo: o.capitulo, buscar: o.buscar });
  let secao = '';
  for (const r of lista) {
    if (secaoDe(r.id) !== secao) {
      secao = secaoDe(r.id);
      console.log(`\n${secao} ${asvs.secoes[secao]}`);
    }
    console.log(`  ${r.id} [nível ${r.nivel}] ${r.texto}`);
  }
  console.log(`\n${lista.length} requisito(s) do ASVS ${asvs.versao}.`);
  return 0;
}

if (chamadoDireto(import.meta.url)) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (erro) {
    console.error(`SecureCode: ${erro.message}.`);
    process.exitCode = 2;
  }
}
