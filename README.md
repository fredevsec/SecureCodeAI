# SecureCodeAI

![SecureCodeAI recusa um SQL montado com texto variável e aceita a versão com parâmetros](docs/capa.png)

Kit que faz o **Claude Code** e o **Codex** desenvolverem com segurança desde o primeiro arquivo, em web, API e mobile. Segue OWASP SAMM v2 e um ciclo de desenvolvimento seguro (SSDLC).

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
3. **GitHub:** na proteção da branch principal, exija PR, uma aprovação, **Require review from Code Owners** e os quatro testes do fluxo SecureCode. Sem a opção de Code Owners, o `CODEOWNERS` só sugere revisor. O fluxo confere envio direto em `main` e `master`: com outro nome, ajuste `branches`.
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
| GitHub | Regras do kit, gitleaks, OSV-Scanner e Semgrep | Só barra se for obrigatório na branch |

| Etapa do SSDLC | Função do SAMM | Onde está no kit |
|---|---|---|
| Requisitos | Governança e Design | `AGENTS.md`, skill `desenvolvimento-seguro` |
| Ameaças | Design | skill `modelar-ameacas`, `.securecode/modelos/` |
| Design | Design | `.securecode/regras/` |
| Implementação | Implementação | regras por área e travas |
| Verificação | Verificação | varredura, testes de abuso, skill `revisar-seguranca`, CI |
| Liberação | Implementação | confirmação de push, PR e deploy |
| Operação | Operações | `entrega.md`, varredura semanal |

Regras por área: web, API, autenticação, dados e LGPD, mobile (Android, iOS, React Native e Flutter), entrega e IA.

## Uso no dia a dia

Peça normalmente. O agente começa por requisitos e ameaças e fecha com o quadro SAMM + SSDLC. Para chamar uma etapa: `/modelar-ameacas` ou `/revisar-seguranca` no Claude Code, `$modelar-ameacas` no Codex.

Varredura manual:

```powershell
node .securecode/guard/varrer.mjs --alterados
```

Outros modos: `--tudo`, `--preparados`, `--base main` e `--json`.

**Alarme falso:** ponha na linha, ou na anterior, `securecode-ignorar REG-000: motivo`, com motivo de 10 letras ou mais. O agente precisa da sua confirmação para fazer isso no Claude, e no Codex só você faz. Para uma pasta de código de terceiros, use `ignorar` em `.securecode/config.json`, com barra no fim: `"vendor/"`. Pasta ignorada não esconde arquivo de segredo: para isso, liste o caminho exato. A saída sempre mostra o que foi ignorado e dispensado.

## Limites conhecidos

- No Claude Code, a leitura de `.env` é recusada nas ferramentas de leitura e busca e nos comandos comuns. No Codex, nos comandos e nas ferramentas MCP.
- Em ferramenta MCP, a trava procura caminho e texto pelos nomes usuais dos campos. Formato fora do comum só é conferido no fim do turno.
- Submódulo e repositório git dentro do projeto não são lidos. A varredura avisa.
- As travas olham texto. Senha só com letras, código disfarçado, dado que atravessa vários arquivos e falha de lógica passam por elas.
- O fim do turno confere o que não teve commit e os commits à frente da branch principal. Commit direto na principal, sem repositório remoto, só é visto no próprio commit e no GitHub.
- Comando de terminal é conferido por padrão de texto. A barreira real é o sandbox do agente. No Codex, prefira `workspace-write` com aprovação sob pedido.
- No PR, a varredura usa o kit da branch de destino. O próprio fluxo em `.github/` ainda pode ser mudado pelo PR: por isso o `CODEOWNERS`.
- Arquivo de dados com mais de 5 MB (JSON, CSV, SQL) não é lido. A varredura avisa, mas não reprova. Código desse tamanho reprova.
- Se a varredura do fim do turno passar do tempo, o Claude Code segue sem ela.
- O Semgrep do CI baixa as regras do registro dele a cada execução. O código não é enviado.

## Desenvolver o kit

```powershell
node --test "testes/*.test.mjs"
```

O conteúdo instalado fica em `kit/`. Veja [AGENTS.md](AGENTS.md), [as ameaças do próprio kit](docs/modelo-de-ameacas.md) e [como relatar falha](SECURITY.md).

## Licença

[MIT](LICENSE).
