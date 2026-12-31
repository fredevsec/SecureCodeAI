# CIS Benchmarks

Conferido em 31/12/2026, com a lista oficial da data: Docker 1.9.1, Kubernetes 2.1.0, AWS Foundations 7.1.0, Azure Foundations 7.0.0 e Google Cloud Foundation 5.0.1.

## Quando ler
Antes de endurecer ou auditar servidor Linux, Docker, Kubernetes ou conta de nuvem. Este arquivo não traz as recomendações do CIS: baixe o PDF oficial.

## Regras

### Licença
- O PDF gratuito é CC BY-NC-SA 4.0: uso não comercial, com a mesma licença. Não copie texto, tabela ou comando dele para repositório, produto ou relatório vendido. ([termos](https://www.cisecurity.org/terms-of-use-for-non-member-cis-products))
- No código e no relatório, cite só produto, versão e número do item, e descreva a correção com suas palavras. A licença aberta da ferramenta não libera o texto do CIS.

### Como aplicar
- Escolha o documento pelo produto e pela versão exata em uso. Versão diferente dá alarme falso e buraco. ([lista](https://www.cisecurity.org/cis-benchmarks))
- Comece pelo nível 1. O nível 2 é para ambiente de risco alto e pode quebrar função. Aplique primeiro em teste. ([perguntas](https://www.cisecurity.org/cis-benchmarks/cis-benchmarks-faq))
- Ordem: medir, guardar o resultado, corrigir por código (Ansible, Terraform, imagem base), medir de novo. Correção feita à mão some na próxima máquina.
- Não use correção automática direto em produção. Ela pode cortar SSH, rede ou serviço. Tenha outro acesso e a volta pronta.
- Item que não se aplica vira exceção escrita, com motivo, dono e prazo. Nota de 100% não é meta.
- Ferramenta atrasa em relação ao documento. Registre a versão do CIS que ela mede, não só "passou no CIS".

### Servidor Linux
- Ubuntu: o `usg` audita e aplica os perfis do CIS. Exige assinatura Ubuntu Pro, e a tabela oficial vai até a 24.04. ([USG](https://documentation.ubuntu.com/security/compliance/usg/))
- Outras distribuições: OpenSCAP com o conteúdo do ComplianceAsCode, que gera verificação e playbook Ansible. ([projeto](https://github.com/ComplianceAsCode/content))
- Escolha o perfil de servidor, não o de estação de trabalho.

### Docker
- `docker-bench-security` confere máquina e contêineres, mas segue o CIS 1.6.0, atrás do 1.9.1 atual. Confira a diferença à mão. ([projeto](https://github.com/docker/docker-bench-security))
- A imagem pronta dele está desatualizada, segundo o próprio projeto. Baixe o código em commit fixo e leia antes: ele roda com muito privilégio na máquina. ([projeto](https://github.com/docker/docker-bench-security))
- Imagem no CI: `trivy image --compliance docker-cis-1.6.0`. O recurso é experimental. ([Trivy](https://github.com/aquasecurity/trivy/blob/main/docs/guide/target/container_image.md))

### Kubernetes
- O `kube-bench` escolhe os testes pela versão do cluster. Na 0.17.0, o mapa oficial vai até o Kubernetes 1.35. Em versão mais nova, informe `--benchmark` e anote a diferença. ([mapa](https://github.com/aquasecurity/kube-bench/blob/main/docs/platforms.md))
- Em cluster gerenciado (EKS, GKE, AKS), ele não vê o plano de controle, só os nós. "Sem falha" ali não cobre tudo. ([execução](https://github.com/aquasecurity/kube-bench/blob/main/docs/running.md))
- Em cluster gerenciado, use o documento do CIS daquele serviço, não o genérico. O Google recomenda o do GKE. ([GKE](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/cis-benchmarks))
- O `kube-bench` precisa ver processos e pastas da máquina. Rode como tarefa única, com imagem fixada, e apague depois. ([execução](https://github.com/aquasecurity/kube-bench/blob/main/docs/running.md))

### Nuvem
- AWS: o Security Hub mede o CIS AWS Foundations, mas a versão mais nova que ele aceita é a 5.0.0. ([AWS](https://docs.aws.amazon.com/securityhub/latest/userguide/cis-aws-foundations-benchmark.html))
- AWS, Azure e Google Cloud: o Prowler liga cada verificação ao item do CIS. Use credencial só de leitura e temporária. ([Prowler](https://docs.prowler.com/user-guide/compliance/tutorials/compliance))
- O relatório mostra os pontos fracos da conta. Guarde em local privado, nunca como artefato público do CI.

## Exemplo
```sh
# só medem, não mudam a configuração
sudo usg audit cis_level1_server
# cis-2.0: só Kubernetes 1.34 e 1.35. Troque conforme o seu cluster
kube-bench run --targets node --benchmark cis-2.0
trivy image --compliance docker-cis-1.6.0 "$IMAGEM"
```

## Teste de abuso
- Subir de propósito, em teste, um contêiner privilegiado. Esperado: a ferramenta acusa.
- Mudar à mão uma opção já corrigida. Esperado: a próxima medição acusa e a automação corrige.
- Rodar com versão de Kubernetes fora do mapa. Esperado: o CI falha, em vez de passar sem testar.
- Reiniciar a máquina endurecida. Esperado: serviço, acesso e registro voltam.

## Fontes
- [CIS Benchmarks](https://www.cisecurity.org/cis-benchmarks)
- [Docker](https://www.cisecurity.org/benchmark/docker) e [Kubernetes](https://www.cisecurity.org/benchmark/kubernetes)
