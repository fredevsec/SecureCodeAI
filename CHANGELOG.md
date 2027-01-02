# O que mudou

## 0.2.0 (ainda sem etiqueta)

**Pode reprovar projeto que passava:** `versoes.mjs` agora confere também as dependências indiretas do arquivo de trava. Use `--so-diretas` para o comportamento antigo.

**Também pode reprovar:** o que ficou sem conferir agora sai com código 2, e não mais com 0. Vale para submódulo, link para fora, arquivo de dados com mais de 5 MB, arquivo no Git LFS que não foi baixado, código que o Opengrep deixou de ler, linguagem sem regra de fluxo, manifesto de tipo não lido e trava sem manifesto. Para aceitar a lacuna, registre em `naoConferido`, com motivo. Campo desconhecido em `config.json` virou erro.

**Dispensa antiga deixa de valer:** o comentário `securecode-ignorar` agora é só o pedido. O achado volta a bloquear até ser registrado em `excecoes`, com motivo, quem pediu, quem aprovou e prazo de até 12 meses. Para migrar, rode `varrer.mjs --tudo` e `fluxo.mjs`, e registre cada trecho que a saída mostrar. Regra de segredo não aceita exceção. No `--json`, `excecoes` e `semUso` entram no lugar de `dispensas`.

**Licença nova:** o kit deixa a MIT e passa à Licença de Uso do SecureCodeAI. O uso continua livre e gratuito, inclusive em empresa. Alterar, publicar versão própria ou apresentar como seu exige autorização escrita. O que foi publicado sob a MIT continua sob a MIT para quem já tem.

- Modo offline do `versoes.mjs`: com `"offline": true`, `SECURECODE_OFFLINE=1` ou `--offline`, nada sai do computador e o que dependia de consulta fica como não conferido. `--prever` mostra antes cada nome e cada destino.
- Corrigido nas exceções: a queda de uma exceção em bloco copiado e colado agora aparece no commit e no PR, e o recuo do Python e o `return` de várias linhas do Go entram no trecho. Exceção desses dois tipos registrada com uma cópia anterior da `main` precisa do trecho novo.
- Corrigido: submódulo com `ignore = all` no `.gitmodules`, nomes de arquivo fora do UTF-8 e texto grande com nome de mídia passavam sem aviso.
- Resultado único em `varrer`, `fluxo` e `versoes`, com estado, commit e impressão digital do kit e da configuração no `--json`.

- Conferência das indiretas na OSV, com a versão limpa e o comando para achar quem as trouxe. Trava em formato desconhecido deixa a conferência incompleta.
- Leitura da trava 13 do pnpm e das categorias extras do Pipenv.
- 24 guias novos de tecnologia. São 49 ao todo.
- 20 assuntos e padrões em `.securecode/assuntos/`.
- Modelo opcional de CI com Trivy, Checkov, CodeQL, OWASP ZAP e SBOM.
- Corrigido o alarme falso de `aria-invalid={!!erro}` em React, confundido com HTML sem limpeza do Blade.
- Guia de contribuição, versões e README em inglês.

## 0.1.0 (26/12/2026)

Primeira versão pública: instruções, travas, skills, 25 guias, ASVS 5.0.0 em português, fluxo de dados com Opengrep, verificador de versões e fluxo do GitHub.
