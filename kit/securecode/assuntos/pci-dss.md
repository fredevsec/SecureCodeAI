# PCI DSS

Conferido em 31/12/2026, com o PCI DSS 4.0.1, de junho de 2024, única versão ativa que encontrei.

## Quando ler
Só se o sistema recebe, transmite ou guarda dado de cartão, ou se a sua página mostra o formulário de pagamento de um provedor. Este resumo ajuda no código. Quem define a sua obrigação é o adquirente ou a bandeira.

## Regras

### Reduzir o escopo primeiro
- Melhor desenho: o cliente digita o cartão na página do provedor, por redirecionamento. O seu servidor só recebe um token e o resultado.
- Formulário do provedor em `iframe` ainda deixa a sua página no escopo dos scripts. ([FAQ 1588](https://www.pcisecuritystandards.org/faqs/1588/))
- Usar provedor não zera a obrigação. Servidor que só redireciona para o pagamento também pode afetar a segurança e entra no escopo. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
- Cartão que passa pela sua API, mesmo sem gravar, põe API, rede, log e quem administra tudo isso no escopo. Não crie essa rota.
- Revise o escopo todo ano e a cada mudança grande, com o caminho do dado desenhado (12.5.2). ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))

### Dado de cartão no código
- Código de segurança, trilha e PIN nunca ficam guardados depois da autorização, nem cifrados (3.3.1). Vale para log, fila, rastreio de erro e cópia de memória. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
- Na tela, no máximo o BIN e os 4 últimos dígitos (3.4.1). ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
- Número guardado fica ilegível em todo lugar, até em cópia e log (3.5.1). Hash simples não serve: precisa de chave (3.5.1.1). Não guarde hash e número truncado sem controle, porque juntos ajudam a remontar o cartão. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
- Número de cartão não vai por e-mail ou chat sem cifra forte (4.2.2). Atendimento que pede foto do cartão já descumpre. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
- Teste usa só o cartão de teste do provedor. Cartão real fora de produção é proibido, salvo ambiente protegido como o de produção (6.5.5). ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))

### Scripts da página de pagamento
- Todo script tem autorização, garantia de integridade e lugar em um inventário com o motivo (6.4.3). Gerenciador de tags, chat e métrica contam. Tire o que o pagamento não usa. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
- Um mecanismo compara, ao menos toda semana, os cabeçalhos de segurança e os scripts como chegam ao navegador, e avisa se mudarem (11.6.1). Conferir só o arquivo no servidor não basta. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
- No SAQ A com `iframe`, a loja confirma que o site resiste a ataque por script: aplica essas técnicas ou obtém a confirmação do provedor. Redirecionamento não entra nesse critério. ([FAQ 1588](https://www.pcisecuritystandards.org/faqs/1588/))
- CSP e `integrity` ajudam, mas script que muda sozinho quebra o `integrity`. Nesse caso, hospede uma versão fixa ou tire da página.

### Os 12 requisitos, em resumo
1. Controle de rede em volta do ambiente de cartão. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
2. Configuração segura, sem conta e senha de fábrica. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
3. Proteção do dado guardado, e guardar o mínimo. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
4. Cifra forte ao transmitir por rede pública. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
5. Defesa contra programa malicioso e phishing. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
6. Desenvolvimento seguro, correções em dia e proteção da aplicação pública (6.4.2). ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
7. Acesso só para quem precisa. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
8. Identidade única e segundo fator para entrar no ambiente de cartão (8.4.2). ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
9. Controle do acesso físico, incluindo as maquininhas. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
10. Registro e revisão dos acessos, guardados por 12 meses, com 3 à mão (10.5.1). ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
11. Testes regulares: varredura externa a cada 3 meses por empresa aprovada (11.3.2) e teste de invasão. ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))
12. Política, fornecedores e plano de incidente. Tenha por escrito o que cabe a você e ao provedor (12.8.5). ([norma](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf))

### Limites do agente
- Não declare o sistema "em conformidade com o PCI". Isso depende de avaliação formal.
- Achou número de cartão em log ou banco? Não copie nem mostre. Informe o local e siga `incidente.md`.

## Teste de abuso
- Pagar com o cartão de teste e procurar o número em banco, log, fila e rastreio de erro. Esperado: nada além dos 4 últimos.
- Enviar o número de teste em campo de observação. Esperado: recusado ou mascarado antes de gravar.
- Acrescentar um script na página de pagamento em homologação. Esperado: bloqueio pela CSP e alerta.
- Retirar a CSP em homologação. Esperado: alerta do mecanismo do 11.6.1.
- Mudar o valor no navegador. Esperado: o servidor usa o próprio valor.

## Fontes
- [Biblioteca oficial](https://www.pcisecuritystandards.org/document_library/), onde se baixa a norma aceitando os termos
- [Cópia da 4.0.1 lida aqui](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf), hospedada por uma universidade
- [Anúncio da 4.0.1](https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1)
- [Guia sobre 6.4.3 e 11.6.1](https://blog.pcisecuritystandards.org/new-information-supplement-payment-page-security-and-preventing-e-skimming)
