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
| Falso "limpo" | `nosemgrep`, `.semgrepignore` ou variável de ambiente esconde o achado do Opengrep | Os três são desligados. Só vale a exceção registrada no kit, e o arquivo não lido aparece na saída |
| Falso "limpo" | Submódulo escondido no `.gitmodules`, link em cadeia ou que troca a extensão, arquivo grande, nome fora do UTF-8 ou linguagem sem regra fica sem conferência, e o CI fica verde | O que ficou sem conferir sai com código 2. A pessoa só aceita a lacuna com motivo, em `naoConferido`, que o agente não muda sem autorização e que aparece na saída |
| Falso "limpo" | Opengrep ausente, regra quebrada ou resultado ilegível parece aprovação | Sai com código 2, que reprova |
| Falso "limpo" | Ficha do ASVS diz "Atende" sem base, ou some com um requisito | Prova em arquivo e linha que existem, lista completa conferida, revisão por outra pessoa ou agente |
| Elevação de privilégio | No Windows, um `git.exe` dentro do projeto é executado no lugar do verdadeiro | A pasta atual sai da busca de programas no kit, no instalador e no hook do Codex |
| Falso "limpo" | Regra de fluxo a mais, repetida ou apagada desliga a análise | Lista fixa de arquivos e identificador único, senão sai com 2 |
| Elevação de privilégio | Um `opengrep.exe` dentro do projeto é executado no lugar do verdadeiro | Só vale o do PATH, em caminho absoluto e fora do projeto |
| Repúdio | Regra dispensada sem explicação, ou dispensada pelo terminal | O comentário é só pedido, com motivo e confirmação. O que vale é o registro com motivo, quem pediu, quem aprovou e prazo, sempre visível na saída |
| Elevação de privilégio | Quem escreve o código aprova a própria exceção, a estende a outro trecho ou a deixa valer para sempre | No PR vale a configuração da branch de destino. A exceção é presa à regra, ao arquivo e à impressão digital da linha, ou do arquivo inteiro se houver dúvida de onde o comando começa ou termina, cai se surgir uma cópia e vence em até 12 meses. Segredo não aceita exceção. Os nomes são declarados: a prova é a revisão do PR, com `CODEOWNERS`. O trecho não enxerga mudança em outra parte do código que o torne perigoso, e código montado para confundir onde o comando começa pode escapar: por isso há prazo e revisão |
| Vazamento | O achado ou o erro mostra o segredo no log | O valor nunca entra na mensagem, nem a entrada quebrada. gitleaks com `--redact` |
| Negação de serviço | Arquivo feito para travar a análise | Repetição com limite, leitura única por linha, teste com texto hostil, limite de 5 MB por arquivo e de 100 mil caracteres por comando |
| Elevação de privilégio | O instalador segue um link e grava fora do projeto | Recusa link em qualquer parte do caminho |
| Elevação de privilégio | Nome de arquivo ou referência vira opção do git | Sem shell, `--`, caminho literal e referência validada |
| Perda de trabalho | A instalação sobrescreve arquivo | Plano inteiro antes de gravar, parada em conflito, em arquivo que não é UTF-8 e em hook do git já existente, remoção por hash |

## Risco que ficou

| Risco | Tratamento |
|---|---|
| No Windows, um `node.exe` dentro do projeto pode ser chamado pelo agente ao iniciar o hook | O kit não controla essa busca. Abra só projeto em que confia |
| Guia de tecnologia envelhece e indica versão que já tem falha | Data no topo, link do aviso oficial e ordem para conferir nele. O verificador de dependências do CI continua valendo |
| O modelo `ci-extra.yml` é copiado sem ajuste e parece proteger o que não roda | O arquivo diz o que trocar, e o README traz o limite de cada trabalho. Versões fixas envelhecem: a pessoa atualiza |
| Assunto ou guia ensina algo errado ou velho | Fonte oficial em link, data no topo, revisão antes de publicar. Não vale como parecer jurídico nem certificação |
| Seguir "sempre a mais nova" instala pacote sequestrado | Versão com menos de 3 dias é sinalizada, versão retirada do registro bloqueia, comando com `--ignore-scripts`. Ataque descoberto depois de 3 dias ainda passa |
| Consulta de versão, direta ou indireta, revela pacote interno ou o token do Snyk | Lista fixa de endereços, sem redirecionamento, pacote privado pulado, indireta de outra origem na trava não consultada, nome que a trava não prova público confirmado no registro oficial antes de ir à OSV, token só do ambiente e só para o Snyk, fora do PR no CI. Registro privado definido só na máquina do usuário não é visto, e o nome chega ao registro oficial: use `pacotesPrivados` ou o modo offline |
| Modo offline é desligado sem a pessoa saber, ou passa por aprovação | Três formas de ligar, e uma não desliga a outra. Valor estranho na variável liga, e na configuração para o programa. A barreira fica na única função que usa a rede. Sem consulta, a saída é 2. Comando do agente que mexe na variável pede confirmação. Instalador de pacote e OSV-Scanner do CI ficam fora deste modo |
| SonarQube ligado ao agente vaza código ou token, ou fere a licença | O kit não instala nem liga. A regra pede autorização da pessoa e só o MCP oficial. É instrução, sem trava |
| A regra de fluxo aceita uma conferência fraca como boa | Revisão. Exemplos falhos e seguros em `testes/fluxo/` |
| Hook do Codex não roda sem aprovação da pessoa, e falha dele não bloqueia | README avisa, commit e CI cobrem |
| Detecção por texto pode ser contornada | Semgrep no CI e revisão |
| Versão antiga do Claude Code ignora `onFailure` | README pede a versão mínima |
| O agente pode alterar `AGENTS.md`, que também é do projeto | CODEOWNERS e revisão do PR |
| O PR pode mudar o fluxo em `.github/` | CODEOWNERS obrigatório e aprovação de uma pessoa |
| Manifesto adulterado com o hash de um arquivo do kit que a pessoa editou faz a atualização trocá-lo | Só vale para caminho do kit. CODEOWNERS |
| A varredura do fim do turno que passa do tempo não bloqueia | Commit e CI cobrem |
