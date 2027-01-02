// Registro de exceções: uma regra, um arquivo e um trecho, com motivo, quem pediu, quem aprovou e até quando.
// Comentário no código é só o pedido. O que vale é a configuração, que no PR é a da branch de destino.
import { createHash } from 'node:crypto';

const CAMPOS = ['aprovador', 'ate', 'caminho', 'motivo', 'pedidoPor', 'regra', 'trecho'];
const MESES = 12;
const NOME = /^@?[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’_-]{1,58}$/u; // sem "@" no meio: e-mail não entra no repositório
// Freio contra descuido. Quem garante a aprovação é a revisão do PR que muda a configuração.
// Só recusa quando o nome inteiro é de IA: existe gente chamada Claude e Ai.
const ROBO = new Set('ia ias ai bot agente agent llm claude codex chatgpt gpt copilot gemini cursor anthropic openai opus sonnet haiku fable'.split(' '));
const LIGA = new Set('o a de da do code assistente assistant modelo model'.split(' '));
const ehRobo = (nome) => {
  const p = nome.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean);
  return p.includes('bot') || (p.some((x) => ROBO.has(x)) && p.every((x) => ROBO.has(x) || LIGA.has(x)));
};
const igualar = (n) => n.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const hojeUtc = (agora = Date.now()) => new Date(agora).toISOString().slice(0, 10);
// Segredo e arquivo sem leitura não têm exceção: o segredo vazado se troca, não se aceita.
export const aceitaExcecao = (id) => !/^(?:SEG|ARQ)-/.test(id);

// Devolve o erro, ou null. Exceção vencida é válida: quem reabre o achado é aplicar().
export function erroNasExcecoes(lista, hoje = hojeUtc()) {
  if (lista === undefined) return null;
  if (!Array.isArray(lista)) return 'precisa ser uma lista';
  const limite = new Date(`${hoje}T00:00:00Z`);
  limite.setUTCMonth(limite.getUTCMonth() + MESES);
  const vistos = new Set();
  for (const [i, e] of lista.entries()) {
    const erro = (t) => `item ${i + 1}: ${t}`;
    if (!e || typeof e !== 'object' || Object.keys(e).sort().join() !== CAMPOS.join()) return erro(`os campos são ${CAMPOS.join(', ')}, todos obrigatórios`);
    if (CAMPOS.some((c) => typeof e[c] !== 'string')) return erro('todo campo é texto');
    if (!/^[A-Z]{3}-\d{3}$/.test(e.regra)) return erro('"regra" é como INJ-003');
    if (!aceitaExcecao(e.regra)) return erro(`${e.regra} não aceita exceção. Segredo se tira do código e se troca`);
    if (!e.caminho.trim() || /[*\\\n]|\/$|^\.?\//.test(e.caminho)) return erro('"caminho" é um arquivo só, com "/" e a partir da raiz');
    if (!/^[0-9a-f]{16}$/.test(e.trecho)) return erro('"trecho" é o código de 16 letras e números que a varredura mostra');
    if ((e.motivo.match(/[\p{L}\p{N}]/gu) ?? []).length < 10 || e.motivo.length > 300) return erro('"motivo" tem de 10 a 300 letras');
    if (!NOME.test(e.pedidoPor) || !NOME.test(e.aprovador)) return erro('"pedidoPor" e "aprovador" são o nome ou o usuário do GitHub, sem e-mail');
    if (ehRobo(e.aprovador)) return erro('quem aprova é uma pessoa, não a IA');
    if (igualar(e.pedidoPor) === igualar(e.aprovador)) return erro('quem pede não aprova a própria exceção');
    const dia = new Date(`${e.ate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.ate) || Number.isNaN(dia.getTime()) || hojeUtc(dia) !== e.ate) return erro('"ate" é uma data como 2027-06-30');
    if (dia > limite) return erro(`"ate" passa de ${MESES} meses`);
    const chave = `${e.regra} ${e.caminho} ${e.trecho}`;
    if (vistos.has(chave)) return erro('repete uma exceção anterior');
    vistos.add(chave);
  }
  return null;
}

// O alcance é a linha só quando ela termina o comando sem dúvida. Comentário, aspa, crase, regex ou parêntese que sobra viram dúvida,
// e aí vale o arquivo inteiro: a exceção cai com qualquer mudança nele, mas nunca cobre código que ninguém aprovou.
const COM_PONTO_E_VIRGULA = new Set(['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'mts', 'cts', 'php', 'java', 'cs', 'rs', 'dart', 'c', 'cc', 'cpp', 'h', 'hpp']);
const POR_LINHA = new Set(['py', 'go']); // a quebra de linha encerra o comando, se não sobrar nada aberto
const FECHADO = /"[^"\\]*"|'[^'\\]*'|`[^`\\]*`/g;
const FIM_DE_LINHA = /[\p{L}\p{N}_)\]}:{]$/u;
function fechada(linha, ext) {
  let t = linha.replace(FECHADO, 'T').trim();
  if (/["'`\\/#]|<<|<!--|\?>/.test(t) || /^[.+*%&|?:,<>=()[\]-]/.test(t)) return false;
  if (!POR_LINHA.has(ext)) { if (!t.endsWith(';')) return false; } else if (!FIM_DE_LINHA.test(t)) return false;
  if (ext === 'go' && /(?:=|\{|\breturn\b).*\{$/.test(t)) return false; // valor que continua nas linhas de baixo
  let aberto = 0, chaves = 0;
  for (const c of t) {
    if (c === '{') chaves++; else if (c === '}' && --chaves < 0) return false;
    if ('(['.includes(c) || (c === '{' && ext === 'py')) aberto++;
    else if (')]'.includes(c) || (c === '}' && ext === 'py')) { if (!aberto) return false; aberto--; } // fecha o que veio de cima
  }
  return !aberto;
}
// Diz, para cada linha, se o comando dela começa nela. Nega também na dúvida.
function comecos(lista, ext) {
  const sinais = { py: ['"', "'''"], php: ['"', '`', "'"] }[ext] ?? ['"', '`'], par = sinais.map(() => 0);
  const comentario = ext === 'py' ? /^\s*#/ : ext === 'php' ? /^\s*(?:\/\/|#(?!\[))/ : /^\s*\/\//;
  let perdido = false, aberto = 0, anterior = true;
  return lista.map((l) => {
    const dentro = perdido || par.some(Boolean), livre = !dentro && !aberto && anterior;
    if (!dentro && (!l.trim() || comentario.test(l))) return livre;
    let mudou = false;
    sinais.forEach((c, i) => { if ((l.split(c).length - 1) % 2) { par[i] ^= 1; mudou = true; } });
    // Aspa sem par junto de comentário: não dá mais para saber o que é texto daqui para baixo.
    if (mudou && /\/\/|#|\/\*|\*\//.test(l)) perdido = true;
    if (dentro || mudou) { anterior = false; if (!POR_LINHA.has(ext) || !mudou) return livre; }
    const t = l.replace(FECHADO, 'T').replace(ext === 'py' ? /#[\s\S]*$/ : /\/\/[\s\S]*$/, '').trim();
    if (POR_LINHA.has(ext)) for (const c of t) if ('(['.includes(c) || (c === '{' && ext === 'py')) aberto++; else if (aberto && (')]'.includes(c) || (c === '}' && ext === 'py'))) aberto--;
    if (!mudou) anterior = !/["'`\\/]|\*\/|\?>/.test(t) && (POR_LINHA.has(ext) ? FIM_DE_LINHA.test(t) : /[;{}]$/.test(t));
    return livre;
  });
}

const resumir = (dados) => createHash('sha256').update(JSON.stringify(dados)).digest('hex');
// Impressão digital. Mudar de linha não altera. Mudar o texto, o arquivo ou a quantidade de linhas iguais altera, e a exceção deixa
// de valer: uma cópia colada depois não pega carona na aprovação.
// Sem valor se houver segredo no alcance, porque a impressão ajudaria a adivinhá-lo.
export function marcador(lista, ext, segredos = new Set()) {
  let total = null, posicao, comeca, inteiro;
  const preparar = () => {
    if (total) return;
    total = new Map();
    posicao = lista.map((l) => { const k = l.trim(), n = total.get(k) ?? 0; total.set(k, n + 1); return n; });
    comeca = COM_PONTO_E_VIRGULA.has(ext) || POR_LINHA.has(ext) ? comecos(lista, ext) : lista.map(() => false);
  };
  const lugar = (i) => { preparar(); const k = (lista[i] ?? '').trim(); return `${posicao[i]}/${total.get(k)} ${k}`; };
  const marcar = (id, arquivo, ini, fim, origem = '') => {
    preparar();
    while (ini < fim && !lista[ini].trim()) ini++; // a busca pode começar na linha em branco de cima
    const so = ini === fim && comeca[ini] && fechada(lista[ini], ext);
    if (so ? segredos.has(ini) : segredos.size) return {};
    if (!so) inteiro ??= resumir(lista.map((l) => (ext === 'py' ? l.trimEnd() : l.trim())).filter(Boolean));
    // Em Python o recuo muda o sentido: tirar a linha de dentro do `if` derruba a exceção.
    const recuo = ext === 'py' ? lista[ini].match(/^\s*/)[0] : '';
    return { trecho: resumir([id, arquivo, lugar(ini), origem, so ? recuo : inteiro]).slice(0, 16), alcance: so ? 'linha' : 'arquivo' };
  };
  return { marcar, lugar };
}

// No commit e no PR só as linhas novas são lidas. Se a mudança derrubou uma exceção, o achado volta mesmo fora delas.
// `antes` são os achados da versão anterior. Achado antigo que nunca teve exceção não é culpa desta mudança, e fica de fora.
export function derrubados(achados, antes, config, arquivo, hoje = hojeUtc()) {
  const registro = (config.excecoes ?? []).filter((e) => e.caminho === arquivo);
  const sem = (lista, regra, validas) => lista.filter((a) => a.id === regra && !registro.some((e) => e.regra === regra && e.trecho === a.trecho && (!validas || e.ate >= hoje)));
  return [...new Set(registro.map((e) => e.regra))].flatMap((regra) => {
    const abertos = sem(achados, regra, true), velhos = sem(antes, regra, false).map((a) => a.vizinhas);
    const venceu = achados.some((a) => a.id === regra && registro.some((e) => e.ate < hoje && e.regra === regra && e.trecho === a.trecho));
    const caiu = registro.some((e) => e.regra === regra && antes.some((a) => a.trecho === e.trecho) && !achados.some((a) => a.trecho === e.trecho));
    if (!venceu && !caiu) return [];
    // Tira quem já estava aberto antes, um por um. Contar não basta: corrigir um esconderia a queda de outro.
    // Texto igual ao de um que tinha exceção não sai da lista: não dá para saber qual dos dois ficou.
    const cobertos = new Set(antes.filter((a) => a.id === regra && registro.some((e) => e.regra === regra && e.trecho === a.trecho)).map((a) => a.vizinhas));
    return venceu ? abertos : abertos.filter((a) => { if (cobertos.has(a.vizinhas)) return true; const k = velhos.indexOf(a.vizinhas); if (k >= 0) velhos.splice(k, 1); return k < 0; });
  });
}

// Separa o que está em exceção válida do que continua valendo. `minhas` diz quais regras o programa confere.
export function aplicar(achados, config, { hoje = hojeUtc(), minhas = () => true } = {}) {
  const registro = (config.excecoes ?? []).filter((e) => minhas(e.regra));
  const usadas = new Set(), abertos = [], excecoes = [];
  for (const a of achados) {
    const doArquivo = aceitaExcecao(a.id) ? registro.filter((e) => e.regra === a.id && e.caminho === a.arquivo) : [];
    const e = a.trecho && doArquivo.find((x) => x.trecho === a.trecho);
    if (e) usadas.add(e);
    if (e && e.ate >= hoje) {
      excecoes.push({ id: a.id, nivel: a.nivel, arquivo: a.arquivo, linha: a.linha, trecho: a.trecho, alcance: a.alcance, motivo: e.motivo, pedidoPor: e.pedidoPor, aprovador: e.aprovador, ate: e.ate });
      continue;
    }
    const estado = !a.trecho && (a.pedido || doArquivo.length) ? 'não se aplica. Há segredo no trecho, ou achados demais no arquivo' : e ? `a exceção venceu em ${e.ate}` : doArquivo.length ? 'há exceção para este arquivo, mas não para este trecho' : a.pedido ? 'há pedido na linha, sem aprovação registrada' : null;
    abertos.push(estado ? { ...a, excecao: estado } : a);
  }
  return { achados: abertos, excecoes, semUso: registro.filter((e) => !usadas.has(e)).map((e) => ({ id: e.regra, arquivo: e.caminho, trecho: e.trecho, ate: e.ate })) };
}
