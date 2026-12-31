# Fraude e robôs

Conferido em 31/12/2026, com a lista OWASP Automated Threats (OAT-001 a OAT-021) e os guias da OWASP sobre robôs e uso de senha vazada.

## Quando ler
Antes de criar cadastro, login, cupom, bônus, indicação, checkout, saque, estoque limitado ou envio de SMS.

## Regras

### Como montar a defesa
- Escolha antes quais itens da lista atingem cada rota. Login, busca e checkout pedem defesas diferentes ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html)).
- Dois limites separados: por conta e por origem. Um só, com chave `ip:usuario`, deixa a mesma origem tentar contas sem fim ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html)).
- Contador é compartilhado entre instâncias e a janela desliza. Janela fixa deixa passar uma rajada na virada ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html)).
- Impressão do aparelho é sinal, não identidade: imita-se e repete-se. Guarde resumida e por pouco tempo ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html)). Vale a LGPD.
- Desafio do Turnstile é conferido no servidor, com `hostname` e `action`. Vale 5 minutos e uma vez só ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html)). Serviço de desafio fora do ar não pode liberar tudo.
- Resposta em graus: observar, pedir confirmação, atrasar, segurar para revisão, recusar. Quem é barrado por engano tem caminho para uma pessoa resolver.
- A decisão fica no servidor e grava regra, versão e sinais. A resposta ao cliente não conta qual regra pegou ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html)).

### Cadastro em série
- Bônus, saque e envio em massa só depois de contato confirmado ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html)).
- SMS e e-mail custam: limite por número, por faixa de números, por origem e gasto por dia, com corte automático.
- Bônus é único por pessoa no banco, com índice, e fica bloqueado até a condição ser cumprida.

### Roubo de conta
- Segundo fator é a defesa mais forte contra senha vazada em outro site ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html)). Passkey em `login-moderno.md`.
- Senha certa com segundo fator errado avisa a pessoa. Senha errada não, para não virar ruído ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html)).
- Olhe o conjunto: muitas contas com um erro cada não disparam limite por conta. Alerte pela taxa de erro geral ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html)).
- Depois de trocar senha, e-mail, telefone ou aparelho, segure saque e novo destino por um tempo e avise pelo contato antigo.

### Teste de cartão
- Sinal: salto de recusas e valores baixos, muitas vezes ao salvar cartão, sem compra ([Stripe](https://docs.stripe.com/risk/fraud/card-testing)). Proteja as duas rotas.
- Filtro só por IP não resolve ([Stripe](https://docs.stripe.com/risk/fraud/card-testing)). Some sessão, aparelho, conta e total da loja.
- Devolva recusa genérica, sem o motivo do banco. Estorne o que passou, para evitar contestação ([Stripe](https://docs.stripe.com/risk/fraud/card-testing)).

## Lista OWASP Automated Threats

Nomes oficiais da [lista da OWASP](https://owasp.org/projects/automated-threats-to-web-applications). A defesa de cada item é nossa.

- OAT-001 Carding: limite recusas por sessão, aparelho e BIN, não só por IP. Vale também para salvar cartão.
- OAT-002 Token Cracking: cupom e vale com código longo e sorteado. Conte erros por conta e no total.
- OAT-003 Ad Fraud: conte clique e indicação no servidor, sem repetição, e pague depois de conferir.
- OAT-004 Fingerprinting: não revele versão em cabeçalho nem em erro.
- OAT-005 Scalping: limite por pessoa, endereço e meio de pagamento. Fila ou sorteio em estoque raro.
- OAT-006 Expediting: tempo mínimo entre etapas, medido no servidor, e etapa fora de ordem recusada.
- OAT-007 Credential Cracking: um limite por conta e outro por origem, separados.
- OAT-008 Credential Stuffing: segundo fator, senha vazada recusada e alerta de muitas contas com poucos erros cada.
- OAT-009 CAPTCHA Defeat: desafio conferido no servidor, de uso único, e nunca como única defesa.
- OAT-010 Card Cracking: poucos erros de validade ou código por cartão, com a mesma resposta para todos.
- OAT-011 Scraping: cota por conta, paginação com teto e campos só do que a tela usa.
- OAT-012 Cashing Out: espera e nova autenticação para sacar ou trocar destino. Primeira retirada com teto.
- OAT-013 Sniping: prorrogue o prazo no lance final ou use lance fechado.
- OAT-014 Vulnerability Scanning: alerte para muitos 404 e 400 da mesma origem.
- OAT-015 Denial of Service: teto de custo por pedido e por conta, com recusa cedo.
- OAT-016 Skewing: voto, nota e visita com uma conta por ação e peso menor para conta nova.
- OAT-017 Spamming: conta nova publica com atraso ou revisão. Limite links e mensagens.
- OAT-018 Footprinting: mesma resposta para o que não existe e o que é proibido. Sem documentação aberta.
- OAT-019 Account Creation: conta só ganha função e bônus após confirmar contato. Limite por origem e aparelho.
- OAT-020 Account Aggregation: acesso de terceiro por OAuth com escopo, nunca com a senha da pessoa.
- OAT-021 Denial of Inventory: reserva com prazo curto, teto por pessoa e devolução automática ao estoque.

## Teste de abuso
Só em ambiente próprio, com contas e cartões de teste do provedor.
- 50 contas com um erro cada, da mesma origem: o limite por origem age.
- Uma conta com erros de muitas origens: o limite por conta age, e a pessoa ainda consegue recuperar o acesso.
- Desafio usado duas vezes ou de outra ação: recusado.
- Mesmo cupom em 20 pedidos paralelos: um uso.
- Reserva abandonada: o estoque volta no prazo.
- Troca de telefone e saque em seguida: segurado.
- 20 cartões de teste recusados na mesma sessão: rota pausada e alerta.

## Fontes
- [OWASP Automated Threats](https://owasp.org/projects/automated-threats-to-web-applications)
- [OWASP: robôs](https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html) e [senha vazada](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html)
- [Stripe: teste de cartão](https://docs.stripe.com/risk/fraud/card-testing)
