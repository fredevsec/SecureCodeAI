// Regras para comandos de terminal. É uma trava contra descuido, não uma fronteira de segurança:
// a fronteira é o sandbox do agente, a proteção de branch e o CI.

const SEGREDO = String.raw`(?:^|[\s/\\"'=<@:(])(?:\.env(?!\.(?:example|exemplo|sample|template|dist)\b)(?:\.[\w-]+|\.?\*)?|[\w.-]+\.(?:pem|p12|pfx|jks|keystore|p8)|id_(?:rsa|dsa|ecdsa|ed25519)|\.netrc|\.pypirc|\.aws[/\\]credentials)(?=$|[\s"'|;&>)])`;

const NEGAR = [
  [/\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\n]*\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b/i, 'baixar e executar sem conferir'],
  [/\b(?:curl|wget)\b[^\n]*\|\s*(?:sudo\s+)?(?:python3?|node|perl|ruby)\b(?!\s+(?:-m\s+json\.tool\b|-(?:c|e|p|ne|pe|ane)\s)(?![\s\S]*\b(?:exec|eval|system|spawn|popen|subprocess|child_process|new\s+Function|vm|compile|__import__|pty)))/i, 'baixar e executar sem conferir'],
  [/\b(?:iwr|irm|Invoke-WebRequest|Invoke-RestMethod|DownloadString)\b[^\n]*\|\s*(?:iex|Invoke-Expression)\b|\b(?:iex|Invoke-Expression)\b[^\n]*\b(?:iwr|irm|Invoke-WebRequest|Invoke-RestMethod|DownloadString)\b/i, 'baixar e executar sem conferir'],
  [/\b(?:bash|sh|zsh)\s+(?:-c\s+["']?\$\(|<\()\s*(?:curl|wget)\b/i, 'baixar e executar sem conferir'],
  [/\bcurl\b[^\n|;&]*\s(?:-[a-zA-Z]*k[a-zA-Z]*|--insecure)(?=\s|$)|\bwget\b[^\n|;&]*--no-check-certificate/, 'desligar a verificação de certificado'],
  [/\bNODE_TLS_REJECT_UNAUTHORIZED["']?\s*=\s*["']?0|\bstrict-ssl["']?[\s=]+["']?false|\bhttp\.sslVerify["']?[\s=]+["']?false|\bGIT_SSL_NO_VERIFY\s*=|--trusted-host\b/i, 'desligar a verificação de certificado'],
  [/\bgit\b[^\n|;&]*\s--no-verify\b|\bgit\b[^\n|;&]*\bcommit\b[^\n|;&]*\s-[a-zA-Z]*n[a-zA-Z]*(?=\s|$)/, 'pular as verificações do git'],
  [/\bcore\.hooksPath\b/i, 'trocar as verificações do git'],
  [/\bgit\b[^\n|;&]*\bpush\b[^\n|;&]*\s(?:--force(?!-with-lease)|-[a-zA-Z]*f[a-zA-Z]*)(?=\s|$)/, 'sobrescrever o histórico remoto'],
  [/\brm\s+(?:-[a-zA-Z-]+\s+)*(?:-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)\s+(?:-[a-zA-Z-]+\s+)*["']?(?:\/|~|\$HOME|\$\{HOME\}|[A-Za-z]:[\\/])[\\/]?(?:\*|["']?(?=\s|$|[;&|)]))/, 'apagar a raiz ou a pasta do usuário'],
  [/\bchmod\b[^\n|;&]*\s(?:0?777|a\+rwx|ugo\+rwx)\b/, 'dar permissão total a todos'],
];

const PERGUNTAR = [
  [/\bgit\b[^\n|;&]*(?<!\bstash)\spush(?=\s|$|[;&|])|\bgh\s+(?:pr\s+(?:merge|create)|release\s+create|repo\s+(?:create|delete|edit)|secret\b)/, 'publicar no repositório remoto'],
  [/\b(?:npm|pnpm|yarn|bun|cargo|gem|flutter\s+pub|dart\s+pub|twine|poetry|uv)\s+(?:publish|upload|push)\b/, 'publicar pacote'],
  [/\b(?:terraform|tofu)\s+(?:apply|destroy)\b|\bkubectl\s+(?:apply|delete|exec|edit)\b|\bhelm\s+(?:install|upgrade|uninstall)\b|\b(?:vercel|netlify|firebase|wrangler|fly|cf|eas|fastlane)\b[^\n|;&]*\b(?:deploy|submit|release|supply|deliver|--prod)\b/, 'mexer em ambiente publicado'],
  [/\bgit\s+clean\b/, 'apagar arquivos fora do git'],
  [/\b(?:npm|pnpm|bun)\s+(?:i|install|add)\s+(?:-\S+\s+)*[@\w]|\byarn\s+add\b|\bpip3?\s+install\s+(?!(?:-\S+\s+)*(?:-r|--requirement|-e|\.)(?=\s|$|\.))|\b(?:poetry|uv|cargo|gem|go|composer|(?:flutter|dart)\s+pub)\s+(?:add|install|get|require)\s+[@\w]/, 'incluir dependência nova'],
];

const KIT_SKILLS = String.raw`(?:desenvolvimento-seguro|modelar-ameacas|revisar-seguranca)`;
const PROTEGIDO = new RegExp(String.raw`(?:\.securecode(?![\w-])|\.claude[/\\](?:settings(?:\.local)?\.json|rules[/\\]securecode|agents[/\\]revisor-seguranca|skills[/\\]${KIT_SKILLS})|\.agents[/\\]skills[/\\]${KIT_SKILLS}|\.codex[/\\](?:hooks\.json|config\.toml|rules)|\.githooks(?![\w-])|\.git[/\\](?:config|hooks)(?![\w-])|\.github[/\\]workflows[/\\]securecode\.yml)`, 'i');
// Apagar ou mover a pasta inteira, ou entrar nela e gravar com caminho curto.
const PASTA = /(?:^|[\s/\\"'=])\.(?:claude|codex|agents|github|git)(?:[/\\](?:rules|skills|agents|workflows|hooks))?(?:[/\\]\*?)?(?=$|[\s"';&|)])/i;
const REMOVE = /(?:^|[\s;&|(])(?:rm|rmdir|rd|mv|move|del|ren|Remove-Item|Move-Item|Rename-Item)\s/i;
const ENTRAR = /\b(?:cd|pushd|Set-Location)\s+["']?\S*\.(?:claude|codex|agents|securecode|githooks|git|github[/\\]workflows)(?![\w-])/i;
const ESCREVE = /(?:^|[\s;&|(])(?:rm|rmdir|rd|mv|cp|tee|apply_patch|sed\s+(?:-\S+\s+)*-i|perl\s+-\S*i|truncate|dd|install|ln|chmod|del|erase|move|copy|ren|Remove-Item|Move-Item|Copy-Item|Set-Content|Add-Content|Out-File|Clear-Content|Rename-Item|New-Item|git\s+(?:rm|mv|checkout|restore))\b|>/i;

// Tira o que é seguro por definição, para não acusar à toa.
function limpar(comando) {
  return comando
    .replace(/\d?>&\d\b|\d?>\s*(?:\/dev\/null|\$null)/g, ' ')
    .replace(/(\s(?:-m|-am|--message|--body|--title)[\s=])(?:"[^"$`]*"|'[^']*')/g, '$1""')
    .replace(/(\s(?:-m|-am|--message|--body)[\s=])"\$\(cat <<-?\s*(['"])(\w+)\2\r?\n[\s\S]*?\n\s*\3\s*\)"/g, '$1""')
    .replace(/\b(?:grep|rg)\s+(?:-\S+\s+)*(?:"[^"$`]*"|'[^']*')/g, 'grep ')
    .replace(/\b(?:test\s+-[efrs]|ls(?:\s+-[a-zA-Z]+)*)\s+[^\s;&|<>`$()]+(?=\s*(?:$|;|&&|\|\|))/g, ' ')
    .replace(/--env-file[=\s]+\S+/g, ' ')
    .replace(/\bcp\s+\S*\.env\.(?:example|exemplo|sample|template)\s+\S*\.env(?:\.[\w-]+)?(?=\s|$|[;&|])/g, ' ')
    .replace(/\bgit\s+check-ignore\b[^\n|;&]*/g, ' ')
    .replace(/\b(?:echo|printf)\s+(?:"[^"$`]*"|'[^']*'|[^\s|;&>]+)\s*>>\s*\.gitignore(?=\s|$|[;&|])/g, ' ');
}

// Devolve { decisao: 'negar' | 'perguntar' | null, motivo }
export function avaliarComando(original) {
  const comando = limpar(String(original).replace(/\\\r?\n/g, ' '));
  for (const [re, motivo] of NEGAR) if (re.test(comando)) return { decisao: 'negar', motivo };
  if (new RegExp(SEGREDO, 'i').test(comando)) return { decisao: 'negar', motivo: 'tocar em arquivo de segredo' };
  if (ESCREVE.test(comando) && (PROTEGIDO.test(comando) || ENTRAR.test(comando) || (REMOVE.test(comando) && PASTA.test(comando)))) return { decisao: 'protegido', motivo: 'alterar as travas de segurança' };
  for (const [re, motivo] of PERGUNTAR) if (re.test(comando)) return { decisao: 'perguntar', motivo };
  return { decisao: null, motivo: '' };
}

export const ehProtegido = (relativo) => PROTEGIDO.test(relativo);
