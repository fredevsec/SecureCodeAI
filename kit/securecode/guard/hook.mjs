#!/usr/bin/env node
// Trava chamada pelo Claude Code e pelo Codex antes de gravar arquivo ou rodar comando.
// Uso: hook.mjs <claude|codex>. Recebe o evento em JSON na entrada padrão.
// Saída 2 bloqueia. Qualquer erro interno também bloqueia (falha fechada).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { RAIZ, analisar, barras, ehArquivoSecreto, formatar, ignorado, lerConfig, temIgnorar } from './motor.mjs';
import { avaliarComando, ehProtegido } from './comandos.mjs';
import { varrer } from './varrer.mjs';

const agente = process.argv.includes('codex') ? 'codex' : 'claude';

class Bloqueio extends Error {}

function perguntar(motivo) {
  // O Codex pede confirmação pelas regras em .codex/rules, não por este hook.
  if (agente === 'codex') return null;
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `SecureCode: ${motivo}. Precisa da sua confirmação.` } };
}

// Mudança nas travas: no Claude a pessoa confirma, no Codex a pessoa faz à mão.
function protegido(motivo) {
  if (agente === 'codex') throw new Bloqueio(`${motivo}. Só uma pessoa pode fazer isso, fora do agente.`);
  return perguntar(motivo);
}

// No Windows, "a.js::$DATA", "a.js." e "a.js " abrem o mesmo arquivo com outro nome.
function nomeDisfarcado(caminho) {
  if (process.platform !== 'win32') return false;
  const partes = barras(caminho).replace(/^(?:\/\/\?\/)?[A-Za-z]:/, '').split('/');
  return partes.some((p) => p.includes(':') || (/[. ]$/.test(p) && p !== '.' && p !== '..'));
}

function relativo(caminho, cwd) {
  if (nomeDisfarcado(caminho)) throw new Bloqueio('nome de arquivo com ":" ou terminado em ponto ou espaço');
  let real = path.resolve(cwd, caminho);
  // Resolve links na parte do caminho que já existe.
  let base = real;
  const resto = [];
  while (!fs.existsSync(base) && path.dirname(base) !== base) {
    resto.unshift(path.basename(base));
    base = path.dirname(base);
  }
  real = path.join(fs.realpathSync.native(base), ...resto);
  return barras(path.relative(fs.realpathSync.native(RAIZ), real));
}

// Formato do apply_patch: devolve o texto acrescentado por arquivo.
function lerPatch(texto) {
  const arquivos = [];
  let atual = null;
  for (const linha of texto.split(/\r?\n/)) {
    const m = /^\s*\*\*\* (Add File|Update File|Delete File|Move to): (.+?)\s*$/.exec(linha);
    if (m) {
      if (m[1] === 'Move to') arquivos.push((atual = { caminho: m[2], linhas: atual ? atual.linhas : [] }));
      else arquivos.push((atual = { caminho: m[2], linhas: [] }));
    } else if (atual && linha.startsWith('+')) atual.linhas.push(linha.slice(1));
    else if (atual && linha.startsWith('@@')) atual.linhas.push('');
  }
  return arquivos.map((a) => ({ caminho: a.caminho, texto: a.linhas.join('\n') }));
}

function textos(valor, saida = []) {
  if (typeof valor === 'string') saida.push(valor);
  else if (valor && typeof valor === 'object') for (const v of Object.values(valor)) textos(v, saida);
  return saida;
}

// Só vale como patch o comando que é a própria chamada, com o texto protegido por aspas no heredoc.
// O que sobra é avaliado como comando. Só \n encerra linha: com \r o terminal não veria o fim do heredoc.
const CHAMADA_PATCH = /^\s*(?:cd\s+(["']?)([\w./\\ -]+?)\1\s*&&\s*)?apply_patch\s*<<\s*(["'])(\w+)\3[ \t]*\n([\s\S]*?)\n\4(?:\n([\s\S]*))?$/;

function separarPatch(comando, cwd) {
  const m = CHAMADA_PATCH.exec(comando);
  if (m) return { arquivos: lerPatch(m[5]), pasta: m[2] ? path.resolve(cwd, m[2]) : cwd, resto: m[6] ?? '' };
  return { arquivos: comando.includes('*** Begin Patch') ? lerPatch(comando) : [], pasta: cwd, resto: comando };
}

function gravacoes(evento) {
  const e = evento.tool_input ?? {};
  if (evento.tool_name === 'apply_patch') {
    const arquivos = textos(e).filter((t) => t.includes('*** Begin Patch')).flatMap(lerPatch);
    if (!arquivos.length) throw new Bloqueio('não foi possível ler o patch para analisar');
    return arquivos;
  }
  const caminho = e.file_path ?? e.notebook_path;
  if (typeof caminho !== 'string' || !caminho) throw new Bloqueio('gravação sem caminho de arquivo');
  if (evento.tool_name === 'NotebookEdit') return [{ caminho, texto: String(e.new_source ?? ''), como: 'celula.py' }];
  const inteiro = evento.tool_name === 'Write' ? typeof e.content === 'string' : typeof e.new_string === 'string' || (Array.isArray(e.edits) && e.edits.length && e.edits.every((x) => typeof x?.new_string === 'string'));
  if (!inteiro) throw new Bloqueio('gravação em formato desconhecido');
  const juntar = (campo) => [e[campo], ...(Array.isArray(e.edits) ? e.edits.map((x) => x?.[campo]) : [])].filter((t) => typeof t === 'string').join('\n');
  if (evento.tool_name === 'Write') return [{ caminho, texto: e.content }];
  return [{ caminho, texto: juntar('new_string'), antes: juntar('old_string') }];
}

// Tira os achados que já estavam no trecho trocado, para código antigo não travar uma edição ao lado.
function soNovos(caminho, texto, antes) {
  const achados = analisar(caminho, texto);
  if (!antes || !achados.length) return achados;
  const chave = (t) => {
    const linhas = t.split('\n');
    return (a) => `${a.id} ${linhas.slice(a.linha - 1, a.ate).map((l) => l.trim()).join(' ')}`;
  };
  const velhos = analisar(caminho, antes).map(chave(antes));
  const nova = chave(texto);
  return achados.filter((a) => {
    const i = velhos.indexOf(nova(a));
    if (i >= 0) velhos.splice(i, 1);
    return i < 0;
  });
}

function antesDeGravar(arquivos, cwd) {
  const config = lerConfig();
  const achados = [];
  let pedido = null;
  for (const a of arquivos) {
    const rel = relativo(a.caminho, cwd);
    if (ehArquivoSecreto(rel)) throw new Bloqueio(`${rel} guarda segredo. A pessoa preenche esse arquivo. O agente mantém só o .env.example, sem valor real`);
    if (ehProtegido(rel)) pedido = protegido(`alterar ${rel}, que faz parte das travas de segurança`);
    if (ignorado(rel, config)) continue;
    if (temIgnorar(a.texto)) pedido = protegido(`dispensar uma regra de segurança em ${rel}`);
    achados.push(...soNovos(a.como ?? rel, a.texto, a.antes).map((x) => ({ ...x, arquivo: rel })));
  }
  const bloqueios = achados.filter((x) => x.nivel === 'bloqueia');
  if (bloqueios.length) throw new Bloqueio(`código inseguro, não gravado. A linha é a do trecho enviado.\n${formatar(bloqueios)}\nCorrija a causa e grave de novo. Não contorne pelo terminal`);
  return pedido;
}

function antesDoComando(evento, cwd) {
  const comando = textos(evento.tool_input?.command).join(' ');
  if (!comando) throw new Bloqueio('comando vazio ou em formato desconhecido');
  const { arquivos, pasta, resto } = separarPatch(comando, cwd);
  if (!arquivos.length && /\bapply_patch\b[\s\S]*\*\*\* Begin Patch/.test(comando)) throw new Bloqueio('não foi possível ler o patch para analisar');
  const { decisao, motivo } = avaliarComando(resto);
  if (decisao === 'negar') throw new Bloqueio(`comando recusado: ${motivo}. Se for mesmo necessário, a pessoa roda por conta própria`);
  const segredos = analisar('comando.sh', resto).filter((a) => /^SEG-00[124]$/.test(a.id));
  if (segredos.length) throw new Bloqueio('há uma credencial escrita no comando. Leia de variável de ambiente ou cofre');
  const pedido = arquivos.length ? antesDeGravar(arquivos, pasta) : null;
  if (pedido) return pedido;
  if (decisao === 'protegido') return protegido(motivo);
  return decisao === 'perguntar' ? perguntar(motivo) : null;
}

// Branch nova costuma não ter upstream: compara com a principal.
function baseDaBranch() {
  const git = (...args) => {
    try {
      return execFileSync('git', args, { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return '';
    }
  };
  const atual = git('symbolic-ref', '--short', '-q', 'HEAD');
  const opcoes = ['@{upstream}', 'origin/HEAD', 'origin/main', 'origin/master', 'main', 'master'];
  return opcoes.find((o) => o !== atual && git('rev-parse', '--verify', '-q', o)) ?? null;
}

function aoTerminar(evento) {
  if (evento.stop_hook_active) return null; // já avisou uma vez neste turno
  if (!fs.existsSync(path.join(RAIZ, '.git'))) return { systemMessage: 'SecureCode: sem repositório git, a varredura final não rodou.' };
  const { achados, pulados } = varrer({ modo: 'alterados' });
  // Commit feito neste turno sai do "alterados": confere também o que ainda não foi enviado.
  const base = baseDaBranch();
  if (base) achados.push(...varrer({ modo: 'base', base }).achados);
  const bloqueios = achados.filter((a) => a.nivel === 'bloqueia');
  if (bloqueios.length) throw new Bloqueio(`a entrega ainda tem problema de segurança nas linhas novas:\n${formatar(bloqueios)}\nCorrija antes de terminar, ou diga à pessoa por que não dá`);
  if (pulados.length) return { systemMessage: `SecureCode: não analisado: ${pulados.slice(0, 5).map((p) => `${p.arquivo} (${p.motivo})`).join(', ')}${pulados.length > 5 ? ` e mais ${pulados.length - 5}` : ''}.` };
  return null;
}

function antesDeLer(evento, cwd) {
  const caminho = evento.tool_input?.file_path;
  if (typeof caminho !== 'string' || !caminho) throw new Bloqueio('leitura sem caminho de arquivo');
  if (ehArquivoSecreto(caminho) || ehArquivoSecreto(relativo(caminho, cwd))) throw new Bloqueio('esse arquivo guarda segredo. Use o .env.example para saber os nomes das variáveis');
  return null;
}

function tratar(evento) {
  if (!evento || typeof evento !== 'object' || !['PreToolUse', 'Stop'].includes(evento.hook_event_name)) throw new Bloqueio('evento em formato desconhecido');
  const cwd = typeof evento.cwd === 'string' && evento.cwd ? evento.cwd : RAIZ;
  if (evento.hook_event_name === 'Stop') return aoTerminar(evento);
  if (['Bash', 'PowerShell', 'Monitor'].includes(evento.tool_name)) return antesDoComando(evento, cwd);
  if (evento.tool_name === 'Read') return antesDeLer(evento, cwd);
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'apply_patch'].includes(evento.tool_name)) return antesDeGravar(gravacoes(evento), cwd);
  return null;
}

try {
  const evento = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  const resposta = tratar(evento);
  if (resposta) process.stdout.write(JSON.stringify(resposta));
} catch (erro) {
  const texto = erro instanceof Bloqueio ? erro.message : `erro interno da trava, ação recusada por segurança (${erro.message})`;
  process.stderr.write(`SecureCode: ${texto}\n`);
  process.exitCode = 2;
}
