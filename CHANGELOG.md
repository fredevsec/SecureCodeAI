# O que mudou

## 0.2.0 (ainda sem etiqueta)

**Pode reprovar projeto que passava:** `versoes.mjs` agora confere também as dependências indiretas do arquivo de trava. Use `--so-diretas` para o comportamento antigo.

- Conferência das indiretas na OSV, com a versão limpa e o comando para achar quem as trouxe. Trava em formato desconhecido deixa a conferência incompleta.
- Leitura da trava 13 do pnpm e das categorias extras do Pipenv.
- 24 guias novos de tecnologia. São 49 ao todo.
- 20 assuntos e padrões em `.securecode/assuntos/`.
- Modelo opcional de CI com Trivy, Checkov, CodeQL, OWASP ZAP e SBOM.
- Corrigido o alarme falso de `aria-invalid={!!erro}` em React, confundido com HTML sem limpeza do Blade.
- Guia de contribuição, versões e README em inglês.

## 0.1.0 (26/12/2026)

Primeira versão pública: instruções, travas, skills, 25 guias, ASVS 5.0.0 em português, fluxo de dados com Opengrep, verificador de versões e fluxo do GitHub.
