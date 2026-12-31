# GitHub Actions

Conferido em 31/12/2026, para o serviço na data, com `actions/checkout` v7.0.1.

O básico (permissão mínima, OIDC, texto de PR por `env`) está em `.securecode/regras/entrega.md`. Aqui fica o que passa despercebido.

## Faça
- Trave as ações com `gh actions-lock`, que gera `.github/workflows/actions.lock`. A trava cobre também as ações que outras ações usam. Sem ela, fixe o SHA completo. ([doc](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles))
- Fixe workflow reutilizável (`jobs.<id>.uses`) pelo SHA completo. O arquivo de trava não cobre essa chamada. ([doc](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles))
- Declare todas as permissões que o trabalho usa. Ao declarar uma, as não citadas viram `none`, inclusive `contents`. ([doc](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions))
- Rode código de fork só em `pull_request`, que recebe token de leitura e nenhum outro segredo. ([doc](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target))
- Use `cache-mode: none` no trabalho que publica ou assina. O conteúdo do cache não é assinado nem conferido, e pode trocar arquivo que será executado. ([doc](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching))
- Escreva `shell: bash` quando houver `|` no comando. Sem isso, o padrão no Linux é `bash -e`, sem `pipefail`, e a falha no meio do cano passa. ([doc](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#defaultsrunshell))
- No ambiente de produção, ligue a proibição de aprovar o próprio deploy, desligue o atalho do administrador e limite as branches. ([doc](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments))
- Na política da nuvem, compare o `sub` inteiro com igualdade. Com ambiente, ele termina em `:environment:NOME`, e não em `:ref:...`. ([doc](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws))
- Mascare com `::add-mask::` o valor sensível que o próprio trabalho gera ou transforma. Só o segredo cadastrado é escondido, e a troca automática pode falhar. ([doc](https://docs.github.com/en/actions/reference/security/secure-use))
- Ponha `.github/workflows/` no `CODEOWNERS`, para toda mudança ali pedir revisão. ([doc](https://docs.github.com/en/actions/reference/security/secure-use))
- Ateste o que publica com `actions/attest` e confira antes de usar com `gh attestation verify ARQUIVO -R DONO/REPO`. ([doc](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations))

## Não faça
- `allow-unsafe-pr-checkout: true` com passo que instala, compila ou testa o código baixado. ([doc](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target))
- `gh pr checkout` ou `git fetch` do PR em `issue_comment` ou `workflow_run`. A proteção do `actions/checkout` não cobre esses comandos. ([doc](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target))
- Executar artefato recebido por `workflow_run`. Ele pode vir de um fork: trate como dado hostil. ([doc](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target))
- `cache-mode: write` em gatilho que gente de fora aciona. Reabre o envenenamento de cache. ([doc](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching))
- Token ou credencial em pasta guardada no cache. Quem abre um PR consegue ler. ([doc](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching))
- Runner próprio em repositório público. Um PR pode comprometer a máquina de forma permanente. ([doc](https://docs.github.com/en/actions/reference/security/secure-use))
- `secrets: inherit` para workflow de outro repositório. Vai tudo, até segredo de ambiente. Passe um a um. ([doc](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idsecretsinherit))
- JSON inteiro como um segredo só. A máscara do log falha com dado estruturado. ([doc](https://docs.github.com/en/actions/reference/security/secrets))
- Contar com alerta do Dependabot para ação fixada só por SHA. Ele não avisa nesse caso. ([doc](https://docs.github.com/en/actions/reference/security/secure-use))

## Exemplo
```yaml
name: testar
on:
  push:
    branches: [main]
permissions: {}
jobs:
  testar:
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    cache-mode: none
    # publicar fica em outro trabalho, com needs: testar, environment e id-token: write
    permissions:
      contents: read
    steps:
      # errado: uses: actions/checkout@v7, sem SHA e sem arquivo de trava
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - name: Testar
        shell: bash
        env:
          MENSAGEM: ${{ github.event.head_commit.message }}
        # errado: echo "${{ github.event.head_commit.message }}"
        run: |
          printf '%s\n' "$MENSAGEM"
          npm ci --ignore-scripts
          npm test | tee teste.log
```

## Muda entre versões
- `actions/checkout` v7: recusa código de PR de fork em `pull_request_target` e `workflow_run`. ([doc](https://github.com/actions/checkout/blob/main/README.md))
- `actions/checkout` v6: a credencial saiu de `.git/config` e foi para um arquivo em `$RUNNER_TEMP`. Os passos seguintes ainda a alcançam. ([doc](https://github.com/actions/checkout/blob/main/README.md))
- Repositório criado, renomeado ou transferido depois de 15/07/2026: o `sub` do OIDC traz os números do dono e do repositório, como `repo:org@123/app@456:...`. Política antiga deixa de casar. ([doc](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims))
- `pull_request_target` vem bloqueado por padrão em repositório público. ([doc](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target))
- Gatilho de baixa confiança só lê o cache da branch padrão. O salvamento falha sem derrubar o trabalho. ([doc](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching))

## Manual oficial
- [Uso seguro](https://docs.github.com/en/actions/reference/security/secure-use)
- [Sintaxe do workflow](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)
- [OIDC](https://docs.github.com/en/actions/reference/security/oidc)
