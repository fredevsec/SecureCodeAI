// Regras para comandos de terminal. É uma trava contra descuido, não uma fronteira de segurança:
// a fronteira é o sandbox do agente, a proteção de branch e o CI.
// Toda repetição tem limite: texto hostil não pode estourar o tempo do hook.

const TAMANHO_MAXIMO = 100_000;

// Os mesmos nomes que a leitura de arquivo recusa (ARQUIVO_SECRETO, em motor.mjs).
const NOME_SECRETO = [
  String.raw`\.env(?!\.(?:example|exemplo|sample|template|dist)\b)(?:\.[\w-]+|\.?\*)?`,
  String.raw`[\w.-]{1,100}\.(?:pem|p12|pfx|jks|keystore|p8|mobileprovision)`,
  String.raw`id_(?:rsa|dsa|ecdsa|ed25519)`, String.raw`\.netrc`, String.raw`\.pypirc`, String.raw`\.aws[/\\]credentials`,
  String.raw`key\.properties`, String.raw`(?:[\w.-]{1,100}-)?credentials\.json`, String.raw`service-?account[\w.-]{0,100}\.json`,
].join('|');
const comoArquivo = (nome) => new RegExp(String.raw`(?:^|[\s/\\"'=<>|;&@:({,])(?:${nome})(?=$|[\s"'|;&>),}])`, 'i');
const SEGREDO = comoArquivo(NOME_SECRETO);
// "prod.env" também é propriedade em código (c.env): não vale no texto de um heredoc nem de -c e -e.
const SEGREDO_ENV = comoArquivo(String.raw`(?!(?:[\w-]+\.){0,3}(?:process|meta|Deno|Bun|example|exemplo|sample|template)\.env)[\w-][\w.-]{0,100}\.env`);
const semCodigo = (comando) => comando
  .replace(/^([^\n]{0,2000}?)<<-?\s{0,9}(['"]?)(\w{1,40})\2([^\n]{0,300})\n[\s\S]{0,60000}?\n[ \t]{0,20}\3(?=\n|$)/gm, (m, antes, _, __, depois) => (/\b(?:ba|z|da|k)?sh\b|\bpwsh\b/.test(antes + depois) ? m : `${antes} ${depois}`))
  .replace(/(\b(?:python[\d.]{0,5}|node|perl|ruby|php|deno|bun)\s{1,9}(?:eval\s{1,9}|-(?:c|e|p|r)\s{1,9}))(?:"[^"]*"|'[^']*')/g, '$1""');

const BAIXAR = /\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod|DownloadString|DownloadFile)\b/i;
// O que pode vir antes do interpretador: sudo -E, env, caminho completo.
const ANTES = String.raw`\|\s{0,20}(?:(?:sudo|env|command|exec|nohup)\s{1,9}(?:-\S{1,40}\s{1,9}(?:[\w-]{1,40}\s{1,9})?|\w{1,40}=\S{0,100}\s{1,9}){0,4}){0,3}(?:[\w./-]{0,60}\/)?`;
const FIM_PALAVRA = '(?=$|[\\s;&|)"\'`])';
const PARA_SHELL = new RegExp(`${ANTES}(?:(?:ba|z|da|k)?sh|pwsh|powershell(?:\\.exe)?|iex(?!\\s{1,9}-S)|Invoke-Expression)${FIM_PALAVRA}`, 'i');
const PARA_INTERPRETE = new RegExp(`${ANTES}(?:python[\\d.]{0,5}|node|perl|ruby|php)${FIM_PALAVRA}(\\s{1,9}(?:-m\\s{1,9}json\\.tool\\b|-(?:c|e|p|r|ne|pe|ane)\\s))?`, 'gi');
const EXECUTA = /\b(?:exec|eval|system|spawn|popen|subprocess|child_process|new\s{1,9}Function|vm|compile|__import__|pty)/i;

function baixaEExecuta(comando) {
  if (!BAIXAR.test(comando)) return false;
  if (/\b(?:iex(?!\s{1,9}-S\b)|Invoke-Expression)\b|\[scriptblock\]\s{0,9}::\s{0,9}Create/i.test(comando)) return true;
  if (/\b(?:eval|source|(?:ba|z|da)?sh(?:\s{1,9}-c)?)\s{1,9}["']?(?:\$\(|`|<\()\s{0,9}(?:curl|wget)\b/i.test(comando) || /(?:^|[\s;&|])\.\s{1,9}<\(\s{0,9}(?:curl|wget)\b/i.test(comando)) return true;
  for (const linha of comando.replace(/\|[ \t]{0,20}\n/g, '| ').split('\n')) {
    const i = linha.search(BAIXAR);
    if (i < 0) continue;
    const resto = linha.slice(i);
    if (PARA_SHELL.test(resto)) return true;
    for (const m of resto.matchAll(PARA_INTERPRETE)) if (!m[1] || (!/json\.tool/.test(m[1]) && EXECUTA.test(comando))) return true;
  }
  return false;
}

// Raiz do disco, pasta do sistema ou pasta do usuário.
const FIM_ALVO = String.raw`(?=$|[\s;&|)])`;
const ALVO_COMUM = String.raw`~|\$HOME|\$\{HOME\}|\$env:(?:USERPROFILE|HOME|HOMEPATH|SystemDrive|SystemRoot|windir)|%(?:USERPROFILE|HOMEPATH|SystemDrive|SystemRoot|windir)%|[A-Za-z]:(?:[\\/]{1,2}(?:Users|Windows|Program Files))?|\/(?:bin|boot|etc|home|lib|mnt|opt|root|srv|sys|usr|var|Users|System|Library|Applications)`;
const alvo = (extra) => String.raw`["']?(?:(?:${ALVO_COMUM}${extra})["']?[\\/]{0,4}\*?["']?|[\\/]{1,4}\*?["']?)${FIM_ALVO}`;
const APAGA_RM = new RegExp(String.raw`(?<![\w-])rm\s(?=[^\n;|&]{0,300}?(?:(?<=\s)-[a-zA-Z]{0,9}r[a-zA-Z]{0,9}|--recursive)${FIM_ALVO})[^\n;|&]{0,300}?(?<=\s)${alvo(String.raw`|\/(?:mnt\/)?[a-z](?:\/Users)?`)}`, 'i');
const APAGA_WINDOWS = new RegExp(String.raw`(?:^|[\s;&|({])(?:Remove-Item|ri|rm|rd|rmdir|del|erase)\s(?=[^\n;|&]{0,300}?(?<=\s)(?:-r(?:ec(?:urse)?)?|\/s)${FIM_ALVO})[^\n;|&]{0,300}?(?<=\s)${alvo('')}`, 'i');
const APAGA_FIND = new RegExp(String.raw`\bfind\s{1,9}${alvo(String.raw`|\/(?:mnt\/)?[a-z]`)}\s{1,9}(?:-(?:xdev|mount|depth)\s{1,9}|-mindepth\s{1,9}\d{1,3}\s{1,9}){0,4}-delete\b`, 'i');

const semAspas = (comando) => comando.replace(/"[^"\n]*"|'[^'\n]*'/g, '""');
const algum = (...res) => (comando) => {
  const outro = semAspas(comando); // o & de uma URL entre aspas não separa comandos
  return res.some((re) => re.test(comando) || re.test(outro));
};
const P = '[^\\n|;&]{0,500}'; // resto do mesmo comando

const NEGAR = [
  [baixaEExecuta, 'baixar e executar sem conferir'],
  [algum(new RegExp(`\\bcurl\\b${P}\\s(?:-[a-zA-Z]{0,20}k[a-zA-Z]{0,20}|--insecure)(?=\\s|$)|\\bwget\\b${P}--no-check-certificate|-SkipCertificateCheck\\b`)), 'desligar a verificação de certificado'],
  [algum(/\bNODE_TLS_REJECT_UNAUTHORIZED["']?\s{0,9}=\s{0,9}["']?0|\bstrict-ssl["']?[\s=]{1,9}["']?false|\bhttp\.sslVerify["']?[\s=]{1,9}["']?false|\bGIT_SSL_NO_VERIFY\s{0,9}=|--trusted-host\b/i), 'desligar a verificação de certificado'],
  [algum(new RegExp(`\\bgit\\b${P}\\s--no-verif\\w*|\\bgit\\s{1,9}(?:-[cC]\\s{1,9}\\S{1,200}\\s{1,9}|--?[\\w-]{1,40}(?:=\\S{0,200})?\\s{1,9}){0,6}commit\\b${P}\\s-[a-zA-Z]{0,9}n[a-zA-Z]{0,9}(?=\\s|$)`)), 'pular as verificações do git'],
  [algum(/\bcore\.hooksPath\b/i), 'trocar as verificações do git'],
  // Parte do "push" e olha para trás: com os dois lados para a frente, um comando longo multiplicava as tentativas.
  [algum(new RegExp(`\\bpush\\b(?<=\\bgit\\b${P}push)${P}\\s(?:--force(?!-with-lease)|-[a-zA-Z]{0,9}f[a-zA-Z]{0,9})(?=\\s|$)`)), 'sobrescrever o histórico remoto'],
  [algum(APAGA_RM, APAGA_WINDOWS, APAGA_FIND), 'apagar a raiz ou a pasta do usuário'],
  [algum(new RegExp(`\\bchmod\\b${P}\\s(?:0?777|a\\+rwx|ugo\\+rwx)\\b`)), 'dar permissão total a todos'],
];

const OPCOES = String.raw`(?:-\S{1,200}\s{1,9}){0,9}`;
// Modo offline: ligar e ler são livres. Mudar ou apagar a variável, não. No PowerShell o valor pode ser uma conta, então vale até o fim do comando.
const OFFLINE = new RegExp(String.raw`\bSECURECODE_OFFLINE\b`
  + String.raw`(?<!(?:^|[\n;&|(])\s{0,9}(?:(?:rg|grep|git\s{1,9}grep|Select-String|printenv)\s[^\n;&|()<>${'`'}]{0,300}|echo\s{1,9}["']?\$(?:\{|env:)?)SECURECODE_OFFLINE)`
  + String.raw`(?!(?<!env:SECURECODE_OFFLINE)=["']?(?:1|true)["']?(?:[\s;&|)]|$))`
  + String.raw`(?!(?<=\$\{?env:SECURECODE_OFFLINE)\}?\s{0,9}=\s{0,9}["']?(?:1|true)["']?[ \t]{0,9}(?:[\r\n;)]|$))`
  + String.raw`|\bEnv:SECURECODE\w{0,20}[*?]`, 'i');
const PERGUNTAR = [
  [new RegExp(`\\bgit\\b${P}(?<!\\bstash)\\spush(?=\\s|$|[;&|])|\\bgh\\s{1,9}(?:pr\\s{1,9}(?:merge|create)|release\\s{1,9}create|repo\\s{1,9}(?:create|delete|edit)|secret\\b)|\\bgh\\s{1,9}api\\b${P}\\s(?:-X|--method)[\\s=]{0,9}["']?(?:POST|PUT|PATCH|DELETE)\\b`), 'publicar no repositório remoto'],
  [/\b(?:npm|pnpm|yarn|bun|cargo|gem|flutter\s{1,9}pub|dart\s{1,9}pub|twine|poetry|uv)\s{1,9}(?:publish|upload|push)\b|\b(?:docker|podman)\s{1,9}(?:image\s{1,9})?push\b/, 'publicar pacote'],
  [new RegExp(`\\b(?:terraform|tofu)\\s{1,9}(?:apply|destroy)\\b|\\bkubectl\\s{1,9}(?:apply|delete|exec|edit)\\b|\\bhelm\\s{1,9}(?:install|upgrade|uninstall)\\b|\\b(?:vercel|netlify|firebase|wrangler|fly|cf|eas|fastlane)\\b${P}\\b(?:deploy|submit|release|supply|deliver|--prod)\\b`), 'mexer em ambiente publicado'],
  [/\bgit\s{1,9}clean\b/, 'apagar arquivos fora do git'],
  [OFFLINE, 'mexer no modo offline do verificador de versões'],
  [new RegExp(`\\bgit\\b${P}\\sreset\\b${P}\\s--hard\\b`), 'descartar mudanças sem volta'],
  [new RegExp(`(?<![\\w-])rm\\s(?=[^\\n;|&]{0,300}?(?<=\\s)-[a-zA-Z]{0,9}[rR])[^\\n;|&]{0,300}?(?<=\\s)["']?(?:\\.{1,2}[\\\\/]?\\*?|\\*|\\$PWD|\\$\\(pwd\\))["']?${FIM_ALVO}`), 'apagar a pasta atual inteira'],
  [new RegExp(`\\b(?:npm|pnpm|bun)\\s{1,9}(?:-\\S{1,200}\\s{1,9}(?:[^\\s-]\\S{0,200}\\s{1,9})?){0,3}(?:i|install|add)\\s{1,9}${OPCOES}[@\\w]|\\byarn\\s{1,9}add\\b|\\bpip3?\\s{1,9}install\\s{1,9}(?!${OPCOES}(?:-r|--requirement|-e|\\.)(?=\\s|$|\\.))|\\b(?:poetry|uv|cargo|gem|go|composer|(?:flutter|dart)\\s{1,9}pub)\\s{1,9}(?:add|install|get|require)\\s{1,9}[@\\w]|\\bnpx\\s{1,9}(?:-y|--yes)\\b|\\b(?:pnpm|yarn)\\s{1,9}dlx\\b`), 'incluir dependência nova'],
];

const KIT_SKILLS = String.raw`(?:desenvolvimento-seguro|modelar-ameacas|revisar-seguranca|verificar-asvs)`;
// Travas do kit e arquivos que afrouxam a conferência (exceções do gitleaks, Semgrep, OSV e git).
const PROTEGIDO = new RegExp(String.raw`(?:\.securecode(?![\w-])|\.claude[/\\](?:settings(?:\.local)?\.json|hooks(?![\w-])|rules[/\\]securecode|agents[/\\]revisor-seguranca|skills[/\\]${KIT_SKILLS})|\.agents[/\\]skills[/\\]${KIT_SKILLS}|\.codex[/\\](?:hooks\.json|config\.toml|rules)|\.githooks(?![\w-])|\.git[/\\](?:config|hooks|info)(?![\w-])|\.github[/\\]workflows[/\\]securecode\.yml|(?:^|[\s/\\"'=])(?:CODEOWNERS|osv-scanner\.toml|\.mcp\.json|\.gitleaks\.toml|\.gitleaksignore|\.semgrepignore)(?![\w.-]))`, 'i');
// Apagar ou mover a pasta inteira, ou entrar nela e gravar com caminho curto.
const PASTA = /(?:^|[\s/\\"'=])\.(?:claude|codex|agents|github|git)(?:[/\\](?:rules|skills|agents|workflows|hooks))?(?:[/\\]\*?)?(?=$|[\s"';&|)])/i;
const REMOVE = /(?:^|[\s;&|(])(?:rm|rmdir|rd|ri|mv|move|del|ren|rsync|Remove-Item|Move-Item|Rename-Item)\s|\s-delete\b/i;
const ENTRAR = /\b(?:cd|pushd|Set-Location)\s{1,9}["']?(?:[^\s"']{0,300}?[/\\])?\.(?:claude|codex|agents|securecode|githooks|git|github[/\\]workflows)(?![\w-])(?![/\\]worktrees[/\\])/i;
const ESCREVE = /(?:^|[\s;&|(])(?:rm|rmdir|rd|ri|mv|cp|tee|rsync|apply_patch|sed\s{1,9}(?:-\S{1,200}\s{1,9}){0,9}-i|perl\s{1,9}-\S{0,20}i|truncate|dd|install|ln|chmod|del|erase|move|copy|ren|Remove-Item|Move-Item|Copy-Item|Set-Content|Add-Content|Out-File|Clear-Content|Rename-Item|New-Item|git\s{1,9}(?:rm|mv|checkout|restore))\b|\s-delete\b|\bcurl\b[^\n|;&]{0,500}\s(?:-[a-zA-Z]{0,9}[oO]|--output|--remote-name)\b|>/i;
// Só leitura. O que não está aqui e cita uma trava pede confirmação.
const LEITURA = /^\s*(?:(?:do|then|else|if|while|!|\(|\{|time|sudo)\s*)*(?:[\s)"'}]*$|(?:done|fi|true|exit)\b|for\s|(?:cat|bat|ls|dir|head|tail|less|more|type|wc|nl|grep|rg|diff|cmp|stat|file|jq|tree|du|sha256sum|test|cd|pushd|echo|printf|sort|cut|Get-Content|gc|Get-ChildItem|gci|Get-Item|Get-FileHash|Select-String|Test-Path|Set-Location)\b|\[|awk\b(?![\s\S]*(?:\s-i|\bsystem\b|\bgetline\b))|find\b(?![\s\S]*\s-(?:exec|ok|delete|fprint))|sed\s+-n\b(?![\s\S]*(?:\s-i|\bw\s))|git\s+(?:(?:-C\s+\S+|--no-pager|-P)\s+)*(?:diff|log|show|status|add|commit|blame|ls-files|ls-tree|cat-file|check-ignore|grep)\b|node\s+["']?(?:[^\s"']{0,300}[/\\])?\.securecode[/\\]guard[/\\](?:varrer|asvs|fluxo|versoes)\.mjs(?=["']?(?:\s|$)))/i;
const GRAVA_SAIDA = /\s--output\b|\b(?:sort|tree|git)\b[^\n]{0,500}\s-o\b/;

const partes = (comando) => comando.split(/\n|;|&&?|\|\|?|\$\(|`|<\(/);
const le = (parte) => LEITURA.test(parte) && !GRAVA_SAIDA.test(parte);
const soLeitura = (comando) => partes(comando).every((p) => !PROTEGIDO.test(p) || le(p));

// Depois de um "#" na linha, o heredoc não existe para o terminal, e o "texto" dele seria executado.
const foraDeComentario = (troca) => (m, ...resto) => {
  const inteiro = resto.at(-1);
  const pos = resto.at(-2);
  return inteiro.slice(inteiro.lastIndexOf('\n', pos - 1) + 1, pos).includes('#') ? m : troca(m, ...resto);
};

// Tira o que é seguro por definição, para não acusar à toa.
function limpar(comando) {
  return comando
    .replace(/\d?>&\d\b|\d?>\s{0,9}(?:\/dev\/null|\$null)/g, ' ')
    .replace(/(\s(?:-m|-am|--message|--body|--title)[\s=])(?:"[^"$`]*"|'[^']*')/g, '$1""')
    .replace(/(\s(?:-m|-am|--message|--body)[\s=])"\$\(cat <<-?\s{0,9}(['"])(\w{1,40})\2\r?\n[\s\S]{0,20000}?\n\s{0,20}\3\s{0,20}\)"/g, foraDeComentario((m, a) => `${a}""`))
    .replace(/(\bgit\s{1,9}commit\b[^\n|;&<>]{0,300}\s-F\s{0,9}-\s{0,9})<<-?\s{0,9}(['"])(\w{1,40})\2[ \t]{0,20}\n[\s\S]{0,20000}?\n[ \t]{0,20}\3(?=\n|$)/g, foraDeComentario((m, a) => a))
    .replace(/\b(?:grep|rg)\s{1,9}(?:-(?!-file)(?![a-zA-Z]{0,20}f)\S{1,200}\s{1,9}){0,9}(?:"[^"$`]*"|'[^']*')/g, 'grep ""')
    .replace(/(\|\s{0,9}(?:grep|rg)\s{1,9}(?:-[a-eg-zA-Z]{1,20}\s{1,9}){0,9})[^\s;&|<>`$()"'-][^\s;&|<>`$()"']{0,200}(?=\s{0,9}(?:$|[;|&]))/g, '$1')
    .replace(/\b(?:test\s{1,9}(?:!\s{1,9})?-[efrs]|ls(?:\s{1,9}-[a-zA-Z]{1,20}){0,9})\s{1,9}[^\s;&|<>`$()]{1,300}(?=\s{0,9}(?:$|;|&&|\|\|))/g, ' ')
    .replace(/\[\[?\s{1,9}(?:!\s{1,9})?-[efrs]\s{1,9}[^\s;&|<>`$()]{1,300}\s{1,9}\]\]?/g, ' ')
    .replace(/((?:^|[;&|(]\s{0,9})(?:echo|printf|Write-Host|Write-Output)\s{1,9})(?:"[^"$`]*"|'[^']*')(?=\s{0,9}(?:$|;|&&|\|\||\n))/g, '$1')
    .replace(/--env-file[=\s]{1,9}[^\s;&|<>`$()]{1,300}/g, ' ')
    .replace(/\bcp\s{1,9}\S{0,300}\.env\.(?:example|exemplo|sample|template)\s{1,9}\S{0,300}\.env(?:\.[\w-]{1,40})?(?=\s|$|[;&|])/g, ' ')
    .replace(/\bgit\s{1,9}check-ignore\b[^\n|;&<>`$()]{0,500}/g, ' ')
    .replace(/\bgit\s{1,9}rm\b(?=[^\n|;&<>`$()]{0,300}\s--cached\b)[^\n|;&<>`$()]{0,500}/g, (m) => (PROTEGIDO.test(m) ? m : ' '))
    .replace(/(\bopenssl\s{1,9}x509\b(?![^\n|;&]{0,500}\s-(?:sign)?key)[^\n|;&<>`$()]{0,300}?\s-in\s{1,9})[^\s;&|<>`$()]{1,300}/g, '$1')
    .replace(/\b(?:echo|printf)\s{1,9}(?:"[^"$`]*"|'[^']*'|[^\s|;&>]{1,300})\s{0,9}>>\s{0,9}\.gitignore(?=\s|$|[;&|])/g, ' ');
}

// pasta: onde o comando roda, relativa à raiz do projeto. Devolve { decisao: 'negar' | 'protegido' | 'perguntar' | null, motivo }
export function avaliarComando(original, pasta = '') {
  if (String(original).length > TAMANHO_MAXIMO) return { decisao: 'negar', motivo: 'comando grande demais para conferir. Para gravar arquivo, use a ferramenta de edição' };
  const comando = limpar(String(original).replace(/\\\r?\n/g, ' '));
  for (const [acusa, motivo] of NEGAR) if (acusa(comando)) return { decisao: 'negar', motivo };
  if (SEGREDO.test(comando) || SEGREDO_ENV.test(semCodigo(comando))) return { decisao: 'negar', motivo: 'tocar em arquivo de segredo' };
  const dentro = PROTEGIDO.test(pasta) || PASTA.test(pasta);
  const naPasta = dentro || ENTRAR.test(comando);
  if (!soLeitura(comando) || (naPasta && !partes(comando).every(le)) || (ESCREVE.test(comando) && (naPasta || PROTEGIDO.test(comando) || (REMOVE.test(comando) && PASTA.test(comando))))) return { decisao: 'protegido', motivo: 'alterar as travas de segurança' };
  for (const [re, motivo] of PERGUNTAR) if (re.test(comando)) return { decisao: 'perguntar', motivo };
  return { decisao: null, motivo: '' };
}

export const ehProtegido = (relativo) => PROTEGIDO.test(relativo);
