// Motor de análise: aplica as regras a um texto e devolve achados sem o trecho encontrado.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGRAS } from './regras.mjs';
import { aceitaExcecao, erroNasExcecoes, marcador } from './excecoes.mjs';

// No Windows, um git.exe dentro do projeto seria executado no lugar do verdadeiro. Vale também para os programas chamados daqui.
process.env.NoDefaultCurrentDirectoryInExePath = '1';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const IGNORAR = /securecode-ignorar[ \t]+([A-Z]{3}-\d{3})(?:[ \t]*:[ \t]*(\S[^\n]{9,}))?/;
const TESTE = /(?:^|\/)(?:tests?|testes|__tests__|specs?|fixtures|cypress|e2e|androidTest)\/|\.(?:test|spec)\.\w+$|_test\.(?:go|py|dart|rb)$|(?:^|\/)test_[^/]+\.py$/i;
const MAX_TRECHOS = 1000;
const COMENTARIO = {
  barra: /^\s*\/\//,
  cerquilha: /^\s*#(?!\{|\[)/,
};
const EXT_CERQUILHA = new Set(['py', 'rb', 'yml', 'yaml', 'sh', 'tf', 'toml', 'php']);

// Mudou aqui? Mude também NOME_SECRETO, em comandos.mjs.
const ARQUIVO_SECRETO = /^(?:\.env(?:\..+)?|.+\.env|.+\.(?:pem|p12|pfx|jks|keystore|p8|mobileprovision)|id_(?:rsa|dsa|ecdsa|ed25519)|\.netrc|\.pypirc|key\.properties|service-?account.*\.json|.*-credentials\.json|credentials\.json)$/i;
const ARQUIVO_EXEMPLO = /\.(?:example|exemplo|sample|template|dist)$|^(?:example|exemplo|sample)\.env$/i;

// Importado pelo hook, argv[1] pode ser só o nome do agente.
export function chamadoDireto(url) {
  const p = process.argv[1];
  return Boolean(p && fs.existsSync(p) && fs.realpathSync.native(fileURLToPath(url)) === fs.realpathSync.native(p));
}

// O Windows procura o programa primeiro na pasta atual: um .exe dentro do projeto seria executado.
export function acharPrograma(raiz, nomes, caminhos = process.env.PATH ?? process.env.Path ?? '') {
  let real = fs.realpathSync.native(raiz);
  // Com o kit em subpasta, o repositório inteiro conta como projeto.
  for (let d = real; ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, '.git'))) { real = d; break; } if (path.dirname(d) === d) break; }
  for (const pasta of caminhos.split(path.delimiter)) {
    if (!path.isAbsolute(pasta)) continue;
    for (const nome of nomes) {
      const p = path.join(pasta, nome);
      if (!fs.statSync(p, { throwIfNoEntry: false })?.isFile()) continue;
      const alvo = fs.realpathSync.native(p);
      const dentro = [alvo, fs.realpathSync.native(pasta)].some((c) => {
        const r = path.relative(real, c);
        return !r || (r.split(path.sep)[0] !== '..' && !path.isAbsolute(r));
      });
      if (!dentro) return alvo;
    }
  }
  return null;
}

export const barras = (p) => String(p).replace(/\\/g, '/');
// Nome fora do UTF-8 é guardado com esta marca e os bytes crus. Para comparar com a configuração, vale o texto aproximado.
export const ESTRANHO = '\ufffd/';
export const paraComparar = (p) => barras(p.startsWith(ESTRANHO) ? Buffer.from(p.slice(ESTRANHO.length), 'latin1').toString('utf8') : p);

export function ehArquivoSecreto(caminho) {
  const nome = path.posix.basename(barras(caminho));
  return ARQUIVO_SECRETO.test(nome) && !ARQUIVO_EXEMPLO.test(nome);
}

export function extensao(caminho) {
  const nome = path.posix.basename(barras(caminho)).toLowerCase();
  if (nome === '.env' || nome.startsWith('.env.')) return 'env';
  if (nome.endsWith('.blade.php')) return 'php';
  if (/^(?:dockerfile|containerfile)(?:\.|$)|\.dockerfile$/.test(nome)) return '';
  const i = nome.lastIndexOf('.');
  const ext = i > 0 ? nome.slice(i + 1) : '';
  return { htm: 'html', phtml: 'php', ipynb: 'py' }[ext] ?? ext;
}

export function lerConfig(raiz = RAIZ) {
  const arquivo = path.join(raiz, '.securecode', 'config.json');
  if (!fs.existsSync(arquivo)) return { ignorar: [] };
  const config = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const estranha = Object.keys(config ?? {}).find((k) => !['ignorar', 'pacotesPrivados', 'naoConferido', 'offline', 'excecoes'].includes(k));
  if (estranha !== undefined) throw new Error(`.securecode/config.json: não conheço "${nomeLimpo(estranha).slice(0, 60)}"`);
  if (!Array.isArray(config.ignorar) || config.ignorar.some((p) => typeof p !== 'string' || !p.trim() || p === '/' || p === '.')) {
    throw new Error('.securecode/config.json: "ignorar" precisa ser uma lista de pastas ou arquivos');
  }
  if (config.pacotesPrivados !== undefined && (!Array.isArray(config.pacotesPrivados) || config.pacotesPrivados.some((p) => typeof p !== 'string' || !p.trim()))) {
    throw new Error('.securecode/config.json: "pacotesPrivados" precisa ser uma lista de nomes ou escopos');
  }
  if (config.offline !== undefined && typeof config.offline !== 'boolean') throw new Error('.securecode/config.json: "offline" precisa ser true ou false, sem aspas');
  if (config.naoConferido !== undefined && (!Array.isArray(config.naoConferido) || config.naoConferido.some((e) => !e || Object.keys(e).sort().join() !== 'caminho,motivo' || typeof e.caminho !== 'string' || !/^(?:\*\.\w[\w.-]*|[^*\s/.][^*]*|\.[^*/.\s][^*]*)$/.test(e.caminho) || typeof e.motivo !== 'string' || e.motivo.trim().length < 10))) {
    throw new Error('.securecode/config.json: "naoConferido" precisa ser uma lista de { "caminho", "motivo" }. O caminho é um arquivo, uma pasta terminada em "/" ou "*.ext", e o motivo tem 10 letras ou mais');
  }
  const erro = erroNasExcecoes(config.excecoes);
  if (erro) throw new Error(`.securecode/config.json: "excecoes", ${erro}`);
  return config;
}

// Devolve a entrada que ignora o arquivo, ou false.
// Pasta termina com "/". Sem barra no fim, vale só o arquivo exato.
export function ignorado(relativo, config) {
  const alvo = paraComparar(relativo);
  if (alvo === '.securecode/guard/regras.mjs') return true; // os próprios padrões se acusariam
  return config.ignorar.find((p) => (p.endsWith('/') ? alvo.startsWith(p) : alvo === p)) ?? false;
}

export function temIgnorar(texto) {
  return IGNORAR.test(texto);
}

function ehComentario(linha, ext) {
  return EXT_CERQUILHA.has(ext) ? COMENTARIO.cerquilha.test(linha) || (ext === 'php' && COMENTARIO.barra.test(linha)) : COMENTARIO.barra.test(linha);
}

// "exceto" não pode ser atendido por um comentário na mesma linha.
function semComentario(linha, ext) {
  const t = linha.replace(/\/\*(?:[^*\n]|\*(?!\/)){0,2000}\*\//g, ' ');
  const semCerquilha = EXT_CERQUILHA.has(ext) ? t.replace(/(^|\s)#[^\n]*/, '$1') : t;
  return EXT_CERQUILHA.has(ext) && ext !== 'php' ? semCerquilha : semCerquilha.replace(/(^|[^:])\/\/[^\n]*/, '$1');
}

// No notebook, cada linha de código é um texto JSON. Abre o texto sem mudar o número das linhas.
function celulas(texto) {
  return texto.split('\n').map((l) => {
    const m = /^\s*("(?:[^"\\]|\\.)*"),?\s*$/.exec(l);
    if (!m) return l;
    try {
      return JSON.parse(m[1]).replace(/\n$/, '').replace(/\r?\n/g, '\r'); // a busca trata \r como quebra, sem mudar a contagem
    } catch {
      return l;
    }
  }).join('\n');
}

function buscarLinha(inicios, pos) {
  let a = 0;
  let b = inicios.length - 1;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (inicios[m] <= pos) a = m;
    else b = m - 1;
  }
  return a;
}

function iniciosDe(lista) {
  const inicios = [];
  let pos = 0;
  for (const l of lista) {
    inicios.push(pos);
    pos += l.length + 1;
  }
  return inicios;
}

// linhas: conjunto de linhas (a partir de 1) que interessam. Sem ele, vale o arquivo todo.
// pedidoVale: só ao gravar, quando a pessoa confirma o pedido na hora. Na varredura o pedido é marcado, e o achado continua.
const nivelDe = (regra, alvo) => (regra.avisaEmTeste && TESTE.test(alvo) ? 'avisa' : regra.nivel);
const DO_CAMINHO = REGRAS.filter((r) => r.foraDe || r.avisaEmTeste); // com a mesma extensão, só estas mudam
// Verdadeiro se um arquivo com o primeiro nome passaria por regra que, com o segundo nome, não vale ou só avisa.
export function maisRigido(nome, outro) {
  const ext = extensao(nome), extOutro = extensao(outro);
  // Sem extensão, o nome não diz a linguagem, como em LICENSE. A exceção é o nome que já é um formato, como .npmrc.
  const sabida = ext || /^(?:(?:docker|container|jenkins)file|\.\w+rc$|\.ht(?:access|passwd)$|\.git-credentials$|(?:credentials|config)$)/i.test(path.posix.basename(nome));
  return (ext === extOutro && sabida ? DO_CAMINHO : REGRAS).some((r) => !r.foraDe?.test(nome) && r.padroes.some((p) => (!p.ext || (sabida && p.ext.includes(ext))) && (r.foraDe?.test(outro) || (p.ext && !p.ext.includes(extOutro)) || (nivelDe(r, nome) === 'bloqueia' && nivelDe(r, outro) !== 'bloqueia'))));
}

export function analisar(caminho, texto, linhas = null, pedidoVale = true) {
  const ext = extensao(caminho);
  const conteudo = (/\.ipynb$/i.test(caminho) ? celulas(texto) : texto).replace(/\r\n/g, '\n');
  const lista = conteudo.split('\n');
  // CR, U+2028 e U+2029 encerram linha no JavaScript, mas o git não conta: só a busca os enxerga.
  const busca = conteudo.replace(/[\r\u2028\u2029]/g, '\n');
  const inicios = iniciosDe(lista);
  const linhaDe = (pos) => buscarLinha(inicios, pos);
  const listaBusca = busca.split('\n');
  const iniciosBusca = iniciosDe(listaBusca);
  // "* texto" só é comentário dentro de um bloco aberto com /*. Guarda se cada linha começa dentro de um.
  let blocos = null;
  const emBloco = (n) => {
    if (!blocos) {
      let dentro = false;
      blocos = listaBusca.map((l) => {
        const antes = dentro;
        const abre = l.lastIndexOf('/*');
        if (abre > l.lastIndexOf('*/')) dentro = dentro || !/["'`]/.test(l.slice(0, abre));
        else if (l.includes('*/')) dentro = false;
        return antes;
      });
    }
    return blocos[n] && /^\s*\*/.test(listaBusca[n]) && !/\*\/.*\S/.test(listaBusca[n]);
  };

  const achados = [];
  const ate = new Map(); // por regra e linha, o fim mais distante. Não depende do filtro de linhas, para o trecho ser igual em todo modo
  const feitos = new Map();
  const segredos = new Set();
  const alvo = barras(caminho);
  for (const regra of REGRAS) {
    if (regra.foraDe?.test(alvo)) continue;
    const nivel = nivelDe(regra, alvo);
    for (const p of regra.padroes) {
      if (p.ext && !p.ext.includes(ext)) continue;
      const re = new RegExp(p.re.source, [...new Set(`${p.re.flags}g`)].join(''));
      const isentas = new Map(); // o trecho é lido uma vez só, mesmo com mil achados na linha
      const isenta = (ini, ate) => {
        const chave = `${ini}:${ate}`;
        if (!isentas.has(chave)) isentas.set(chave, p.exceto.test(lista.slice(ini, ate).map((l) => semComentario(l, ext)).join('\n')));
        return isentas.get(chave);
      };
      for (let m; (m = re.exec(busca));) {
        if (!m[0]) re.lastIndex += 1;
        const ini = linhaDe(m.index);
        const fim = linhaDe(m.index + Math.max(m[0].length - 1, 0));
        const chave = `${regra.id}:${ini}`;
        if (ate.get(chave) >= fim) continue;
        if (!regra.id.startsWith('SEG-')) {
          let pos = m.index;
          while (busca[pos] === '\n') pos += 1;
          const n = buscarLinha(iniciosBusca, pos);
          if (ehComentario(listaBusca[n], ext) || (!EXT_CERQUILHA.has(ext) || ext === 'php') && emBloco(n)) {
            // O trecho pode ter engolido o código de baixo: volta a procurar no fim da linha do comentário.
            re.lastIndex = iniciosBusca[n] + listaBusca[n].length;
            continue;
          }
        }
        if (p.isento?.(m, busca[m.index - 1] ?? '')) continue;
        if (p.exceto && isenta(ini, fim + 1 + (p.janela ?? 0))) continue;
        ate.set(chave, fim);
        if (!aceitaExcecao(regra.id)) for (let n = ini; n <= fim; n++) segredos.add(n);
        if (feitos.has(chave) || (linhas && !intersecta(linhas, ini + 1, fim + 1))) continue;
        const pedido = temPedido(regra.id, lista, ini);
        if (pedido && pedidoVale) continue;
        feitos.set(chave, achados.length);
        achados.push({ id: regra.id, nivel, arquivo: barras(caminho), linha: ini + 1, ate: fim + 1, titulo: regra.titulo, correcao: regra.correcao, ref: regra.ref, ...(pedido ? { pedido } : {}) });
      }
    }
  }
  // Arquivo com achados demais não aceita exceção: calcular um por um travaria o hook. Conta o arquivo todo, igual em todo modo.
  const { marcar } = marcador(lista, ext, segredos);
  for (const [chave, k] of feitos) {
    const a = achados[k];
    // Fora do JSON, para o código não ir para a saída.
    Object.defineProperty(a, 'vizinhas', { value: lista.slice(a.linha - 1, a.linha + 3).map((l) => l.trim()).join('\n') });
    if (aceitaExcecao(a.id) && ate.size <= MAX_TRECHOS) Object.assign(a, marcar(a.id, alvo, a.linha - 1, ate.get(chave)));
  }
  return achados.sort((a, b) => a.linha - b.linha || a.id.localeCompare(b.id));
}
// Linhas, a partir de 0, com achado de segredo.
export const linhasComSegredo = (caminho, texto) => new Set(analisar(caminho, texto, null, false).filter((a) => a.id.startsWith('SEG-')).flatMap((a) => Array.from({ length: a.ate - a.linha + 1 }, (_, k) => a.linha - 1 + k)));

function intersecta(linhas, ini, fim) {
  for (let i = ini; i <= fim; i += 1) if (linhas.has(i)) return true;
  return false;
}

// O pedido fica na mesma linha ou na anterior, para uma regra só e com motivo escrito.
export function temPedido(id, lista, i) {
  if (!aceitaExcecao(id)) return false;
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

// Nome de arquivo com quebra de linha não pode criar uma linha falsa no log.
export const nomeLimpo = (nome) => String(nome).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '?');

export function formatar(achados) {
  return achados
    .map((a) => `[${a.nivel === 'bloqueia' ? 'BLOQUEIA' : 'AVISO'}] ${a.id} ${nomeLimpo(a.arquivo)}:${a.linha}\n  ${a.titulo} (${a.ref})\n  Como corrigir: ${a.correcao}${a.excecao ? `\n  Exceção: ${a.excecao}${a.trecho ? `. Trecho ${a.trecho}${a.alcance === 'arquivo' ? ', preso ao arquivo inteiro' : ''}` : ''}` : ''}`)
    .join('\n');
}
