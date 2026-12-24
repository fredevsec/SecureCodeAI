// Motor de análise: aplica as regras a um texto e devolve achados sem o trecho encontrado.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGRAS } from './regras.mjs';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const IGNORAR = /securecode-ignorar[ \t]+([A-Z]{3}-\d{3})(?:[ \t]*:[ \t]*(\S[^\n]{9,}))?/;
const TESTE = /(?:^|\/)(?:tests?|testes|__tests__|specs?|fixtures|cypress|e2e|androidTest)\/|\.(?:test|spec)\.\w+$|_test\.(?:go|py|dart|rb)$|(?:^|\/)test_[^/]+\.py$/i;
const COMENTARIO = {
  barra: /^\s*(?:\/\/|\*\s)/,
  cerquilha: /^\s*#(?!\{|\[)/,
};
const EXT_CERQUILHA = new Set(['py', 'rb', 'yml', 'yaml', 'sh', 'tf', 'toml', 'php']);

const ARQUIVO_SECRETO = /^(?:\.env(?:\..+)?|.+\.env|.+\.(?:pem|p12|pfx|jks|keystore|p8|mobileprovision)|id_(?:rsa|dsa|ecdsa|ed25519)|\.netrc|\.pypirc|key\.properties|service-?account.*\.json|.*-credentials\.json|credentials\.json)$/i;
const ARQUIVO_EXEMPLO = /\.(?:example|exemplo|sample|template|dist)$|^(?:example|exemplo|sample)\.env$/i;

export const barras = (p) => String(p).replace(/\\/g, '/');

export function ehArquivoSecreto(caminho) {
  const nome = path.posix.basename(barras(caminho));
  return ARQUIVO_SECRETO.test(nome) && !ARQUIVO_EXEMPLO.test(nome);
}

export function extensao(caminho) {
  const nome = path.posix.basename(barras(caminho)).toLowerCase();
  if (nome === '.env' || nome.startsWith('.env.')) return 'env';
  if (nome.endsWith('.blade.php')) return 'php';
  const i = nome.lastIndexOf('.');
  return i > 0 ? nome.slice(i + 1) : '';
}

export function lerConfig(raiz = RAIZ) {
  const arquivo = path.join(raiz, '.securecode', 'config.json');
  if (!fs.existsSync(arquivo)) return { ignorar: [] };
  const config = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  if (!Array.isArray(config.ignorar) || config.ignorar.some((p) => typeof p !== 'string' || !p.trim() || p === '/' || p === '.')) {
    throw new Error('.securecode/config.json: "ignorar" precisa ser uma lista de pastas ou arquivos');
  }
  return config;
}

// Pasta termina com "/". Sem barra no fim, vale só o arquivo exato.
export function ignorado(relativo, config) {
  const alvo = barras(relativo);
  if (alvo === '.securecode/guard/regras.mjs') return true; // os próprios padrões se acusariam
  return config.ignorar.some((p) => (p.endsWith('/') ? alvo.startsWith(p) : alvo === p));
}

export function temIgnorar(texto) {
  return IGNORAR.test(texto);
}

function ehComentario(linha, ext) {
  return EXT_CERQUILHA.has(ext) ? COMENTARIO.cerquilha.test(linha) || (ext === 'php' && COMENTARIO.barra.test(linha)) : COMENTARIO.barra.test(linha);
}

// linhas: conjunto de linhas (a partir de 1) que interessam. Sem ele, vale o arquivo todo.
export function analisar(caminho, texto, linhas = null) {
  const ext = extensao(caminho);
  const conteudo = texto.replace(/\r\n/g, '\n');
  const lista = conteudo.split('\n');
  // CR sozinho encerra linha no JavaScript, mas o git não conta: só a busca o enxerga.
  const busca = conteudo.replace(/\r/g, '\n');
  const inicios = [0];
  for (const l of lista) inicios.push(inicios[inicios.length - 1] + l.length + 1);
  const linhaDe = (pos) => {
    let a = 0;
    let b = lista.length - 1;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (inicios[m] <= pos) a = m;
      else b = m - 1;
    }
    return a;
  };

  const achados = [];
  const vistos = new Set();
  const alvo = barras(caminho);
  for (const regra of REGRAS) {
    if (regra.foraDe?.test(alvo)) continue;
    const nivel = regra.avisaEmTeste && TESTE.test(alvo) ? 'avisa' : regra.nivel;
    for (const p of regra.padroes) {
      if (p.ext && !p.ext.includes(ext)) continue;
      const re = new RegExp(p.re.source, [...new Set(`${p.re.flags}g`)].join(''));
      for (let m; (m = re.exec(busca));) {
        if (!m[0]) re.lastIndex += 1;
        const ini = linhaDe(m.index);
        const fim = linhaDe(m.index + Math.max(m[0].length - 1, 0));
        const chave = `${regra.id}:${ini}`;
        if (vistos.has(chave)) continue;
        if (linhas && !intersecta(linhas, ini + 1, fim + 1)) continue;
        if (!regra.id.startsWith('SEG-') && ehComentario(busca.slice(busca.lastIndexOf('\n', m.index - 1) + 1, m.index + 80).replace(/^\n+/, ''), ext)) {
          // O trecho pode ter engolido o código de baixo: volta a procurar no fim da linha do comentário.
          let pos = m.index;
          while (busca[pos] === '\n') pos += 1;
          const quebra = busca.indexOf('\n', pos);
          re.lastIndex = quebra < 0 ? busca.length : quebra;
          continue;
        }
        if (p.exceto && p.exceto.test(lista.slice(ini, fim + 1 + (p.janela ?? 0)).join('\n'))) continue;
        if (dispensada(regra.id, lista, ini)) continue;
        vistos.add(chave);
        achados.push({ id: regra.id, nivel, arquivo: barras(caminho), linha: ini + 1, ate: fim + 1, titulo: regra.titulo, correcao: regra.correcao, ref: regra.ref });
      }
    }
  }
  return achados.sort((a, b) => a.linha - b.linha || a.id.localeCompare(b.id));
}

function intersecta(linhas, ini, fim) {
  for (let i = ini; i <= fim; i += 1) if (linhas.has(i)) return true;
  return false;
}

// A dispensa vale na mesma linha ou na anterior, para uma regra só e com motivo escrito.
function dispensada(id, lista, i) {
  for (const linha of [lista[i], lista[i - 1]]) {
    const m = linha && IGNORAR.exec(linha);
    if (m && m[1] === id && m[2]) return true;
  }
  return false;
}

export function achadoArquivoSecreto(caminho) {
  return {
    id: 'ARQ-001', nivel: 'bloqueia', arquivo: barras(caminho), linha: 1,
    titulo: 'Arquivo de segredo no repositório',
    correcao: 'Tire do git, ponha no .gitignore e troque as credenciais que estavam nele.',
    ref: 'CWE-538, ASVS V13',
  };
}

export function achadoNaoLido(caminho, motivo) {
  return {
    id: 'ARQ-002', nivel: 'bloqueia', arquivo: barras(caminho), linha: 1,
    titulo: `Arquivo de código que não pôde ser analisado: ${motivo}`,
    correcao: 'Grave em UTF-8 e com menos de 5 MB. Se for de terceiro, inclua em "ignorar" no .securecode/config.json.',
    ref: 'ASVS V15',
  };
}

export function formatar(achados) {
  return achados
    .map((a) => `[${a.nivel === 'bloqueia' ? 'BLOQUEIA' : 'AVISO'}] ${a.id} ${a.arquivo}:${a.linha}\n  ${a.titulo} (${a.ref})\n  Como corrigir: ${a.correcao}`)
    .join('\n');
}
