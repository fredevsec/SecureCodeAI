#!/usr/bin/env node
// Trava chamada pelo Claude Code e pelo Codex antes de gravar arquivo ou rodar comando.
// Uso: hook.mjs <claude|codex>. Recebe o evento em JSON na entrada padrão.
// Saída 2 bloqueia. Qualquer erro interno também bloqueia (falha fechada).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { RAIZ, analisar, barras, ehArquivoSecreto, formatar, ignorado, lerConfig, nomeLimpo, temIgnorar } from './motor.mjs';
import { avaliarComando, ehProtegido } from './comandos.mjs';
import { aplicar } from './excecoes.mjs';
import { varrer } from './varrer.mjs';

const LIMITE = 5 * 1024 * 1024;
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

// O nome que o Windows abriria de verdade: sem o que vem depois de ":" e sem ponto ou espaço no fim.
function nomeReal(caminho) {
  if (!nomeDisfarcado(caminho)) return caminho;
  const [, disco, resto] = /^((?:\/\/\?\/)?[A-Za-z]:(?=\/)|)(.*)$/s.exec(barras(caminho));
  return disco + resto.split('/').map((p) => (/^\.{1,2}$/.test(p) ? p : p.replace(/:.*$/s, '').replace(/[. ]+$/, ''))).join('/');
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
    const m = /^(\s*)\*\*\* (Add File|Update File|Delete File|Move to): (.+?)\s*$/.exec(linha);
    if (m) {
      const antes = atual;
      arquivos.push((atual = { caminho: m[3], linhas: m[2] === 'Move to' && antes ? antes.linhas : [] }));
      // Com espaço antes, pode ser só uma linha de contexto: o que vier vale também para o arquivo anterior.
      if (m[2] === 'Move to' && antes) atual.dois = antes.dois;
      else atual.dois = m[1] && antes ? [atual.linhas, ...antes.dois] : [atual.linhas];
    } else if (atual && (linha.startsWith('+') || linha.startsWith('@@'))) {
      for (const linhas of atual.dois) linhas.push(linha.startsWith('+') ? linha.slice(1) : '');
    }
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

// Ferramenta MCP não tem formato fixo: procura caminho e texto pelos nomes usuais.
const CAMINHOS_MCP = /^(?:path|paths|file|files|file_?path|file_?name|relative_?path|source|destination|target_?file|new_?path|old_?path|uri)$/i;
const TEXTOS_MCP = /^(?:content|contents|text|new_?text|new_?str|new_?string|new_?source|code|data|patch|diff|insert_?text|file_?text)$/i;
// Só leitura pelo nome. O resto que tiver caminho é tratado como gravação.
const LE_MCP = /^(?:.*[_-])?(?:read|get|list|search|find|fetch|query|view|show|describe|count|stat|info)(?=$|[_-]|[A-Z])/;
const GRAVA_MCP = /write|edit|create|save|update|append|replace|insert|move|rename|delete|remove|copy|patch|push|apply|modify|add|store|upload/i;

const textosDe = (v) => [v].flat().filter((t) => typeof t === 'string');
const caminhoMcp = (c) => nomeReal(c.replace(/^file:\/\/(?:\/(?=[A-Za-z]:))?/i, ''));
const ehCaminho = (c) => c && c.length < 1000 && !/^[a-z][a-z0-9+.-]+:\/\//i.test(c.replace(/^file:/i, '')) && !/[\n\0]/.test(c);

// Cada caminho leva todo o texto do seu objeto, inclusive o de dentro. Devolve o texto que ficou sem dono.
function paresMcp(valor, saida) {
  if (!valor || typeof valor !== 'object') return { solto: [], todo: [] };
  const caminhos = [];
  const solto = [];
  const todo = [];
  for (const [chave, v] of Object.entries(valor)) {
    if (CAMINHOS_MCP.test(chave)) caminhos.push(...textosDe(v));
    if (TEXTOS_MCP.test(chave)) for (const t of textosDe(v)) { solto.push(t); todo.push(t); }
    if (v && typeof v === 'object') {
      const dentro = paresMcp(v, saida);
      solto.push(...dentro.solto);
      todo.push(...dentro.todo);
    }
  }
  const validos = caminhos.filter(ehCaminho).map(caminhoMcp).filter(Boolean);
  for (const caminho of validos) saida.push({ caminho, texto: todo.join('\n') });
  return { solto: validos.length ? [] : solto, todo };
}

function arquivosMcp(e) {
  const saida = [];
  const { solto } = paresMcp(e, saida);
  if (saida.some((a) => /^\/\//.test(barras(a.caminho)))) throw new Bloqueio('caminho de rede não é conferido');
  return saida.map((a) => ({ ...a, texto: [a.texto, ...solto].filter(Boolean).join('\n') }));
}

function antesDoMcp(evento, cwd) {
  const e = evento.tool_input ?? {};
  const nome = evento.tool_name.split('__').slice(2).join('__');
  const arquivos = arquivosMcp(e);
  if (arquivos.some((a) => ehArquivoSecreto(a.caminho) || ehArquivoSecreto(relativo(a.caminho, cwd)))) throw new Bloqueio('esse arquivo guarda segredo');
  const comando = textos([e.command, e.cmd, e.commands, e.args]).join(' ');
  const pedido = comando.trim() ? antesDoComando({ tool_input: { command: comando } }, cwd) : null;
  if (LE_MCP.test(nome) && !GRAVA_MCP.test(nome)) return pedido;
  return antesDeGravar(arquivos, cwd) ?? pedido;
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
  if (evento.tool_name === 'NotebookEdit' && e.edit_mode !== 'delete' && typeof e.new_source !== 'string') throw new Bloqueio('gravação em formato desconhecido');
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
    if (a.texto.length > LIMITE) throw new Bloqueio(`${barras(a.caminho)} tem mais de 5 MB e não dá para conferir`);
    const rel = relativo(a.caminho, cwd);
    if (ehArquivoSecreto(rel)) throw new Bloqueio(`${rel} guarda segredo. A pessoa preenche esse arquivo. O agente mantém só o .env.example, sem valor real`);
    if (ehProtegido(rel)) pedido = protegido(`alterar ${rel}, que faz parte das travas de segurança`);
    if (ignorado(rel, config)) continue;
    if (temIgnorar(a.texto)) pedido = protegido(`dispensar uma regra de segurança em ${rel}`);
    achados.push(...soNovos(a.como ?? rel, a.texto, a.antes).map((x) => ({ ...x, arquivo: rel })));
  }
  const bloqueios = aplicar(achados, config).achados.filter((x) => x.nivel === 'bloqueia');
  if (bloqueios.length) throw new Bloqueio(`código inseguro, não gravado. A linha é a do trecho enviado.\n${formatar(bloqueios)}\nCorrija a causa e grave de novo. Não contorne pelo terminal`);
  return pedido;
}

function antesDoComando(evento, cwd) {
  const comando = textos(evento.tool_input?.command).join(' ');
  if (!comando) throw new Bloqueio('comando vazio ou em formato desconhecido');
  const { arquivos, pasta, resto } = separarPatch(comando, cwd);
  if (!arquivos.length && /\bapply_patch\b[\s\S]*\*\*\* Begin Patch/.test(comando)) throw new Bloqueio('não foi possível ler o patch para analisar');
  const onde = relativo('.', pasta);
  const { decisao, motivo } = avaliarComando(resto, onde.startsWith('..') || path.isAbsolute(onde) ? '' : onde);
  if (decisao === 'negar') throw new Bloqueio(`comando recusado: ${motivo}. Se for mesmo necessário, a pessoa roda por conta própria`);
  const segredos = analisar('comando.sh', resto, null, false).filter((a) => /^SEG-00[124]$/.test(a.id));
  if (segredos.length) throw new Bloqueio('há uma credencial escrita no comando. Leia de variável de ambiente ou cofre');
  const pedido = arquivos.length ? antesDeGravar(arquivos, pasta) : null;
  if (pedido) return pedido;
  if (decisao === 'protegido') return protegido(motivo);
  if (temIgnorar(resto)) return protegido('dispensar uma regra de segurança pelo terminal');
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
  const { achados, pulados, excecoes } = varrer({ modo: 'alterados' });
  // Commit feito neste turno sai do "alterados": confere também o que ainda não foi enviado.
  const base = baseDaBranch();
  if (base) {
    const enviados = varrer({ modo: 'base', base });
    achados.push(...enviados.achados);
    excecoes.push(...enviados.excecoes);
    pulados.push(...enviados.pulados);
  }
  // Com pedido na linha, quem decide é a pessoa: o commit e o CI seguem bloqueando até ela registrar.
  const pedidos = achados.filter((a) => a.nivel === 'bloqueia' && a.pedido);
  const bloqueios = achados.filter((a) => a.nivel === 'bloqueia' && !a.pedido);
  if (bloqueios.length) throw new Bloqueio(`a entrega ainda tem problema de segurança nas linhas novas:\n${formatar([...bloqueios, ...pedidos])}\nCorrija antes de terminar, ou diga à pessoa por que não dá`);
  const resumo = (textos) => {
    const unicos = [...new Set(textos)];
    return `${unicos.slice(0, 5).join(', ')}${unicos.length > 5 ? ` e mais ${unicos.length - 5}` : ''}`;
  };
  const avisos = [];
  if (pedidos.length) avisos.push(`há pedido de exceção sem aprovação, e o commit e o CI vão bloquear. Corrija, ou aprove em "excecoes" de .securecode/config.json: ${resumo(pedidos.map((d) => `${d.id} em ${nomeLimpo(d.arquivo)}:${d.linha}, trecho ${d.trecho}`))}`);
  if (excecoes.length) avisos.push(`exceção em vigor nas linhas novas: ${resumo(excecoes.map((d) => `${d.id} em ${nomeLimpo(d.arquivo)}:${d.linha}, até ${d.ate}`))}`);
  const faltas = pulados.filter((p) => p.falta);
  if (faltas.length) avisos.push(`não conferido, e isso não conta como aprovado: ${resumo(faltas.map((p) => `${nomeLimpo(p.arquivo)} (${p.motivo})`))}`);
  return avisos.length ? { systemMessage: `SecureCode: ${avisos.join('. ')}.` } : null;
}

// Partes de um filtro como "*.{js,env},!x": sem as que excluem e com as chaves abertas.
function filtros(glob) {
  const abrir = (g, voltas = 0) => {
    const m = /^([^{]*)\{([^{}]*)\}(.*)$/s.exec(g);
    return m && voltas < 4 ? m[2].split(',').slice(0, 50).flatMap((p) => abrir(m[1] + p + m[3], voltas + 1)) : [g];
  };
  const soltos = glob.slice(0, 2000).split(/\s+|,(?![^{]*\})/);
  return soltos.filter((g) => g && !g.startsWith('!')).flatMap((g) => abrir(g)).flatMap((g) => [g, g.replace(/(?:\.?\*|\?)+$/, '')]);
}

function antesDeLer(evento, cwd) {
  const e = evento.tool_input ?? {};
  const secreto = new Bloqueio('esse arquivo guarda segredo. Use o .env.example para saber os nomes das variáveis');
  if (evento.tool_name === 'Grep') {
    if ([e.path, e.glob].some((c) => c !== undefined && typeof c !== 'string')) throw new Bloqueio('busca em formato desconhecido');
    if (e.path && (ehArquivoSecreto(nomeReal(e.path)) || ehArquivoSecreto(relativo(nomeReal(e.path), cwd)))) throw secreto;
    if (e.glob && filtros(e.glob).some(ehArquivoSecreto)) throw secreto;
    return null;
  }
  if (typeof e.file_path !== 'string' || !e.file_path) throw new Bloqueio('leitura sem caminho de arquivo');
  if (ehArquivoSecreto(e.file_path) || ehArquivoSecreto(relativo(e.file_path, cwd))) throw secreto;
  return null;
}

function tratar(evento) {
  if (!evento || typeof evento !== 'object' || !['PreToolUse', 'Stop'].includes(evento.hook_event_name)) throw new Bloqueio('evento em formato desconhecido');
  const cwd = typeof evento.cwd === 'string' && evento.cwd ? evento.cwd : RAIZ;
  if (evento.hook_event_name === 'Stop') return aoTerminar(evento);
  if (typeof evento.tool_name !== 'string' || !evento.tool_name) throw new Bloqueio('evento sem nome de ferramenta');
  if (['Bash', 'PowerShell', 'Monitor'].includes(evento.tool_name)) return antesDoComando(evento, cwd);
  if (evento.tool_name.startsWith('mcp__')) return antesDoMcp(evento, cwd);
  if (['Read', 'Grep'].includes(evento.tool_name)) return antesDeLer(evento, cwd);
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'apply_patch'].includes(evento.tool_name)) return antesDeGravar(gravacoes(evento), cwd);
  return null;
}

try {
  const evento = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  const resposta = tratar(evento);
  if (resposta) process.stdout.write(JSON.stringify(resposta));
} catch (erro) {
  // A mensagem do JSON.parse repete a entrada, que pode ter segredo.
  const texto = erro instanceof Bloqueio ? erro.message : `erro interno da trava, ação recusada por segurança (${erro instanceof SyntaxError ? 'JSON inválido na entrada ou na configuração' : erro.message})`;
  process.stderr.write(`SecureCode: ${texto}\n`);
  process.exitCode = 2;
}
