# Pagamentos

Conferido em 31/12/2026, com API Pix 2.11.0, Manual de Padrões para Iniciação do Pix 2.11.0 e Regulamento do Pix (Resolução BCB 1, com mudanças de 2026).

## Quando ler
Antes de criar cobrança, receber aviso de pagamento, mexer em saldo, devolver dinheiro ou conciliar. Assinatura de webhook, centavos e cartão estão em `regras/api.md` e `regras/dados.md`.

## Regras

### Cobrança Pix
- Crie com `PUT /cob/{txid}` e grave o `txid` antes de chamar. Repetir esse PUT é seguro. `POST /cob` não é idempotente e pode criar cobrança que você não acha depois ([Manual, 6.2](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)).
- O `txid` da API tem de 26 a 35 letras e números e é único por CPF ou CNPJ do recebedor ([API Pix](https://github.com/bacen/pix-api)). Não ponha dado pessoal nele.
- QR Code estático pode repetir `txid`, e o PSP não impede. A conferência fica toda com você ([Manual, 5.3.2](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)). Para pedido com valor, use cobrança dinâmica.
- A conexão com o PSP usa OAuth com TLS mútuo, e o token fica preso ao certificado ([Manual, 3.1](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)). O certificado é segredo: cofre, alerta de vencimento e escopo mínimo. Serviço que só cobra não recebe `pix.write`.

### Aviso de pagamento
- O aviso do Pix chega por canal com TLS mútuo ([Manual, 3.1](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)). Exija o certificado do PSP. A API Pix não define assinatura do corpo.
- Trate o aviso como sinal. Consulte a cobrança no PSP e confira valor, `txid`, chave recebedora e situação antes de liberar ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Third_Party_Payment_Gateway_Integration_Cheat_Sheet.html)).
- Um aviso pode trazer vários Pix e também o resultado de devolução. Só Pix com `txid` é avisado ([API Pix](https://github.com/bacen/pix-api)). Percorra a lista toda e trate cada item em separado.
- Grave o aviso antes de responder 200 e processe em fila. A chave do crédito é o `endToEndId`. A da devolução é `endToEndId`, `id` da devolução e `status` juntos: só com o primeiro, ela seria descartada como repetida. Aviso repetido e fora de ordem é normal ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html)).
- Página de retorno e comprovante enviado pelo cliente não provam pagamento ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Third_Party_Payment_Gateway_Integration_Cheat_Sheet.html)).
- Pagamento a menor, a maior, em dobro ou depois do prazo vai para tratamento próprio. Não libere nem descarte em silêncio.

### Idempotência e corrida
- Chave de idempotência é por cliente e operação, com índice único, gravada na mesma transação do efeito. Mesma chave com corpo diferente responde 422, e com a primeira ainda em curso responde 409 ([rascunho do IETF](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)).
- Tempo esgotado não é falha. Marque como incerto, consulte pelo mesmo identificador e só então repita. Nunca gere identificador novo para tentar de novo.
- Saldo muda em um só `UPDATE` com condição, e zero linhas alteradas é recusa. Se precisar ler antes, use `SELECT ... FOR UPDATE` ([PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html)).
- Em `SERIALIZABLE`, prepare a repetição da transação inteira ([PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html)). Chamada ao PSP fica fora dela.
- Guarde lançamentos que só se somam, com crédito e débito. Correção é lançamento novo, nunca edição.

### Devolução e MED
- `PUT /pix/{e2eid}/devolucao/{id}`: gere e grave o `id` antes. A soma não passa do valor original e o prazo é de 90 dias, contados da liquidação do Pix original ([API Pix](https://github.com/bacen/pix-api)). Reserve o valor no seu lado antes de chamar.
- Devolução pedida não é devolução feita: espere `DEVOLVIDO` e trate `NAO_REALIZADO` ([API Pix](https://github.com/bacen/pix-api)).
- No Mecanismo Especial de Devolução (MED), quem inicia é o PSP. Vale para fundada suspeita de fraude, falha operacional e casos do Pix Automático (art. 41-B, III), não para desacordo comercial ([Regulamento, arts. 41-B e 41-C](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)).
- Desde 1/7/2026, o bloqueio na conta do recebedor é completado com o dinheiro que entrar depois, até o valor pedido ou o fim da análise ([art. 41-D](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). Separe saldo disponível de bloqueado.
- Aceite `MED_FRAUDE`, `MED_OPERACIONAL` e `MED_PIX_AUTOMATICO` (em desuso) em `natureza` ([API Pix](https://github.com/bacen/pix-api)). Valor desconhecido vai para revisão, nunca é descartado. Devolução já feita pelo PSP é lançada mesmo sem saldo: a trava `saldo >= valor` vale para saque. Devolução que você não pediu baixa o saldo, suspende a entrega e avisa uma pessoa.

### Conciliação
- Todo dia, compare seus lançamentos com os Pix e devoluções do PSP, por `endToEndId`, valor e situação. O aviso pode falhar, a consulta não depende dele.
- Diferença abre pendência com dono. Ajuste manual pede duas pessoas e registro.

## Exemplo
```sql
-- errado: dois saques ao mesmo tempo leem o mesmo saldo
-- SELECT saldo FROM conta WHERE id = :id;
UPDATE conta SET saldo = saldo - :valor
WHERE id = :id AND tenant_id = :tenant AND :valor > 0 AND saldo >= :valor;
```

## Teste de abuso
- Mesmo aviso 10 vezes em paralelo: um crédito.
- Aviso de crédito e depois de devolução do mesmo Pix: os dois são processados.
- Aviso sem o certificado do PSP: recusado.
- Aviso de valor menor que o pedido: não libera.
- Dois saques do saldo inteiro ao mesmo tempo: um passa.
- Valor zero ou negativo: recusado.
- Mesma chave de idempotência com outro valor: 422.
- Duas devoluções parciais que somam mais que o Pix: a segunda é recusada.
- PSP sem resposta depois de receber o pedido: uma só operação no fim.
- Aviso perdido: a conciliação acha e corrige.

## Fontes
- [API Pix](https://github.com/bacen/pix-api) e [Manual de Padrões](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)
- [Resolução BCB 1](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)
