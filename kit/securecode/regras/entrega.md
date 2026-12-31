---
paths:
  - "**/{Dockerfile,docker-compose.yml,docker-compose.yaml,compose.yml,compose.yaml}"
  - ".github/**/*"
  - "**/*.{tf,tfvars}"
  - "**/{package.json,requirements*.txt,pyproject.toml,go.mod,Cargo.toml,composer.json,Gemfile,pom.xml}"
  - "**/{k8s,helm,infra,deploy}/**/*"
  - "**/{Dockerfile.*,*.Dockerfile,.gitlab-ci.yml,Jenkinsfile,.npmrc}"
  - "**/{package-lock.json,pnpm-lock.yaml,yarn.lock,pubspec.yaml,pubspec.lock,Podfile,Podfile.lock}"
  - "**/*.{gradle,gradle.kts}"
---
# Dependência, CI, contêiner e nuvem

Base: OWASP Top 10:2025 (A02, A03, A08), ASVS 5.0 (V13, V15) e SAMM (Build e Deploy Seguro).

## Dependência
- Antes de incluir: precisa mesmo? O nome está certo e existe no registro oficial? Tem manutenção, uso real e licença aceita? Modelo de IA inventa nome de pacote, e alguém pode ter registrado esse nome.
- Use a versão mais nova sem falha conhecida, ou a mais nova da mesma linha: `node .securecode/guard/versoes.mjs`. Bases de falha atrasam: linha com correção mais nova pede atualização mesmo sem falha listada. Mudou de linha? Leia o guia de migração e rode os testes.
- Versão com menos de 3 dias só se corrige falha de segurança.
- Versão fixa e arquivo de trava no repositório. No CI, instalação que respeita a trava: `npm ci`, `pip install --require-hashes`, `flutter pub get --enforce-lockfile`.
- Script de instalação desligado quando der: `npm ci --ignore-scripts`.
- Falha conhecida grave impede a entrega. Se não há correção, registre o risco, o dono e o prazo.

## CI (GitHub Actions)
- `permissions: contents: read` no topo. Aumente só no trabalho que precisa.
- Ação de terceiro fixada pelo SHA completo, com a versão em comentário. Ação que chama outra ação: veja o arquivo de trava em `.securecode/guias/github-actions.md`.
- Não use `pull_request_target` com código do PR. Texto de PR ou issue entra por `env`, nunca dentro de `run`.
- Nuvem por OIDC, sem chave fixa. Segredo de produção em ambiente com aprovação de uma pessoa.
- `actions/checkout` com `persist-credentials: false`.

## Contêiner
- Imagem mínima, fixada por digest. Usuário sem privilégio, sistema de arquivos só leitura e sem capacidades extras.
- Construção em etapas. Segredo por `--mount=type=secret`, nunca `ARG`, `ENV` ou `COPY`.
- `.dockerignore` com `.env`, `.git` e chaves.

## Nuvem e servidor
- Menor permissão, sem `*` em ação e recurso. Banco e administração fora da internet.
- Armazenamento privado por padrão. Cifra e cópia de segurança ligadas, com restauração testada.
- Produção, homologação e desenvolvimento separados, com credenciais próprias.

## Conferência a mais
Há um modelo com Trivy, Checkov, CodeQL, OWASP ZAP e SBOM em `.securecode/modelos/ci-extra.yml`. Ofereça à pessoa os trabalhos que servem ao projeto. Quem copia para `.github/workflows/` é ela.

## Liberação e operação
- Uma pessoa aprova o merge e o deploy. Tenha a volta atrás testada, inclusive da mudança de banco.
- Depois do deploy, confira a função, os erros e os alertas. Falhou? Volte atrás primeiro, investigue depois.
- Todo incidente gera um teste que teria impedido o problema.
