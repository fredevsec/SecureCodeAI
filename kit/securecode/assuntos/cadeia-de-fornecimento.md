# Cadeia de fornecimento

Conferido em 31/12/2026, com NIST SSDF 1.1 (SP 800-218), OWASP SCVS 1.0, SLSA 1.2, CycloneDX 1.7, SPDX 3.0.1 e documentação do Sigstore.

## Quando ler
Antes de publicar pacote, imagem ou binário, e antes de criar SBOM, assinatura ou checagem de origem. Escolha de dependência e CI básico estão em `regras/entrega.md`.

## Regras

### Qual norma citar
- SSDF vigente é a 1.1. A 1.2 (SP 800-218r1) saiu como rascunho em dezembro de 2025, e não achei versão final. Não declare conformidade com ela ([NIST](https://csrc.nist.gov/pubs/sp/800/218/r1/ipd)).
- SLSA vigente é a 1.2, com duas trilhas: Build (L0 a L3) e Source (L1 a L4). "SLSA 3" sem trilha é ambíguo, e "SLSA 4" era da numeração antiga ([SLSA](https://slsa.dev/spec/v1.2/build-track-basics)).

### SSDF: os quatro grupos no código
([NIST](https://csrc.nist.gov/projects/ssdf))
- **PO, preparar:** papéis, ferramentas e critérios de liberação escritos no repositório.
- **PS, proteger:** branch protegida, artefato assinado e versão publicada guardada.
- **PW, produzir:** ameaças, revisão, análise e teste antes de liberar.
- **RV, responder:** canal para receber falha, prazo de correção e busca da causa raiz.

### SCVS: as seis famílias
- **[V1 Inventory](https://scvs.owasp.org/scvs/v1-inventory/):** conheça as diretas e as indiretas ao fim da construção. Leia do arquivo de trava, não do manifesto.
- **[V2 Software Bill of Materials](https://scvs.owasp.org/scvs/v2-software-bill-of-materials/):** SBOM com identificador único, data e inventário completo. Do nível 2 em diante, gerado de forma automática e assinado.
- **[V3 Build Environment](https://scvs.owasp.org/scvs/v3-build-environment/):** construção repetível, só de código versionado, com hash de cada componente.
- **[V4 Package Management](https://scvs.owasp.org/scvs/v4-package-management/):** o gerenciador confere a integridade, falha se o TLS falhar e não executa código do pacote.
- **[V5 Component Analysis](https://scvs.owasp.org/scvs/v5-component-analysis/):** busca automática de falha conhecida, versão solta, atraso e licença.
- **[V6 Pedigree and Provenance](https://scvs.owasp.org/scvs/v6-pedigree-and-provenance/):** componente alterado por você tem identificação própria, mudança documentada e a mesma análise do original.

### SBOM
- Gere na construção, a partir do artefato final. SBOM do repositório não vê o que a imagem base traz.
- Escolha pelo consumidor. CycloneDX usa `bom.json` ou `*.cdx.json` ([CycloneDX](https://cyclonedx.org/specification/overview/)). Em SPDX, confira se a ferramenta lê a linha 3.0 ou só a 2.3 ([SPDX](https://spdx.dev/use/specifications/)).
- Não sabe se a lista está completa? Declare isso. CycloneDX tem campo para completo, incompleto ou desconhecido ([CycloneDX](https://cyclonedx.org/specification/overview/)).
- Guarde o SBOM junto da versão e consulte as falhas de novo todo dia. A falha aparece depois da publicação.

### Assinatura e origem
- Assinar sem conferir não protege. O ganho só vem quando alguém verifica ([GitHub](https://docs.github.com/en/actions/concepts/security/artifact-attestations)).
- Prefira a assinatura sem chave fixa: o Sigstore liga uma identidade OIDC a um certificado curto e registra em log público ([Sigstore](https://docs.sigstore.dev/cosign/signing/overview/)). Na instância pública o log também é público, e nome interno pode vazar por ele.
- Ao verificar, exija a identidade **e** o emissor esperados ([Sigstore](https://docs.sigstore.dev/cosign/verifying/verify/)). Curinga amplo aceita a assinatura de qualquer um.
- Cosign abaixo de 3.1.3 (ou de 2.6.5 na linha 2) tem falha que burla a verificação, a GHSA-fx35-mq7g-6g98 ([versões](https://github.com/sigstore/cosign/releases)).
- Não use `--check-claims=false`: ele deixa de conferir o conteúdo assinado, inclusive o digest ([Sigstore](https://docs.sigstore.dev/cosign/verifying/verify/)).
- Confira a origem por digest, construtor, repositório e parâmetros. Parâmetro desconhecido reprova ([SLSA](https://slsa.dev/spec/v1.2/verifying-artifacts)).
- Atestado do GitHub sozinho equivale a Build L2. Para L3, construa em fluxo reutilizável isolado ([GitHub](https://docs.github.com/en/actions/concepts/security/artifact-attestations)).
- Em repositório privado, esse atestado pede GitHub Enterprise Cloud ([GitHub](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)).
- Origem comprovada não diz que o código é bom. Só liga o pacote à fonte e à construção ([npm](https://docs.npmjs.com/generating-provenance-statements/)).

### Publicar
- npm: use publicação confiável por OIDC, sem token fixo e sem cache na construção da versão ([npm](https://docs.npmjs.com/trusted-publishers/)). Com ela, a origem sai sem `--provenance`.
- Dê `id-token: write` só ao trabalho que publica, separado do que roda teste.
- GitHub: ligue as versões imutáveis. Monte o rascunho, anexe tudo e só então publique ([GitHub](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)).
- Docker: `mode=max` na origem expõe os argumentos de construção ([Docker](https://docs.docker.com/build/metadata/attestations/slsa-provenance/)).

## Exemplo

```bash
# Confere o repositório de origem do arquivo baixado
gh attestation verify ./app.tar.gz -R minha-org/meu-app

# Confere imagem por digest, com identidade exata
cosign verify "registro.example.com/app@${DIGEST}" \
  --certificate-identity="$IDENTIDADE_DO_FLUXO" \
  --certificate-oidc-issuer=https://token.actions.githubusercontent.com

# Confere assinaturas do registro npm
npm audit signatures
```

## Teste de abuso
- Um byte trocado no artefato: verificação falha e a implantação para.
- Artefato assinado por outro repositório ou fluxo: recusado, mesmo com assinatura válida.
- Artefato sem atestado: recusado, não só avisado.
- Tag movida para outra imagem: a implantação usa o digest e não muda.
- PR de fora tenta obter token OIDC de publicação: sem permissão.
- Dependência indireta nova: aparece no SBOM da versão.
- Falha nova em pacote antigo: a busca nos SBOMs guardados lista as versões atingidas.

## Fontes
- [SSDF 1.1](https://csrc.nist.gov/pubs/sp/800/218/final)
- [OWASP SCVS](https://scvs.owasp.org/)
- [SLSA 1.2](https://slsa.dev/spec/v1.2/)
- [CycloneDX](https://cyclonedx.org/specification/overview/) e [SPDX 3.0.1](https://spdx.github.io/spdx-spec/v3.0.1/)
- [Assinaturas do registro npm](https://docs.npmjs.com/verifying-registry-signatures/)
