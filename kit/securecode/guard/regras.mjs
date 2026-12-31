// Regras de detecção do SecureCode. Só dados, sem dependência externa.
// nivel "bloqueia": impede a gravação e reprova a varredura. nivel "avisa": só informa.
// ext null: vale para qualquer arquivo. O texto do achado nunca inclui o trecho encontrado.

const JS = ['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'mts', 'cts', 'vue', 'svelte', 'astro', 'html'];
const PY = ['py'];
const PHP = ['php'];
const JVM = ['java', 'kt', 'kts', 'groovy', 'scala'];
const CS = ['cs'];
const GO = ['go'];
const RB = ['rb', 'erb'];
const SWIFT = ['swift', 'm', 'mm'];
const DART = ['dart'];
const XML = ['xml', 'plist'];
const YML = ['yml', 'yaml'];
const TODOS = [...JS, ...PY, ...PHP, ...JVM, ...CS, ...GO, ...RB, ...SWIFT, ...DART];
const MODELOS = [...JS, ...PHP, ...RB, 'htm', 'jinja', 'jinja2', 'j2', 'njk', 'ejs', 'hbs', 'twig'];
const CONFIG = [...YML, 'json', 'toml', 'ini', 'cfg', 'conf', 'properties', 'env', 'xml', 'plist', 'gradle', 'tf', 'tfvars', 'sh', 'ps1', 'sql', ''];

// Maiúsculas ou minúsculas, nunca misturado: "Select a plan from" é texto de tela, não SQL.
// n é a classe de caracteres que não sai do texto, para a busca parar na aspa que o abriu.
const sql = (n) => {
  const forma = (s, f, i, u, t, d) => `${s}\\b${n}{0,1500}?\\b${f}|${i === 'INSERT' ? 'WITH' : 'with'}\\s{1,9}\\w{1,60}\\s{1,9}${i === 'INSERT' ? 'AS' : 'as'}\\s{0,9}\\(|${i}\\s{1,9}${i === 'INSERT' ? 'INTO' : 'into'}|${u}\\b${n}{0,200}?\\b${t}|${d}\\s{1,9}${f}`;
  return `(?:${forma('SELECT', 'FROM', 'INSERT', 'UPDATE', 'SET', 'DELETE')}|${forma('select', 'from', 'insert', 'update', 'set', 'delete')})(?:\\b|(?<=\\())${n}{0,1500}?`;
};
const D = '[^"\\n]';
const S = "[^'\\n]";
const TRIPLA = '(?:(?!"""|\'\'\')[\\s\\S])';
const re = (fonte) => new RegExp(fonte);
// Lista de "?" montada pelo tamanho do vetor: não leva texto variável.
const SO_INTERROGACAO = String.raw`\s{0,5}[\w.()]{1,80}\.(?:map\(\(?\w{0,20}\)?\s?=>\s?["']\?["']\)|fill\(["']\?["']\))\.join\(["'],\s?["']\)\s{0,5}\}`;
// O mesmo padrão para texto com aspas duplas e com aspas simples.
const nasAspas = (ext, fim, antes = '') => [
  { ext, re: re(`${antes}"\\s{0,20}${sql(D)}${fim.replaceAll('ASPA', '"')}`) },
  { ext, re: re(`${antes}'\\s{0,20}${sql(S)}${fim.replaceAll('ASPA', "'")}`) },
];
const ENTRADA = String.raw`(?:req|request|ctx\.request|ctx\.req)\.(?:query|body|params|args|form|GET|POST|values|nextUrl\.searchParams)`;
const CONSTANTE = '[A-Z][A-Z0-9_.]{0,60}\\}'; // em maiúsculas é lista fixa
const COMENTARIO_SQL = '(?:--[^\\n`]{0,200}\\n\\s{0,200}){0,3}';
// O texto fictício vale só no próprio valor, não num comentário ao lado.
const valorDe = (t) => /(["'`])([^"'`]*)\1$/.exec(t)?.[2] ?? /(?:[:=]|\s)[ \t]*([^\s:=]\S*)\s*$/.exec(t)?.[1] ?? '';
function valorComum(m, anterior) {
  const valor = valorDe(m[0]);
  if (FICTICIO.test(valor)) return true;
  if (/^[\^~]?\d+\.\d+\.\d+(?:-[\w.]+)?$/.test(valor)) return true; // versão de pacote
  if (/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*_(?:KEY|TOKEN|SECRET|PASSWORD)(?:_\d{1,2})?$/.test(valor)) return true; // nome de variável
  // "token" sozinho também é cor, chave de cache e rota: color-blue-500, cache:v2:user, auth/v1/token.
  return /^token\b/i.test(m[0]) && !/[\w.-]/.test(anterior) && /^[a-z]{2,20}(?:[-:/.](?:[a-z]{2,20}|v?\d{1,3})){1,6}$/.test(valor) && !/secret|segredo|chave|key|senha|pass/.test(valor);
}
const FICTICIO = /exemplo|example|placeholder|changeme|change_me|your[_-]|seu[_-]|sua[_-]|xxxx|process\.env|os\.environ|getenv/i;
const SENSIVEL = String.raw`(?:token|jwt|senha|password|passwd|secret|segredo|credential|credencial|cpf|(?<![a-z])pin(?![a-z]))`;

export const REGRAS = [
  // ---------- Segredos ----------
  {
    id: 'SEG-001', nivel: 'bloqueia', ref: 'CWE-321, ASVS V13, MASVS-CRYPTO-2',
    titulo: 'Chave privada no arquivo',
    correcao: 'Retire a chave, gere outra e leia de um cofre de segredos.',
    padroes: [{ ext: null, re: /-----BEGIN (?:[A-Z0-9]+ ){0,3}PRIVATE KEY(?: BLOCK)?-----/ }],
  },
  {
    id: 'SEG-002', nivel: 'bloqueia', ref: 'CWE-798, ASVS V13, M1',
    titulo: 'Credencial de serviço conhecida no arquivo',
    correcao: 'Revogue a credencial no provedor, gere outra e leia de variável de ambiente ou cofre.',
    padroes: [{ ext: null, re: /\b(?:(?:AKIA|ASIA)(?!IOSFODNN7EXAMPLE)[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,}|glpat-[A-Za-z0-9_-]{20,}|xox[abprs]-[A-Za-z0-9-]{20,}|[sr]k_live_[A-Za-z0-9]{16,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-(?:proj|svcacct)-[A-Za-z0-9_-]{20,}|GOCSPX-[A-Za-z0-9_-]{20,}|hf_[A-Za-z0-9]{30,}|whsec_[A-Za-z0-9+/=]{24,}|npm_[A-Za-z0-9]{36}|SG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{30,})/ }],
  },
  {
    id: 'SEG-003', nivel: 'bloqueia', ref: 'CWE-798, ASVS V13, M1',
    titulo: 'Senha, chave ou token fixo no código',
    correcao: 'Leia de variável de ambiente ou cofre. Em exemplo, use um texto como "exemplo".',
    avisaEmTeste: true,
    padroes: [
      {
        ext: [...TODOS, ...CONFIG],
        re: /(?:password|passwd|senha|segredo|secret(?:[_-]?key)?|api[_-]?key|access[_-]?key|auth[_-]?token|access[_-]?token|private[_-]?key|token)["']?\]?\s{0,20}(?::\s{0,20}(?:(?:String|str|string|Final|Optional\[str\]|Final\[str\]|str\s?\|\s?None)\??\s{0,20})?=?|=>?|:=)\s{0,20}(["'`])(?!\$[A-Za-z_{])(?=[^"'`\s]{0,200}\d)(?=[^"'`\s]{0,200}[A-Za-z])(?:(?!\$\{|\{\{)[^"'`\s<|]){8,200}\1/i,
        isento: valorComum,
      },
      // Valor de reserva: o programa sobe com um segredo que todos conhecem.
      { ext: JS, re: /\bprocess\.env\.\w{0,40}(?:SECRET|PASSWORD|TOKEN|API_?KEY|SENHA)\w{0,40}\s{0,9}(?:\|\||\?\?)\s{0,9}(["'`])[^"'`\s]{4,200}\1/i },
      { ext: PY, re: /\b(?:environ\.get|getenv)\(\s{0,9}["']\w{0,40}(?:SECRET|PASSWORD|TOKEN|API_?KEY|SENHA)\w{0,40}["']\s{0,9},\s{0,9}["'][^"'\s]{4,200}["']/i },
      { ext: JS, re: /\bjwt\.(?:sign|verify)\(\s{0,9}(?:\{[^}\n]{0,200}\}|[\w.]{1,80})\s{0,9},\s{0,9}(["'`])[^"'`\n$]{4,200}\1/ },
      // Configuração sem aspas: YAML, properties, .env e Dockerfile.
      {
        ext: CONFIG.filter((e) => e !== 'tf'),
        re: /^[ \t]{0,40}(?:(?:ENV|ARG|export|-)[ \t]{1,9})?[\w.-]{0,80}(?:password|passwd|senha|secret|api[_-]?key|token)[ \t]{0,9}[:=][ \t]{0,9}(?=\S{0,200}\d)(?=\S{0,200}[A-Za-z])[^\s"'$<{%!|>[(#][^\s"'<{|]{7,200}[ \t]{0,40}$/im,
        isento: valorComum,
      },
      { ext: [''], re: /^[ \t]{0,40}ENV[ \t]{1,9}\w{0,80}(?:PASSWORD|PASSWD|SENHA|SECRET|API_?KEY|TOKEN)\w{0,40}[ \t]{1,9}(?=\S{0,200}\d)(?=\S{0,200}[A-Za-z])[^\s"'$<{=][^\s"'<{]{7,200}[ \t]{0,40}$/im, isento: valorComum },
      {
        ext: ['tf'], // referência (recurso.nome) não é valor
        re: /^[ \t]{0,40}(?:(?:ENV|ARG|export|-)[ \t]{1,9})?[\w.-]{0,80}(?:password|passwd|senha|secret|api[_-]?key|token)[ \t]{0,9}[:=][ \t]{0,9}(?![a-z_]\w{0,80}[.[(])(?=\S{0,200}\d)(?=\S{0,200}[A-Za-z])[^\s"'$<{%!|>[(#][^\s"'<{|]{7,200}[ \t]{0,40}$/im,
        isento: valorComum,
      },
    ],
  },
  {
    id: 'SEG-004', nivel: 'bloqueia', ref: 'CWE-522, ASVS V14',
    titulo: 'Usuário e senha dentro de uma URL',
    correcao: 'Monte a conexão com valores lidos do ambiente.',
    padroes: [{
      ext: [...TODOS, ...CONFIG],
      re: /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@"'`$<{]{1,64}:[^\s/@"'`$<{]{3,128}@(?!localhost|127\.0\.0\.1)[\w.-]+/i,
      isento: (m) => /exemplo|example|:\/\/(\w+):\1@|:\/\/(?:user(?:name)?|usuario):(?:password|pass|senha)@(?:host(?:name)?|server|servidor|db)\b/i.test(m[0]), // usuário igual à senha: banco local de desenvolvimento
    }],
  },
  {
    id: 'SEG-005', nivel: 'avisa', ref: 'M1, MASVS-CODE-4',
    titulo: 'Chave de API do Google no arquivo',
    correcao: 'Em app publicado ela é visível. Restrinja por pacote, assinatura, domínio e API no console.',
    padroes: [{ ext: null, re: /\bAIza[0-9A-Za-z_-]{35}/ }],
  },

  // ---------- Injeção ----------
  {
    id: 'INJ-001', nivel: 'bloqueia', ref: 'CWE-89, A05:2025, ASVS V1',
    titulo: 'SQL montado com texto variável',
    correcao: 'Use parâmetro da biblioteca (?, $1, :nome). Nome de tabela ou coluna só de lista fixa.',
    padroes: [
      { ext: JS, re: re('(?<![\\w)>\\]])`\\s{0,200}' + COMENTARIO_SQL + sql('[^`]') + `\\$\\{(?!${SO_INTERROGACAO}|(?<!(?:[=<>(]|LIKE|like)\\s{0,3}["'%]{0,2}\\$\\{)${CONSTANTE})`) },
      // Coluna variável antes do FROM. Constante em maiúsculas é lista fixa.
      { ext: JS, re: /(?<![\w)>\]])`\s{0,200}SELECT\b[^`]{0,200}?\$\{(?![A-Z][A-Z0-9_.]{0,60}\})[^`]{0,200}?\bFROM\b/ },
      { ext: JVM, re: re(`\\bformat\\(\\s{0,20}"\\s{0,20}${sql(D)}%(?:\\d\\$)?[sd]|"\\s{0,20}${sql(D)}%(?:\\d\\$)?[sd]${D}{0,300}"\\s{0,9}\\.formatted\\(`) },
      { ext: CS, re: re(`\\bFormat\\(\\s{0,20}@?"\\s{0,20}${sql(D)}\\{\\d`) },
      { ext: PHP, re: re(`\\bsprintf\\(\\s{0,20}(?:"\\s{0,20}${sql(D)}|'\\s{0,20}${sql(S)})%(?:\\d\\$)?[sd]`) },
      ...nasAspas(TODOS, 'ASPA\\s{0,20}(?:\\+|%|\\|\\|)\\s{0,20}[\\w$(]'),
      { ext: TODOS, re: /(["'])\s{0,20}(?:WHERE|VALUES|HAVING|ORDER BY|AND\s+[\w.]{1,60}\s*(?:=|LIKE|IN))[^"\n]{0,200}\1\s{0,20}\+\s{0,20}[\w$(]/ },
      ...nasAspas(PHP, 'ASPA\\s{0,20}\\.\\s{0,20}\\$'),
      { ext: [...PHP, ...JVM], re: re(`"\\s{0,20}${sql(D)}\\$[A-Za-z_{]`) },
      ...nasAspas(DART, '\\$[A-Za-z_{]'),
      ...nasAspas(PY, '\\{', '\\b(?:[rR]?[fF]|[fF][rR])'),
      ...nasAspas(PY, 'ASPA\\s{0,20}\\.format\\('),
      { ext: PY, re: re(`\\b(?:[rR]?[fF]|[fF][rR])(?:"""|''')\\s{0,200}${sql(TRIPLA)}\\{`) },
      { ext: JVM, re: re(`"""\\s{0,200}${sql(TRIPLA)}\\$[A-Za-z_{]`) },
      { ext: SWIFT, re: re(`(?:"""|")\\s{0,200}${sql('[^"]')}\\\\\\(`) },
      { ext: CS, re: re(`\\$@?"\\s{0,20}${sql(D)}\\{`) },
      { ext: RB, re: re(`"\\s{0,20}${sql(D)}#\\{`) },
      { ext: GO, re: re(`Sprintf\\(\\s{0,20}["\`]\\s{0,20}${sql('[^"`]')}%[svdq]`) },
    ],
  },
  {
    id: 'INJ-002', nivel: 'bloqueia', ref: 'CWE-78, A05:2025, ASVS V1',
    titulo: 'Comando do sistema montado por shell',
    correcao: 'Chame o programa direto, com lista de argumentos e sem shell (execFile, subprocess com lista).',
    padroes: [
      { ext: JS, re: /(?<![\w.])(?:child_process\.|childProcess\.|cp\.|require\(\s*["'](?:node:)?child_process["']\s*\)\.)?(?:exec(?:Sync)?|execAsync|execPromise|execP)\(\s*(?:`[^`]{0,300}?\$\{|["'][^"'\n]{0,300}["']\s*\+)/ },
      { ext: JS, re: /\bshell\s*:\s*true\b/ },
      { ext: JS, re: /\b(?:spawn|execFile)(?:Sync)?\(\s*["'](?:\/bin\/)?(?:ba|z)?sh["']\s*,\s*\[\s*["']-c["']\s*,(?!\s*["'][^"'\n]*["']\s*\])/ },
      { ext: JVM, re: /\bProcessBuilder\(\s*"(?:(?:\/bin\/)?(?:ba)?sh"\s*,\s*"-c|cmd(?:\.exe)?"\s*,\s*"\/c)"\s*,(?!\s*"[^"\n]*"\s*\))/i },
      { ext: RB, re: /(?<![\w.])(?:system|exec|spawn|IO\.popen|Open3\.\w{1,20})[( ]\s{0,9}"[^"\n]{0,300}#\{|(?:^|[=(\[,{\s])`[^`\n]{0,300}#\{|%x[({[][^\n]{0,300}#\{/m },
      { ext: PY, re: /\bos\.(?:system|popen)\(|\bshell\s*=\s*True\b/ },
      { ext: PHP, re: /(?<![\w>:$])(?:shell_exec|system|passthru|proc_open|popen|exec)\([^)\n]{0,200}\$/ },
      { ext: JVM, re: /\.exec\(\s*"[^"\n]{0,200}(?:"\s*\+|\$)/ },
      { ext: GO, re: /exec\.Command\(\s*"(?:sh|bash|cmd|powershell)"\s*,\s*"(?:-c|\/c|-Command)"/i },
    ],
  },
  {
    id: 'INJ-003', nivel: 'bloqueia', ref: 'CWE-95, A05:2025, ASVS V1',
    titulo: 'Texto executado como código',
    correcao: 'Troque por uma tabela de funções permitidas ou por um leitor de dados (JSON.parse, ast.literal_eval).',
    padroes: [
      { ext: JS, re: /(?<![\w.$])(?:(?:window|globalThis|self|global)\s{0,5}\.\s{0,5})?eval\s{0,5}\((?![\w\s,:]{0,80}\)[ \t]{0,5}\{)|\bnew\s{1,20}Function\s{0,5}\(/ },
      { ext: PY, re: /(?<![\w.]|\bdef\s{1,5})(?:eval|exec)\s{0,5}\(/ },
      { ext: PHP, re: /(?<![\w>:$])eval\(/ },
    ],
  },
  {
    id: 'INJ-004', nivel: 'bloqueia', ref: 'CWE-502, A08:2025, ASVS V1',
    titulo: 'Desserialização que pode executar código',
    correcao: 'Use JSON com esquema validado, ou yaml.safe_load.',
    padroes: [
      { ext: PY, re: /\b(?:pickle|cPickle|dill|marshal|shelve)\.(?:loads?|open)\(/ },
      { ext: PY, re: /\byaml\.(?:load|load_all|unsafe_load)\(/, exceto: /SafeLoader/, janela: 3 },
      { ext: PHP, re: /\bunserialize\(/, exceto: /allowed_classes['"]?\s*=>\s*false/i },
      { ext: JVM, re: /\bnew\s+ObjectInputStream\(|\bObjectInputStream\(/ },
      { ext: CS, re: /\bBinaryFormatter\b|TypeNameHandling\.(?:All|Auto|Objects)/ },
      { ext: RB, re: /\bMarshal\.load\(|\bYAML\.(?:load|unsafe_load)\(/ },
    ],
  },
  {
    id: 'INJ-005', nivel: 'bloqueia', ref: 'CWE-611, A02:2025, ASVS V1',
    titulo: 'Leitor de XML com entidade externa ligada',
    correcao: 'Desligue entidades externas e DTD.',
    padroes: [
      { ext: JS, re: /\bnoent\s*:\s*true\b/ },
      { ext: PY, re: /\bresolve_entities\s*=\s*True\b/ },
      { ext: PHP, re: /\bLIBXML_NOENT\b/ },
    ],
  },

  // ---------- Web ----------
  {
    id: 'WEB-001', nivel: 'bloqueia', ref: 'CWE-79, A05:2025, ASVS V1 e V3',
    titulo: 'HTML inserido sem limpeza (XSS)',
    correcao: 'Use textContent ou o escape do framework. Se precisar de HTML, limpe com DOMPurify na mesma linha.',
    padroes: [
      { ext: JS, re: /(?:\.|\[\s{0,5}["'])(?:innerHTML|outerHTML)(?:["']\s{0,5}\])?\s*\+?=(?!=)(?!\s*(?:(["'])[^"'\n]*\1|`(?:(?!\$\{)[^`]){0,2000}`)\s*(?:[;,)}]|$))/m, exceto: /DOMPurify\.sanitize\(/ },
      { ext: JS, re: /\$\([^)\n]{0,200}\)\.html\(\s*(?!\)|(?:"[^"\n]*"|'[^'\n]*'|`(?:(?!\$\{)[^`]){0,2000}`)\s*\))/, exceto: /DOMPurify\.sanitize\(/ },
      { ext: JS, re: /\.insertAdjacentHTML\(|\bdocument\.write(?:ln)?\(/, exceto: /DOMPurify\.sanitize\(/ },
      { ext: JS, re: /\bdangerouslySetInnerHTML\b|\bv-html\s*=|\{@html\b|\bset:html\s*=/, exceto: /DOMPurify\.sanitize\(/, janela: 3 },
      { ext: JS, re: /\bbypassSecurityTrust(?:Html|Script|Url|ResourceUrl|Style)\(/ },
      { ext: MODELOS, re: /\{\{[^}\n]{0,200}\|\s*(?:safe|raw)\b|\bth:utext\s*=|\{%-?\s*autoescape\s+(?:off|false)/ },
      { ext: PHP, re: /\{!!/ }, // Blade. Em JSX, {!!erro} só vira verdadeiro ou falso
    ],
  },
  {
    id: 'WEB-002', nivel: 'bloqueia', ref: 'CWE-918, API7:2023, ASVS V1',
    titulo: 'Servidor busca endereço vindo do usuário (SSRF)',
    correcao: 'Escolha o destino de uma lista fixa no servidor e bloqueie rede interna e redirecionamento.',
    padroes: [
      { ext: JS, re: new RegExp(`\\b(?:fetch|got|axios(?:\\.\\w+)?|request)\\(\\s*(?:\`\\$\\{)?${ENTRADA}`) },
      { ext: PY, re: new RegExp(`\\b(?:requests\\.\\w+|httpx\\.\\w+|urlopen)\\(\\s*${ENTRADA}`) },
      { ext: PHP, re: /\b(?:file_get_contents|curl_init|fopen)\(\s*\$_(?:GET|POST|REQUEST)/ },
    ],
  },
  {
    id: 'WEB-003', nivel: 'bloqueia', ref: 'CWE-22, A01:2025, ASVS V5',
    titulo: 'Caminho de arquivo vindo do usuário',
    correcao: 'Use um identificador, procure o arquivo no banco e confira se o caminho final fica na pasta permitida.',
    padroes: [
      { ext: JS, re: new RegExp(`\\b(?:readFile|readFileSync|createReadStream|writeFile|writeFileSync|unlink|sendFile|res\\.download|path\\.(?:join|resolve)|(?<![\\w.])(?:join|resolve))\\([^)\\n]{0,200}\\b${ENTRADA}`) },
      { ext: PY, re: new RegExp(`(?<![\\w.])(?:open|send_file|os\\.path\\.join)\\([^)\\n]{0,200}\\b${ENTRADA}`) },
      { ext: PHP, re: /\b(?:include|require|include_once|require_once|readfile|fopen|unlink)\b\s*\(?[^;\n]{0,120}\$_(?:GET|POST|REQUEST)/ },
    ],
  },
  {
    id: 'WEB-004', nivel: 'bloqueia', ref: 'CWE-601, ASVS V3',
    titulo: 'Redirecionamento para endereço vindo do usuário',
    correcao: 'Aceite só caminhos internos de uma lista fixa.',
    padroes: [
      { ext: [...JS, ...PY], re: new RegExp(`\\bredirect\\(\\s*(?:\\d{3}\\s*,\\s*)?${ENTRADA}`) },
      { ext: PHP, re: /\bheader\(\s*["']Location:\s*["']\s*\.\s*\$_(?:GET|POST|REQUEST)/i },
    ],
  },
  {
    id: 'WEB-005', nivel: 'bloqueia', ref: 'CWE-942, A02:2025, ASVS V3',
    titulo: 'CORS aberto junto com credenciais',
    correcao: 'Liste as origens permitidas, uma a uma.',
    padroes: [
      { ext: JS, re: /\borigin\s*:\s*(?:true|["']\*["'])[^}]{0,200}\bcredentials\s*:\s*true|\bcredentials\s*:\s*true[^}]{0,200}\borigin\s*:\s*(?:true|["']\*["'])/ },
      { ext: PY, re: /allow_origins\s*=\s*\[\s*["']\*["']\s*\][^)]{0,300}allow_credentials\s*=\s*True|allow_credentials\s*=\s*True[^)]{0,300}allow_origins\s*=\s*\[\s*["']\*["']/ },
    ],
  },
  {
    id: 'WEB-006', nivel: 'bloqueia', ref: 'CWE-614 e CWE-1004, ASVS V3',
    titulo: 'Cookie de sessão sem proteção',
    correcao: 'Use HttpOnly, Secure e SameSite.',
    padroes: [
      { ext: [...JS, ...PHP], re: /\bhttp_?only["']?\s*(?::|=>)\s*false\b/i },
      { ext: JS, re: /\bcookies?\b[^;]{0,200}\bsecure\s*:\s*false\b/i },
      { ext: PY, re: /\b(?:SESSION|CSRF)_COOKIE_(?:SECURE|HTTPONLY)["']?\]?\s*=\s*False|\bset_cookie\([^)]{0,300}(?:httponly|secure)\s*=\s*False/ },
    ],
  },
  {
    id: 'WEB-007', nivel: 'bloqueia', ref: 'CWE-922, ASVS V14',
    titulo: 'Token ou dado sensível no armazenamento do navegador',
    correcao: 'Guarde a sessão em cookie HttpOnly. Script injetado lê o localStorage.',
    padroes: [
      { ext: JS, re: new RegExp(`\\b(?:localStorage|sessionStorage)\\.setItem\\(\\s*(?:["'\`][^"'\`\\n]{0,80}|[\\w.]{0,60})${SENSIVEL}`, 'i') },
      { ext: JS, re: new RegExp(`\\b(?:localStorage|sessionStorage)(?:\\[\\s{0,9}(?:["'\`][^"'\`\\n]{0,80}|[\\w.]{0,60})${SENSIVEL}[^\\]\\n]{0,80}\\]|\\.\\w{0,60}${SENSIVEL}\\w{0,60})\\s{0,9}=(?!=)`, 'i') },
    ],
  },
  {
    id: 'WEB-008', nivel: 'bloqueia', ref: 'CWE-346, ASVS V3',
    titulo: 'postMessage para qualquer origem',
    correcao: 'Informe a origem exata do destino.',
    padroes: [{ ext: JS, re: /\bpostMessage\([^\n]{0,300},\s*["']\*["']/ }],
  },
  {
    id: 'WEB-009', nivel: 'bloqueia', ref: 'CWE-915, API3:2023, ASVS V15',
    titulo: 'Corpo inteiro da requisição gravado no banco',
    correcao: 'Copie só os campos permitidos, depois de validar com um esquema.',
    padroes: [
      { ext: JS, re: /\.(?:create|update|updateOne|updateMany|insert|insertOne|insertMany|findByIdAndUpdate|findOneAndUpdate|upsert)\([^;\n]{0,160}\b(?:req|request)\.body\b(?!\s*[.[])/, exceto: /(?:[pP]arse(?:Async)?|validate\w*|validado|pick)\([^)\n]{0,80}\b(?:req|request)\.body/ },
      { ext: JS, re: /\bObject\.assign\([^;\n]{0,120}\b(?:req|request)\.body\b(?!\s*[.[])/ },
      { ext: PY, re: /\(\s*\*\*\s*request\.(?:json|form|data|POST)\b/ },
    ],
  },
  {
    id: 'WEB-010', nivel: 'avisa', ref: 'CWE-352, ASVS V3',
    titulo: 'Proteção CSRF desligada',
    correcao: 'Só é aceitável em API sem cookie. Se usa cookie, religue.',
    padroes: [
      { ext: PY, re: /@csrf_exempt\b/ },
      { ext: JVM, re: /\bcsrf\s*(?:\(\s*\)\s*\.disable\(|\{\s*(?:it\.)?disable\(|\(\s*\w+\s*->\s*\w+\.disable\(|\(\s*\w+::disable)/ },
    ],
  },

  // ---------- Autenticação e criptografia ----------
  {
    id: 'AUT-001', nivel: 'bloqueia', ref: 'CWE-347, A07:2025, ASVS V9',
    titulo: 'Token JWT aceito sem verificação completa',
    correcao: 'Verifique assinatura, algoritmo fixo, emissor, público e validade.',
    padroes: [
      { ext: TODOS, re: /\balg(?:orithms?)?["']?\s*[:=]\s*\[?\s*["']none["']/i },
      { ext: JS, re: /\bignoreExpiration\s*:\s*true\b/ },
      { ext: PY, re: /["']?verify_(?:signature|exp|aud)["']?\s*[:=]\s*False/ },
    ],
  },
  {
    id: 'CRI-001', nivel: 'bloqueia', ref: 'CWE-327 e CWE-328, A04:2025, ASVS V11, MASVS-CRYPTO-1',
    titulo: 'Hash fraco (MD5 ou SHA-1)',
    correcao: 'Senha: Argon2id, scrypt ou bcrypt. Integridade: SHA-256 ou HMAC.',
    padroes: [
      { ext: JS, re: /\bcreateHash\(\s*["'](?:md5|sha1|md4)["']/i },
      { ext: PY, re: /\bhashlib\.(?:md5|sha1)\(/, exceto: /usedforsecurity\s*=\s*False/ },
      { ext: JVM, re: /MessageDigest\.getInstance\(\s*"(?:MD5|SHA-?1)"/i },
      { ext: PHP, re: /(?<![\w>:$])(?:md5|sha1)\(/ },
      { ext: CS, re: /\b(?:MD5|SHA1)(?:\.Create\(|\.HashData\(|CryptoServiceProvider)/ },
      { ext: SWIFT, re: /\bCC_(?:MD5|SHA1)\(|\bInsecure\.(?:MD5|SHA1)\b/ },
      { ext: DART, re: /(?<![\w.])(?:md5|sha1)\.convert\(/ },
      { ext: GO, re: /\b(?:md5|sha1)\.(?:New|Sum)\(/ },
    ],
  },
  {
    id: 'CRI-002', nivel: 'bloqueia', ref: 'CWE-327, A04:2025, ASVS V11, MASVS-CRYPTO-1',
    titulo: 'Cifra fraca ou modo inseguro',
    correcao: 'Use AES-256-GCM ou ChaCha20-Poly1305, com nonce novo a cada mensagem.',
    padroes: [
      { ext: TODOS, re: /\baes-(?:128|192|256)-ecb\b|\bAES\/ECB\b|\bMODE_ECB\b|\bCipherMode\.ECB\b|\bkCCOptionECBMode\b|\bAESMode\.ecb\b/i },
      { ext: JS, re: /\bcreateCipher\(/ },
      { ext: JVM, re: /Cipher\.getInstance\(\s*"(?:AES"|DES|DESede|RC4|Blowfish)/ },
    ],
  },
  {
    id: 'CRI-003', nivel: 'bloqueia', ref: 'CWE-338, ASVS V11, MASVS-CRYPTO-1',
    titulo: 'Valor secreto gerado com sorteio previsível',
    correcao: 'Use crypto.randomBytes, secrets, SecureRandom ou SecRandomCopyBytes.',
    padroes: [
      { ext: TODOS, re: /\b\w{0,30}(?:token|senha|password|secret|otp|session|nonce|salt|csrf)\w{0,30}\s*(?::\s*\w+\s*)?(?::=|[:=])[^\n;]{0,120}(?:Math\.random\(|\brandom\.(?:random|randint|choices?|randrange)\(|\b(?:mt_)?rand\(|\bnew Random\(|(?<!\.)\bRandom\(\))/i },
      { ext: JS, re: /\b\w{0,30}(?:token|secret|password|senha|otp|nonce)\w{0,30}\s{0,9}(?:=\s{0,9})?\([^)\n]{0,100}\)\s{0,9}(?:=>\s{0,9})?\{?[^}]{0,200}\bMath\.random\(/i },
    ],
  },
  {
    id: 'TLS-001', nivel: 'bloqueia', ref: 'CWE-295, ASVS V12, MASVS-NETWORK-1',
    titulo: 'Verificação de certificado desligada',
    correcao: 'Mantenha a verificação. Para CA interna, adicione a CA à lista de confiança.',
    padroes: [
      { ext: JS, re: /\brejectUnauthorized\s*:\s*false\b/ },
      { ext: [...JS, ...CONFIG], re: /NODE_TLS_REJECT_UNAUTHORIZED["']?\]?\s*[:=]\s*["']?0/ },
      { ext: PY, re: /\bverify\s*=\s*False\b|\bCERT_NONE\b|\b_create_unverified_context\b/ },
      { ext: GO, re: /\bInsecureSkipVerify\s*:\s*true\b/ },
      { ext: PHP, re: /\bCURLOPT_SSL_VERIFY(?:PEER|HOST)\s*(?:,|=>)\s*(?:false|0)\b/i },
      { ext: CS, re: /\bServerCertificateCustomValidationCallback\b[^;]{0,200}\btrue\b|DangerousAcceptAnyServerCertificateValidator/ },
      { ext: DART, re: /\bbadCertificateCallback\b[^;]{0,200}(?:=>\s*true|return\s+true)/ },
      { ext: JVM, re: /ALLOW_ALL_HOSTNAME_VERIFIER|NoopHostnameVerifier|\bhostnameVerifier\s*[({][^;\n]{0,80}\btrue\b|\bcheckServerTrusted\([^)]{0,200}\)[^{;=]{0,80}\{\s*\}/ },
      { ext: SWIFT, re: /\.useCredential\s*,\s*URLCredential\(\s*trust:/ },
    ],
  },

  // ---------- Configuração, log e privacidade ----------
  {
    id: 'CFG-001', nivel: 'bloqueia', ref: 'CWE-489, A02:2025, ASVS V13',
    titulo: 'Modo de depuração ligado no código',
    correcao: 'Leia do ambiente e deixe desligado por padrão.',
    padroes: [
      { ext: PY, re: /\.run\([^)\n]{0,200}\bdebug\s*=\s*True\b|^[ \t]{0,40}DEBUG[ \t]{0,9}=[ \t]{0,9}True\b/m },
      { ext: PHP, re: /\bdisplay_errors["']\s*,\s*(?:["']?(?:1|on)["']?|true)/i },
    ],
  },
  {
    id: 'LOG-001', nivel: 'avisa', ref: 'CWE-532, A09:2025, ASVS V16, MASVS-STORAGE-2',
    titulo: 'Possível segredo ou dado pessoal no log',
    correcao: 'Registre um identificador interno. Nunca senha, token, CPF ou corpo da requisição.',
    padroes: [{ ext: TODOS, re: /\b(?:console\.\w+|log(?:ger|ging)?\.\w+|Log\.[dviwe]|Timber\.\w|print(?:ln)?|debugPrint|NSLog|os_log)\((?:[^\n]{0,200}[,+({$\s])?[\w.]{0,60}(?:password|senha|token|cpf|cvv|authorization|req\.body|request\.body)\s*[,)}+]/i }],
  },

  // ---------- Android ----------
  {
    id: 'AND-001', nivel: 'bloqueia', ref: 'CWE-319, MASVS-NETWORK-1, M5',
    titulo: 'Tráfego sem criptografia permitido no Android',
    correcao: 'Use HTTPS. Exceção só na configuração de depuração.',
    foraDe: /(?:^|\/)src\/(?:debug|androidTest)\//,
    padroes: [{ ext: XML, re: /\b(?:android:usesCleartextTraffic|cleartextTrafficPermitted)\s*=\s*"true"/ }],
  },
  {
    id: 'AND-002', nivel: 'bloqueia', ref: 'CWE-489 e CWE-530, MASVS-STORAGE-2, M8',
    titulo: 'App depurável ou com backup automático ligado',
    correcao: 'Tire android:debuggable e use android:allowBackup="false".',
    padroes: [
      { ext: XML, re: /\bandroid:(?:debuggable|allowBackup)\s*=\s*"true"/ },
      { ext: ['gradle', 'kts'], re: /\brelease\b[^}]{0,400}\b(?:isDebuggable\s*=\s*true|debuggable\s*=?\s*true)/ },
    ],
  },
  {
    id: 'AND-003', nivel: 'bloqueia', ref: 'CWE-749, MASVS-PLATFORM-2, M4',
    titulo: 'WebView do Android com acesso perigoso',
    correcao: 'Desligue acesso a arquivo e depuração, cancele em erro de certificado e evite ponte JavaScript.',
    padroes: [
      { ext: JVM, re: /\.addJavascriptInterface\(/ },
      { ext: JVM, re: /\b(?:setAllow(?:Universal|File)AccessFromFileURLs\(\s*true|allow(?:Universal|File)AccessFromFileURLs\s*=\s*true|setWebContentsDebuggingEnabled\(\s*true)/ },
      { ext: JVM, re: /\bonReceivedSslError\b[\s\S]{0,300}?\.proceed\(/ },
    ],
  },
  {
    id: 'AND-004', nivel: 'avisa', ref: 'CWE-926, MASVS-PLATFORM-1, M8',
    titulo: 'Componente Android aberto a outros apps',
    correcao: 'Só a tela inicial precisa. Nos outros, exported="false" ou permissão de assinatura.',
    padroes: [{ ext: XML, re: /\bandroid:exported\s*=\s*"true"/ }],
  },
  {
    id: 'AND-005', nivel: 'avisa', ref: 'CWE-295, MASVS-NETWORK-1, M5',
    titulo: 'App confia em certificado instalado pelo usuário',
    correcao: 'Deixe só dentro de debug-overrides.',
    padroes: [{ ext: XML, re: /<certificates\s+src\s*=\s*"user"/ }],
  },

  // ---------- iOS ----------
  {
    id: 'IOS-001', nivel: 'bloqueia', ref: 'CWE-319, MASVS-NETWORK-1, M5',
    titulo: 'Proteção de rede do iOS desligada (ATS)',
    correcao: 'Remova NSAllowsArbitraryLoads e use HTTPS.',
    padroes: [{ ext: XML, re: /<key>NSAllowsArbitraryLoads(?:InWebContent|ForMedia)?<\/key>\s*<true\s*\/>/ }],
  },
  {
    id: 'IOS-002', nivel: 'bloqueia', ref: 'CWE-522, MASVS-STORAGE-1, M9',
    titulo: 'Proteção fraca do Keychain ou WebView antiga',
    correcao: 'Use kSecAttrAccessibleWhenUnlockedThisDeviceOnly e WKWebView.',
    padroes: [{ ext: SWIFT, re: /\bkSecAttrAccessibleAlways(?:ThisDeviceOnly)?\b|\bUIWebView\b/ }],
  },

  // ---------- Mobile em geral ----------
  {
    id: 'MOB-001', nivel: 'bloqueia', ref: 'CWE-312, MASVS-STORAGE-1, M9',
    titulo: 'Token ou dado sensível guardado sem cifra no aparelho',
    correcao: 'Use Keychain, Android Keystore, flutter_secure_storage ou expo-secure-store.',
    padroes: [
      { ext: JS, re: new RegExp(`\\bAsyncStorage\\.setItem\\(\\s*(?:["'\`][^"'\`\\n]{0,80}|[\\w.]{0,60})${SENSIVEL}`, 'i') },
      { ext: JVM, re: new RegExp(`\\bputString\\(\\s*"[^"\\n]{0,80}${SENSIVEL}`, 'i') },
      { ext: SWIFT, re: new RegExp(`\\bUserDefaults\\b[^\\n]{0,200}\\bforKey:\\s*"[^"\\n]{0,80}${SENSIVEL}`, 'i') },
      { ext: DART, re: new RegExp(`\\bsetString\\(\\s*["'][^"'\\n]{0,80}${SENSIVEL}`, 'i') },
    ],
  },
  {
    id: 'MOB-002', nivel: 'bloqueia', ref: 'CWE-749, MASVS-PLATFORM-2, M4',
    titulo: 'WebView do app abre qualquer endereço',
    correcao: 'Liste os domínios permitidos e bloqueie o resto na navegação.',
    padroes: [{ ext: JS, re: /\boriginWhitelist\s*=\s*\{?\s*\[\s*["'](?:\*|https?:\/\/\*)["']/ }],
  },
  {
    id: 'MOB-003', nivel: 'avisa', ref: 'MASVS-PLATFORM-2, M4',
    titulo: 'JavaScript liberado na WebView do Flutter',
    correcao: 'Só com domínio próprio e lista de navegação permitida.',
    padroes: [{ ext: DART, re: /\bJavaScriptMode\.unrestricted\b/ }],
  },

  // ---------- Infraestrutura e entrega ----------
  {
    id: 'INF-001', nivel: 'bloqueia', ref: 'A03:2025, ASVS V13',
    titulo: 'Permissão ampla demais na infraestrutura',
    correcao: 'Dê só a permissão que o passo usa.',
    padroes: [
      { ext: YML, re: /\bpermissions\s*:\s*write-all\b|\bprivileged\s*:\s*true\b/ },
      { ext: ['tf'], re: /\bacl\s*=\s*"public-read(?:-write)?"/ },
    ],
  },
  {
    id: 'INF-002', nivel: 'avisa', ref: 'A03:2025, A08:2025',
    titulo: 'Entrega exposta a adulteração',
    correcao: 'Fixe a ação pelo SHA do commit, evite pull_request_target e passe texto de fora por env.',
    padroes: [
      { ext: YML, re: /\buses:\s*(?!\.{1,2}\/|docker:\/\/)[\w.-]+\/[\w./-]+@(?![0-9a-f]{40}\b)\S+/ },
      { ext: YML, re: /\bpull_request_target\b/ },
      { ext: YML, re: /\$\{\{\s*github\.(?:head_ref|event\.(?:issue|pull_request|comment|review)\.(?:title|body|head\.ref))/ },
    ],
  },
  {
    id: 'INF-003', nivel: 'avisa', ref: 'A02:2025, ASVS V13',
    titulo: 'Rede aberta para a internet inteira',
    correcao: 'Limite a faixa de IP. Banco e administração nunca ficam abertos.',
    padroes: [{ ext: ['tf', ...YML], re: /["']?0\.0\.0\.0\/0["']?/ }],
  },
];

// Extensões em que "não consegui ler" não pode passar por "está limpo".
export const EXT_CODIGO = new Set([...TODOS, ...YML, 'tf', 'gradle']);
// Formatos de texto: com byte nulo, foram disfarçados. O plist pode ser binário de verdade.
export const EXT_TEXTO = new Set([...CONFIG, ...MODELOS, 'md', 'txt', 'csv'].filter((e) => e && e !== 'plist'));
