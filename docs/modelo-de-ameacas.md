# Modelo de ameaças do SecureCodeAI

- **O que faz:** instala instruções, hooks e CI em projetos de outras pessoas.
- **Dados tocados:** lê o código do projeto. Não envia nada para fora e não guarda dado.
- **O que não pode acontecer:** estragar arquivo do projeto, gravar fora dele, mostrar segredo, dar falsa sensação de segurança ou virar porta de entrada.

| Ameaça | Como aconteceria | Defesa |
|---|---|---|
| Falsificação | Texto numa página ou arquivo se passa por ordem da pessoa | Instrução de tratar como dado, confirmação para publicar |
| Adulteração | O agente altera hook, configuração ou regra | Caminhos protegidos, inclusive por link simbólico e maiúsculas. Confirmação no Claude, recusa no Codex. CODEOWNERS |
| Adulteração | Ação ou ferramenta do CI trocada na origem | SHA completo, SHA-256 e digest |
| Falso "limpo" | `.gitattributes`, UTF-16, byte nulo ou arquivo grande faz a varredura não ver o código | Comparação com `--text`, leitura de UTF-16 e reprovação do código que não deu para ler |
| Adulteração | Manifesto do projeto lista arquivo de fora, do projeto ou do `.git` para ser apagado | Só vale caminho que o kit instala. O resto para a instalação |
| Falso "limpo" | Marca de patch num comando, ou comentário antes do código, desvia a análise | Só a chamada exata de `apply_patch` é tratada como patch, e o resto passa pela regra de comando. A busca recomeça depois do comentário |
| Falso "limpo" | Marca de UTF-16 falsa, submódulo ou `assume-unchanged` esconde o conteúdo | As duas leituras são conferidas, e o que não foi lido aparece na saída |
| Adulteração | O PR muda o varredor ou a lista `ignorar` para passar | No PR vale o kit da branch de destino, e a saída mostra o que foi ignorado |
| Adulteração | O agente grava por terminal, de dentro da pasta das travas ou por ferramenta MCP | A pasta do comando é considerada, comando que cita trava pede confirmação salvo leitura conhecida, e a ferramenta MCP passa pelo hook |
| Repúdio | Regra dispensada sem explicação, ou dispensada pelo terminal | Motivo obrigatório na linha, confirmação também no terminal, aviso no fim do turno e na varredura |
| Vazamento | O achado ou o erro mostra o segredo no log | O valor nunca entra na mensagem, nem a entrada quebrada. gitleaks com `--redact` |
| Negação de serviço | Arquivo feito para travar a análise | Repetição com limite, leitura única por linha, teste com texto hostil, limite de 5 MB por arquivo e de 100 mil caracteres por comando |
| Elevação de privilégio | O instalador segue um link e grava fora do projeto | Recusa link em qualquer parte do caminho |
| Elevação de privilégio | Nome de arquivo ou referência vira opção do git | Sem shell, `--`, caminho literal e referência validada |
| Perda de trabalho | A instalação sobrescreve arquivo | Plano inteiro antes de gravar, parada em conflito, em arquivo que não é UTF-8 e em hook do git já existente, remoção por hash |

## Risco que ficou

| Risco | Tratamento |
|---|---|
| Hook do Codex não roda sem aprovação da pessoa, e falha dele não bloqueia | README avisa, commit e CI cobrem |
| Detecção por texto pode ser contornada | Semgrep no CI e revisão |
| Versão antiga do Claude Code ignora `onFailure` | README pede a versão mínima |
| O agente pode alterar `AGENTS.md`, que também é do projeto | CODEOWNERS e revisão do PR |
| O PR pode mudar o fluxo em `.github/` | CODEOWNERS obrigatório e aprovação de uma pessoa |
| Manifesto adulterado com o hash de um arquivo do kit que a pessoa editou faz a atualização trocá-lo | Só vale para caminho do kit. CODEOWNERS |
| A varredura do fim do turno que passa do tempo não bloqueia | Commit e CI cobrem |
