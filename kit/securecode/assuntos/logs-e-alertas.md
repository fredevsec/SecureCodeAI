# Logs, alertas e detecção

Conferido em 31/12/2026, com OWASP Logging Cheat Sheet, OWASP Logging Vocabulary e OWASP Top 10:2025 (A09).

## Quando ler
Antes de criar log de segurança, trilha de auditoria, painel ou alerta. O que nunca entra no log está em `regras/dados.md`.

## Regras

### O que registrar
- Sucesso **e** falha de cada controle de segurança. Só a falha não mostra a invasão que deu certo ([Top 10 A09](https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/)).
- Registre no ponto da decisão, no servidor. O servidor web não sabe o dono do registro nem o motivo da recusa ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- Registre também: mudança de papel, uso de conta de emergência, exportação de dados, uso e troca de chave, mudança de configuração e parada do próprio log ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- Regra de negócio também: etapa pulada, limite forçado, ação sem sentido naquele contexto ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- Não exclua monitor, robô, auditor ou teste de invasão. Marque com um campo próprio ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).

### Formato
- Use nome fixo de evento, do vocabulário OWASP: `authn_login_fail`, `authn_token_reuse`, `authz_fail`, `authz_admin`, `sensitive_read`, `sys_monitor_disabled` ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Vocabulary_Cheat_Sheet.html)). Alerta por frase livre quebra quando alguém muda o texto.
- Campos: quando, onde, quem, o quê, resultado, motivo e um identificador que liga os eventos da mesma requisição ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)). Hora em UTC, com fuso.
- JSON por codificador da biblioteca, com limite de tamanho por campo. Texto livre permite forjar linha ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- A mensagem é constante e o dado vai em parâmetro. Juntar texto de fora no modelo troca os campos ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- Campo malformado: troque só ele e registre a falha. Não descarte o evento ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- Endereço IP: só aceite `X-Forwarded-For` vindo do seu proxy. Senão o atacante escolhe o IP do log.

### Proteger
- Mande para fora da máquina logo. Log só local some com a invasão ([Top 10 A09](https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/)).
- A aplicação escreve e não apaga. Se o destino é banco, use conta própria e restrita ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- Leitura do log também é registrada ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- Trilha de auditoria (prova de transação) fica separada do log de segurança, com proteção contra alteração ([Top 10 A09](https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/)).
- Falha do log comum não derruba o sistema nem vaza dado ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)). Já a trilha de dinheiro e permissão grava na mesma transação: sem trilha, sem operação.
- Prazo de guarda definido, para mais e para menos. Referência da CISA para sistema crítico: 1 ano, se possível ([CISA](https://www.cisa.gov/stopransomware/ransomware-guide)). Log com dado pessoal segue a finalidade.

### Alertar
- Cada alerta tem dono, gravidade, prazo e roteiro do que fazer. Sem roteiro, não pode ser tratado ([Top 10 A09](https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/)).
- Uma falha de validação é suspeita, não ataque. Alerte por repetição e contexto ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).
- Conte por conta, por IP e no total. Teste de uma senha em mil contas não estoura o limite por conta.
- Alarme falso demais esconde o real ([Top 10 A09](https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/)). Ajuste o limite com o histórico e registre a mudança.
- Plante uma isca: conta ou registro que ninguém usa. Qualquer acesso gera alerta quase sem erro ([Top 10 A09](https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/)). A isca não dá acesso a nada real.
- Bloqueio automático pode ser usado contra a vítima. Garanta que ele não tranque outros usuários ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)).

### Ponto de partida para alertas
Os números são do projeto. Meça uma semana antes de fixar.

| Sinal | Aja como |
|---|---|
| Isca usada, log parado, monitor desligado | Urgente |
| `authn_token_reuse` | Urgente: encerre as sessões da conta |
| Sucesso depois de muitas falhas | Alto |
| Muitos `authz_fail` do mesmo usuário em registros diferentes | Alto: busca por dado alheio |
| Papel de administrador dado fora do processo | Alto |
| Exportação muito acima do normal | Alto |

## Exemplo

```json
{"ts":"2026-12-31T14:03:22Z","evento":"authz_fail","app":"pedidos","versao":"1.8.2","req":"r-7f3a","usuario":"u_1029","objeto":"pedido:883","resultado":"negado","motivo":"outro_dono"}
```

## Teste de abuso
- Nome de usuário com quebra de linha e JSON falso: vira um evento só, com o texto escapado.
- Login com senha e token de teste: nenhum dos dois aparece em log, rastreamento ou relatório de erro.
- Campo de 1 MB: cortado, e o disco não enche.
- Destino do log fora do ar: a aplicação segue, guarda até o limite e o alerta de silêncio dispara.
- Conta da aplicação tenta apagar log: recusado.
- Ferramenta de varredura rodada em homologação: gera alerta. Se não gerou, a detecção falhou.
- `X-Forwarded-For` forjado: o log mostra o IP real.
- Alerta de teste de madrugada: alguém reconhece no prazo.

## Fontes
- [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- [OWASP Logging Vocabulary](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Vocabulary_Cheat_Sheet.html)
- [OWASP Top 10:2025 A09](https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/)
