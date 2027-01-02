// Resultado comum de varrer, fluxo e versoes. O que ficou sem conferir nunca vira aprovação.
// Saída 0: conferido e sem bloqueio, ou nada a conferir. 1: há bloqueio. 2: ficou incompleto. Com os dois, a saída é 1 e o resultado diz os dois.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { listar } from './arvore.mjs';
import { ignorado, maisRigido, nomeLimpo, paraComparar } from './motor.mjs';

// Entrada de "naoConferido" que cobre o caminho: arquivo exato, pasta terminada em "/" ou "*.ext".
export function aceite(caminho, config) {
  const alvo = paraComparar(caminho);
  return (config.naoConferido ?? []).find(({ caminho: c }) => (c.startsWith('*.') ? alvo === c || alvo.toLowerCase().endsWith(c.slice(1).toLowerCase()) : c.endsWith('/') ? `${alvo}/`.startsWith(c) : alvo === c)) ?? null;
}

// falta: devia ter sido conferido e não foi. Sem ela, o item está fora do que o programa se propõe a ler (imagem, binário, link para dentro).
// Lacuna dentro de pasta ignorada já foi decidida na configuração. Submódulo e link aparecem sem a barra no fim.
export const marcarAceites = (todos, config) => aceitar(todos.filter((p) => !ignorado(p.arquivo, config) && !ignorado(`${p.arquivo}/`, config)), config);
export function aceitar(pulados, config) {
  for (const p of pulados) {
    const a = p.falta && aceite(p.arquivo, config);
    if (a) Object.assign(p, { falta: false, aceito: nomeLimpo(a.motivo) });
  }
  return pulados;
}

// Link só dispensa leitura se o destino é lido por conta própria, e com o mesmo rigor que o nome do link pediria.
export function linkPulado(arquivo, ar, pula = () => false) {
  const d = ar.destino(arquivo);
  if (d === null) return { arquivo, motivo: 'é um link para fora do que o git guarda, ou que não dá para seguir', falta: true };
  const brando = (nome, alvo) => maisRigido(nome, alvo) || (pula(alvo) && !pula(nome));
  // Pasta: compara cada arquivo dela, e mais um de código, que pode chegar depois.
  const dentro = ar.itens.has(d) ? null : ar.conteudo(d);
  if (ar.itens.has(d) ? brando(arquivo, d) : !dentro || ['x.js', ...dentro].some((n) => brando(`${arquivo}/${n}`, path.posix.join(d, n)))) return { arquivo, motivo: 'é um link, e o destino é lido com menos regras do que este nome pede. Use a mesma extensão e o mesmo tipo de pasta', falta: true };
  return { arquivo, motivo: 'é um link para outro item do projeto, que é lido à parte' };
}

// Motivo de não ler um item do disco, ou null se é arquivo comum.
export function naoLido(arquivo, ar, foraDoCheckout, pula) {
  const t = ar.tipo(arquivo)?.tipo ?? 'ausente';
  if (t === 'link') return linkPulado(arquivo, ar, pula);
  if (ar.repetidos.has(arquivo)) return { arquivo, motivo: 'outro arquivo do git tem o mesmo nome neste disco, mudando só a forma das letras', falta: true };
  if (t === 'arquivo') return null;
  if (t === 'ausente' && !foraDoCheckout().has(arquivo)) return { arquivo, motivo: 'não está no disco, mas continua no git. Se apagou de propósito, use git rm', ausente: true };
  return { arquivo, falta: true, motivo: { repo: 'é outro repositório git', estranho: 'o nome não está em UTF-8. Renomeie', ausente: 'está no git, mas fora do checkout parcial' }[t] ?? 'não é arquivo comum' };
}
// "S" é o que o sparse checkout deixa de fora do disco.
export const parcial = (raiz) => { let s = null; return () => (s ??= new Set(listar(raiz, ['ls-files', '-v', '-z'], ' ').filter(([m]) => /^s$/i.test(m)).map(([, a]) => a))); };

function digest(raiz, nomes) {
  const h = createHash('sha256');
  for (const n of nomes) {
    const p = path.join(raiz, '.securecode', n);
    const arquivos = !fs.existsSync(p) ? [] : fs.statSync(p).isDirectory() ? fs.readdirSync(p).sort().map((a) => `${n}/${a}`) : [n];
    for (const a of arquivos) h.update(`${a}\0`).update(fs.readFileSync(path.join(raiz, '.securecode', a), 'utf8').replace(/\r\n/g, '\n')).update('\0');
  }
  return h.digest('hex');
}

function commitDe(raiz) {
  const git = (...args) => execFileSync('git', args, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).trim();
  try {
    return { commit: git('rev-parse', '--verify', 'HEAD'), comMudancas: git('status', '--porcelain', '--ignore-submodules=none', '--untracked-files=normal') !== '' };
  } catch {
    return { commit: null, comMudancas: null };
  }
}

// `conferidos`: quantos itens foram lidos. `faltas`: quantos deviam ter sido e não foram.
export function fechar({ raiz, programa, modo, conferidos, bloqueios, faltas, aceitos = 0, excecoes = 0 }) {
  const incompleto = faltas > 0;
  const estado = bloqueios && incompleto ? 'reprovado-e-incompleto' : bloqueios ? 'reprovado' : incompleto ? 'incompleto' : conferidos ? 'aprovado' : aceitos ? 'lacunas-aceitas' : 'nao-se-aplica';
  return {
    esquema: 1, programa, modo, estado, codigo: bloqueios ? 1 : incompleto ? 2 : 0, conferidos, bloqueios, faltas, aceitos, excecoes, ...commitDe(raiz),
    kit: digest(raiz, ['guard', 'opengrep']), politica: digest(raiz, ['config.json']),
  };
}

const FRASE = {
  aprovado: 'sem bloqueio no que este programa confere. Não prova ausência de falha',
  reprovado: 'reprovado',
  incompleto: 'INCOMPLETO. Ficou algo sem conferir, e isso não conta como aprovação',
  'reprovado-e-incompleto': 'reprovado, e INCOMPLETO. Ficou algo sem conferir',
  'lacunas-aceitas': 'nada foi conferido aqui. As lacunas foram aceitas na configuração',
  'nao-se-aplica': 'nada a conferir',
};
const COMO = 'Corrija a causa. Se não dá para conferir aqui e a pessoa aceita a lacuna, ela registra em .securecode/config.json: "naoConferido": [{ "caminho": "arquivo, pasta/ ou *.ext", "motivo": "como isso é conferido" }].';

export function mostrarPulados(pulados) {
  for (const p of pulados) console.log(`[${p.falta ? 'NÃO CONFERIDO' : p.aceito ? 'LACUNA ACEITA' : 'FORA DO ALCANCE'}] ${nomeLimpo(p.arquivo)}: ${p.motivo}${p.aceito ? `. Motivo registrado: ${p.aceito}` : ''}`);
}
export function mostrarExcecoes({ excecoes, semUso }) {
  for (const e of excecoes) console.log(`[EXCEÇÃO] ${e.id} ${nomeLimpo(e.arquivo)}:${e.linha}${e.alcance === 'arquivo' ? ', presa ao arquivo inteiro' : ''}, até ${e.ate}, aprovada por ${nomeLimpo(e.aprovador)}. Motivo: ${nomeLimpo(e.motivo)}`);
  for (const e of semUso) console.log(`[EXCEÇÃO SEM USO] ${e.id} ${nomeLimpo(e.arquivo)}, trecho ${e.trecho}. ${e.ignorado ? 'O arquivo está em "ignorar", e não foi lido' : 'O código mudou ou foi corrigido: tire do registro'}`);
}
export function mostrarResultado(r) {
  console.log(`Resultado: ${FRASE[r.estado]}${r.excecoes ? `. Há ${r.excecoes} exceção(ões) em vigor` : ''}.`);
  if (r.faltas && !r.modo.startsWith('consulta')) console.log(COMO); // pacote pedido não é arquivo, e não tem lacuna a aceitar
}
