# SecureCodeAI

![SecureCodeAI recusa um SQL montado com texto variável e aceita a versão com parâmetros](docs/capa.png)

**[English](README.en.md)**

Kit que faz o **Claude Code** e o **Codex** desenvolverem com segurança desde o primeiro arquivo, em web, API e mobile. Segue OWASP SAMM v2, um ciclo de desenvolvimento seguro (SSDLC) e os 345 requisitos do OWASP ASVS 5.0.0, em português.

Você instala no projeto. A partir daí o agente recebe as regras, passa por travas ao gravar e ao rodar comandos, e o GitHub confere tudo de novo.

> **O que ele não promete:** nenhum kit garante código sem vulnerabilidade. Este reduz as falhas mais comuns e obriga a pensar em ameaça, permissão e teste. Falha de regra de negócio e de permissão ainda precisa de revisão de uma pessoa.

## Instalar

Precisa de Node.js 22 ou mais novo e de git. Não baixa nada e não tem dependência.

Veja antes o que seria feito:

```powershell
node instalar.mjs C:\caminho\do\projeto --simular
```

Instale, com a conferência também a cada commit:

```powershell
node instalar.mjs C:\caminho\do\projeto --git-hooks
```

O que já existe é preservado: `AGENTS.md` e `CLAUDE.md` ganham um bloco marcado, e as configurações dos agentes são mescladas. Se houver conflito, nada é gravado. Se o projeto já usa hooks próprios do git, `--git-hooks` para e avisa. Rodar de novo atualiza. `--remover` desfaz, mas deixa as linhas incluídas no `.gitignore`. `--forcar` troca arquivos em conflito pela versão do kit, sem cópia: faça commit antes.

A conferência no commit vale só no clone em que você rodou `--git-hooks`. Em outro clone, rode `git config core.hooksPath .githooks`. Em Linux e macOS, confira também se `.githooks/pre-commit` tem permissão de execução (`chmod +x`): sem ela o git ignora o hook.

**Projeto que já tem código:** rode `node .securecode/guard/varrer.mjs --tudo` antes. No PR contam só as linhas novas, mas na branch principal conta o repositório inteiro, e o que for antigo aparece em vermelho.

### Depois de instalar

1. **Claude Code** 2.1.295 ou mais novo: abra o projeto e aceite a confiança na pasta. Em versão anterior, uma falha da própria trava deixa a ação passar.
2. **Codex:** confie no projeto e aprove os hooks com `/hooks`. Sem isso eles **não rodam**. Repita quando o kit mudar os hooks.
3. **GitHub:** na proteção da branch principal, exija PR, uma aprovação, **Require review from Code Owners** e os cinco testes do fluxo SecureCode. Sem a opção de Code Owners, o `CODEOWNERS` só sugere revisor. O fluxo confere envio direto em `main` e `master`: com outro nome, ajuste `branches`.
4. Crie `.github/CODEOWNERS`, trocando `@sua-conta`:

   ```
   /.securecode/       @sua-conta
   /.claude/           @sua-conta
   /.codex/            @sua-conta
   /.agents/           @sua-conta
   /.githooks/         @sua-conta
   /.github/           @sua-conta
   /AGENTS.md          @sua-conta
   /CLAUDE.md          @sua-conta
   /.mcp.json          @sua-conta
   .gitleaks.toml      @sua-conta
   .gitleaksignore     @sua-conta
   .semgrepignore      @sua-conta
   osv-scanner.toml    @sua-conta
   ```
5. Teste a trava: peça ao agente para criar um arquivo com `eval(x)`. Ele deve ser recusado.

## Como funciona

| Camada | O que faz | Limite |
|---|---|---|
| Instruções | `AGENTS.md`, regras por área e skills: requisitos, ameaças, design, teste de abuso | O modelo pode errar |
| Travas do agente | Recusam código inseguro, segredo, leitura de `.env` e comando perigoso. Conferem de novo no fim do turno | Acham padrão conhecido. Dá para contornar |
| Commit | Confere as linhas preparadas | `--no-verify` pula, e `git merge` sem conflito não passa por ele |
| GitHub | Regras do kit, fluxo de dados com Opengrep, gitleaks, OSV-Scanner e Semgrep | Só barra se for obrigatório na branch |

| Etapa do SSDLC | Função do SAMM | Onde está no kit |
|---|---|---|
| Requisitos | Governança e Design | `AGENTS.md`, skill `desenvolvimento-seguro`, consulta ao ASVS |
| Ameaças | Design | skill `modelar-ameacas`, `.securecode/modelos/` |
| Design | Design | `.securecode/regras/` e `.securecode/guias/` |
| Implementação | Implementação | regras por área e travas |
| Verificação | Verificação | varredura, fluxo de dados, testes de abuso, skills `revisar-seguranca` e `verificar-asvs`, CI |
| Liberação | Implementação | confirmação de push, PR e deploy |
| Operação | Operações | `entrega.md`, varredura semanal |

Regras por área: código correto, web, API, autenticação, dados e LGPD, mobile (Android, iOS, React Native e Flutter), entrega e IA.

## Uso no dia a dia

Peça normalmente. O agente começa por requisitos e ameaças e fecha com o quadro SAMM + SSDLC. Para chamar uma etapa: `/modelar-ameacas`, `/revisar-seguranca` ou `/verificar-asvs` no Claude Code, `$modelar-ameacas` no Codex.

Varredura manual:

```powershell
node .securecode/guard/varrer.mjs --alterados
```

Outros modos: `--tudo`, `--preparados`, `--base main` e `--json`.

**Alarme falso ou risco aceito:** são dois passos.

1. **Pedido.** Na linha, ou na anterior, `securecode-ignorar REG-000: motivo`, com motivo de 10 letras ou mais. O agente precisa da sua confirmação para fazer isso no Claude, e no Codex só você faz. O pedido não libera nada: a varredura continua bloqueando e mostra o código do trecho.
2. **Aprovação.** Uma pessoa registra em `.securecode/config.json`:

```json
{ "ignorar": [], "excecoes": [{ "regra": "INJ-003", "caminho": "src/a.js", "trecho": "0123456789abcdef", "motivo": "expressão fixa do sistema", "pedidoPor": "Claude", "aprovador": "sua-conta", "ate": "2027-06-30" }] }
```

- Vale para uma regra, um arquivo e um trecho. O trecho é só a linha quando o comando começa e termina nela sem dúvida, o que exige `;` no fim, ou Python ou Go, e nenhum comentário na linha. Nos outros casos é o arquivo inteiro, e a saída diz "presa ao arquivo inteiro": qualquer mudança nele derruba a exceção, fora linha em branco e recuo, e em Python o recuo também conta. Por isso, ponha o pedido na linha de cima.
- A exceção também cai se mudar o nome do arquivo ou surgir uma linha igual. Se o trecho é a linha, mudar só de lugar não a derruba, mas em Python mudar o recuo derruba. Mudança em outra parte do código, como o valor de uma variável, não é percebida.
- O prazo é de até 12 meses. Depois dele, o achado volta a bloquear.
- Quem pede não aprova, e a IA não aprova. O programa compara só os nomes. A prova da aprovação é a revisão do PR que muda a configuração, e por isso o `CODEOWNERS` cobre essa pasta.
- No PR vale a configuração da branch de destino: registre a exceção antes, em um PR só dela.
- Regra de segredo (`SEG`) não aceita exceção, nem outra regra em trecho com segredo. Troque o segredo vazado. Se for valor de exemplo, mude o texto, ou liste o arquivo exato em `ignorar`.
- Use o nome ou o usuário do GitHub, nunca e-mail, e não ponha dado sensível no motivo.

Para uma pasta de código de terceiros, use `ignorar` em `.securecode/config.json`, com barra no fim: `"vendor/"`. Pasta ignorada não esconde arquivo de segredo: para isso, liste o caminho exato. A saída sempre mostra o que foi ignorado e o que está em exceção.

**Resultado:** `varrer.mjs`, `fluxo.mjs` e `versoes.mjs` terminam do mesmo jeito, e `--json` traz o resultado com o commit e a impressão digital do kit e da configuração.

| Saída | Quer dizer |
|---|---|
| 0 | Sem bloqueio no que o programa confere, ou nada a conferir. Não prova ausência de falha |
| 1 | Há bloqueio. Se também ficou algo sem conferir, o texto e o JSON dizem os dois |
| 2 | Não rodou, ou ficou algo sem conferir: arquivo grande demais, submódulo, link para fora ou para arquivo lido com menos regras, arquivo que ficou no Git LFS, linguagem sem regra de fluxo, dependência de tipo não lido. Nunca conta como aprovação |

Quando não dá para conferir aqui e você aceita a lacuna, registre em `.securecode/config.json`. Ela continua aparecendo na saída e não dispensa regra nem segredo:

```json
{ "ignorar": [], "naoConferido": [{ "caminho": "go.mod", "motivo": "conferido pelo OSV-Scanner no CI" }] }
```

O que o programa não se propõe a ler aparece como `FORA DO ALCANCE` e não muda a saída: binário, script e página no fluxo, pasta de teste que o Opengrep pula e link para outro item já lido. Foto, fonte e outras mídias binárias não são listadas.

O caminho é um arquivo, uma pasta terminada em `/` ou `*.ext`. No PR vale a configuração da branch de destino, então registre a lacuna antes, em um PR só dela.

### Guias por tecnologia

Em `.securecode/guias/` há um guia curto por tecnologia, tirado da documentação e dos avisos oficiais: o que fazer, o que não fazer, um exemplo, o que muda entre versões e o link do manual. O agente lê só o da tecnologia em que vai mexer.

| Área | Guias |
|---|---|
| Linguagens | TypeScript, Node.js, Python, Rust, Go |
| Telas | Next.js, React, Vue e Nuxt, Angular, Svelte e SvelteKit |
| Apps | React Native, Expo, Flutter, Kotlin (Android), Swift (iOS) |
| APIs | NestJS, FastAPI, Django, Axum, Medusa, Spring, Laravel, ASP.NET Core, Rails |
| Dados e filas | PostgreSQL, MySQL, MongoDB, Prisma, Supabase, Firebase, Redis, RabbitMQ, Elasticsearch |
| Blockchain | ethers, Solidity, bitcoinjs-lib e liquidjs-lib, Solana, TronWeb |
| Infraestrutura | Docker, Kubernetes, Argo CD, Terraform, GitHub Actions, Nginx, Fluent Bit, AWS, Google Cloud, Azure, Cloudflare |

### Assuntos e padrões

Em `.securecode/assuntos/` ficam os temas que atravessam as tecnologias. O agente abre só o que a mudança toca.

| Grupo | Assuntos |
|---|---|
| Produto | Isolamento entre clientes, pagamentos e Pix, login moderno, fraude e robôs, LGPD |
| Base | Segredos, criptografia, logs e alertas, cadeia de fornecimento (SSDF, SCVS, SBOM, SLSA), fuzzing e teste de mutação |
| Operação | Resposta a incidente, cópia de segurança, maturidade com o OWASP SAMM |
| Padrões | OWASP AISVS, Top 10 para LLM, Top 10 para agentes, MASVS e MASTG, WSTG, CIS Benchmarks, PCI DSS |

São resumos com palavras nossas e link para a fonte. Não substituem o texto oficial, não certificam nada e não são parecer jurídico.

### Versões sem falha conhecida (Snyk e OSV)

```powershell
node .securecode/guard/versoes.mjs
```

Lê as dependências do projeto (npm, pnpm, yarn, pip, uv, poetry, pdm, Pipenv e cargo). As diretas são consultadas no Snyk e na OSV. As indiretas, que vêm no arquivo de trava, são consultadas na OSV. Para as diretas, mostra o comando com a versão exata: a mais nova da mesma linha e a mais nova de todas, sem falha conhecida. Antes de incluir um pacote: `versoes.mjs npm:nome`, `pypi:nome` ou `cargo:nome`. Dependência sem versão fixa também bloqueia, porque não dá para conferir. O que não foi consultado aparece na saída, e o que o programa não entendeu faz a saída ser 2, nunca aprovada. Não altera nada: quem aplica é o agente ou você, e os testes do projeto confirmam a compatibilidade.

| Snyk por | Precisa de | Cobre |
|---|---|---|
| API | Plano Enterprise. `SNYK_TOKEN` e `SNYK_ORG_ID` no ambiente, e `SNYK_REGIAO` (`us`, `us2`, `eu` ou `au`) se não for `us` | npm, PyPI e crates.io |
| Programa `snyk` | `snyk auth` feito por você. Serve no plano gratuito e gasta a cota dele | só npm, até 40 consultas por vez |

Sem nenhum dos dois, vale a OSV, e a saída avisa. No GitHub, crie os segredos `SNYK_TOKEN` e `SNYK_ORG_ID`: o trabalho roda na branch principal e toda semana, nunca no PR, para o token não ficar ao alcance de código não aprovado. As saídas são as da tabela de resultado, acima.

Saem do computador só nome e versão de pacote público. Pacote de registro privado é pulado quando o projeto mostra isso na configuração do gerenciador, no manifesto ou no arquivo de trava. Quando a trava não prova que o pacote é público (pnpm, yarn 2 em diante, pdm, poetry, Pipenv, nome com escopo do npm e entrada sem endereço), o nome passa antes pelo registro oficial, e só segue para a OSV se existir lá. Para o nome não sair de jeito nenhum, liste o escopo em `.securecode/config.json`: `"pacotesPrivados": ["@empresa/"]`.

**Modo offline.** Para nada sair, ligue um destes. Um não desliga o outro:

| Como | Vale para |
|---|---|
| `"offline": true` em `.securecode/config.json` | Todo mundo do projeto, e também o trabalho `versoes` no GitHub |
| `SECURECODE_OFFLINE=1` no ambiente | Só esta máquina |
| `--offline` | Só esta vez |

Sem a consulta, nenhuma falha conhecida é procurada. Por isso a saída é 2, com uma linha por arquivo de dependências. Se outro verificador já cobre o arquivo, registre em `naoConferido`, com motivo. O programa ainda bloqueia dependência sem versão fixa. Para decidir antes de liberar, `--prever` lista cada nome e para onde ele iria, sem enviar nada. As versões mais novas dos mesmos pacotes também seriam consultadas, e sem a rede não dá para listar quais.

O modo offline vale para este programa. `npm install`, `npm audit` e o OSV-Scanner do fluxo do GitHub continuam falando com os serviços deles.

As indiretas com falha também bloqueiam, com a versão limpa e o comando para achar quem as trouxe. `--so-diretas` deixa as indiretas de fora, e a saída avisa.

### Trivy, Checkov, CodeQL, ZAP e SBOM

O modelo `.securecode/modelos/ci-extra.yml` traz cinco trabalhos prontos para o GitHub, com versões fixas. Ele não roda sozinho: copie para `.github/workflows/` só os que servem ao seu projeto e ajuste os comandos marcados.

| Trabalho | Para quem tem | Limite |
|---|---|---|
| Trivy | Dockerfile | Só falha conhecida na imagem |
| Checkov | Terraform, Kubernetes, CloudFormation ou Dockerfile | Lê o arquivo, não a nuvem real |
| CodeQL | JavaScript, Python, Actions e outras | Em repositório privado, exige licença do GitHub |
| OWASP ZAP | Aplicação web que sobe no CI | Conferência passiva, só em `localhost`. Só mostra os avisos: para reprovar, use o arquivo de regras |
| SBOM e origem | Pacote ou binário publicado | Em repositório privado, confira se o seu plano do GitHub tem atestado |

### Código correto e SonarQube

A regra `codigo-correto.md` cobre o que causa defeito e esconde falha: erro engolido, promessa sem `await`, recurso aberto, condição sempre verdadeira, código copiado, função complexa demais e teste que não confere nada. O agente a segue ao escrever e na revisão.

O [SonarQube](https://docs.sonarsource.com/sonarqube-community-build/feature-comparison-table) é um complemento opcional para as pessoas do time. O kit não o instala nem liga o agente a ele:

- **Licença:** os analisadores da Community Build e do SonarQube for IDE usam a [SSAL](https://www.sonarsource.com/license/ssal/), que restringe IA de fora do produto lendo os dados dele. A Sonar declara [permitido](https://docs.sonarsource.com/sonarqube-mcp-server/about-the-mcp-server) o servidor MCP oficial, usado conforme a documentação, e o Claude Code é [aceito](https://docs.sonarsource.com/agent-centric-development-cycle/developer-tools/agent-plugins/claude-code). Para API ou arquivo exportado, confirme antes com a Sonar.
- **Agente:** quem decide ligar o MCP é você. Ele dá ao agente acesso ao código e aos achados do SonarQube, e pode mudar a situação de um achado.
- **Edição gratuita:** a Community Build analisa só a branch principal, sem PR, e não procura injeção. Isso continua com as travas e o Opengrep do kit.
- **Token:** no CI, use o de [análise de projeto](https://docs.sonarsource.com/sonarqube-server/user-guide/managing-tokens), que só alcança aquele projeto, guardado como segredo. O de usuário tem todas as permissões de quem o criou.
- **Nuvem:** no SonarQube Cloud o código vai para o serviço. Peça autorização ao dono do código antes.

### Requisitos do OWASP ASVS

```powershell
node .securecode/guard/asvs.mjs --nivel 2 --capitulo V8
```

Também busca por texto: `--buscar senha`. Para verificar o projeto inteiro, peça `/verificar-asvs` ao agente. Ele cria a ficha `docs/seguranca/asvs.md`, em que cada "Atende" precisa apontar arquivo e linha. `--conferir` recusa requisito que falta, prova que não existe, comentário e arquivo do kit ou do agente. Se a prova basta, quem julga é a revisão. A ficha não é certificação: a OWASP não certifica aplicações.

### Fluxo de dados com o Opengrep

As travas olham um trecho por vez. O [Opengrep](https://github.com/opengrep/opengrep) segue a entrada do usuário de um arquivo a outro, até o SQL, o comando, o arquivo ou o endereço em que ela vira falha. As regras são do kit e ficam em `.securecode/opengrep/`: JavaScript, TypeScript, Python, PHP, Java, Go e Kotlin.

No GitHub ele já roda, com versão e SHA-256 fixos. No seu computador é opcional: baixe da [página de versões](https://github.com/opengrep/opengrep/releases), confira o SHA-256, ponha no PATH e rode:

```powershell
node .securecode/guard/fluxo.mjs
```

Ele confere o repositório inteiro, também no PR. `AUZ-001` é só aviso: aponta registro buscado sem sinal de conferência do dono.

## Limites conhecidos

- No Claude Code, a leitura de `.env` é recusada nas ferramentas de leitura e busca e nos comandos comuns. No Codex, nos comandos e nas ferramentas MCP.
- Em ferramenta MCP, a trava procura caminho e texto pelos nomes usuais dos campos. Formato fora do comum só é conferido no fim do turno.
- Submódulo e repositório git dentro do projeto não são lidos. A conferência fica incompleta até você conferir à parte e registrar a lacuna.
- As travas olham texto. Senha só com letras, código disfarçado e falha de lógica passam por elas.
- O fim do turno confere o que não teve commit e os commits à frente da branch principal. Commit direto na principal, sem repositório remoto, só é visto no próprio commit e no GitHub.
- Comando de terminal é conferido por padrão de texto. A barreira real é o sandbox do agente. No Codex, prefira `workspace-write` com aprovação sob pedido.
- No PR, a varredura usa o kit da branch de destino. O próprio fluxo em `.github/` ainda pode ser mudado pelo PR: por isso o `CODEOWNERS`.
- Arquivo de dados com mais de 5 MB (JSON, CSV, SQL) não é lido e deixa a conferência incompleta. Código desse tamanho reprova.
- Se a varredura do fim do turno passar do tempo, o Claude Code segue sem ela.
- O fluxo de dados acha caminhos que as regras conhecem. Vue, Svelte, Swift, Dart, C#, Ruby, Rust e outras ficam só com as outras camadas, e por isso o fluxo sai como incompleto até você registrar a lacuna. Função de validação com nome próprio, e rota do Flask que mistura número e texto (`/<int:id>/<nome>`), podem gerar alarme falso, e conferência mal feita (`startsWith` ou lista consultada sem recusar) pode passar. Parâmetro de view do Django e de rota do Laravel, `?.let` do Kotlin e resposta escrita por função própria não são seguidos.
- O Opengrep pula por padrão pasta de teste e de terceiro. O programa do kit lista esses arquivos como fora do alcance, sem reprovar, mas arquivo Java com erro de sintaxe pode ser lido só em parte sem aviso.
- Os guias valem para a data e as versões escritas no topo de cada um. Eles não se atualizam sozinhos e não substituem o verificador de dependências.
- As bases de falha atrasam e divergem. Por isso `versoes.mjs` pede atualização também quando só há correção mais nova. A indireta é conferida só na OSV e só com arquivo de trava. Ele não confere Go, Java, .NET, PHP, Ruby, Swift e Dart (isso é do trabalho de dependências do CI), imagem Docker, Node.js, banco nem servidor.
- O Semgrep do CI baixa as regras do registro dele a cada execução. O código não é enviado.

## O que já foi medido

Em 31/12/2026, a varredura `--tudo` rodou em 12 projetos abertos conhecidos, com cerca de 200 mil linhas. Fora de teste e exemplo, bloqueou 19 pontos: 6 eram alarme falso e 13 eram o padrão procurado, às vezes usado de propósito. Três dos seis eram um erro de regra, já corrigido. É uma amostra pequena, classificada por leitura.

## Desenvolver o kit

```powershell
node --test "testes/*.test.mjs"
```

O conteúdo instalado fica em `kit/`. Veja [como contribuir](CONTRIBUTING.md), [o que mudou em cada versão](CHANGELOG.md), [AGENTS.md](AGENTS.md), [as ameaças do próprio kit](docs/modelo-de-ameacas.md) e [como relatar falha](SECURITY.md).

## Licença

Qualquer pessoa pode usar de graça, inclusive em empresa, e instalar o kit nos seus projetos. Alterar o kit, publicar versão própria ou dizer que é seu exige autorização escrita, pedida por issue. O texto que vale é a [Licença de Uso do SecureCodeAI](LICENSE). O código é aberto para leitura, mas a licença não é de código aberto. O que saiu antes sob a MIT continua sob a MIT para quem já tem.

A exceção é o texto do ASVS em `kit/securecode/asvs/`, que é da OWASP, com tradução de Frederico Monteiro, e segue a [CC BY-SA 4.0](kit/securecode/asvs/LICENCA.md). O Opengrep não vem no kit: é um programa à parte, sob LGPL-2.1.
