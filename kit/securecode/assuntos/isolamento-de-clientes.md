# Isolamento entre empresas clientes

Conferido em 31/12/2026, com o guia multi-tenant da OWASP e a documentação do PostgreSQL 18.

## Quando ler
Antes de mexer em sistema que atende mais de uma empresa com a mesma base, cache, fila, busca ou armazenamento. A política RLS em si está em `guias/postgresql.md`.

## Regras

### De onde vem o tenant
- O tenant sai da sessão verificada, e a participação do usuário nele é conferida a cada pedido. Cabeçalho, subdomínio ou `empresa_id` do corpo só escolhem entre os tenants que o servidor já confirmou ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)).
- Trocar de empresa confere a participação de novo e grava o tenant novo na sessão. Papel é por empresa: administrador em A não é administrador em B.
- Sem tenant no contexto, a operação para com erro. Nunca vira consulta sem filtro ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)).
- Filtrar pelo tenant não basta. Dentro da empresa ainda vale a permissão da pessoa sobre aquele objeto ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html)).
- Identificador citado no corpo também é conferido. Em `POST /pedidos` com `cliente_id`, o cliente precisa ser do mesmo tenant.

### Banco
- Conecte a rota com papel sem `SUPERUSER` nem `BYPASSRLS`, porque os dois ignoram a política ([PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)).
- Grave o tenant na transação, com `set_config(..., true)`, em toda transação. Valor de sessão passa para o próximo pedido do pool ([PostgreSQL](https://www.postgresql.org/docs/current/functions-admin.html)).
- Chave única e chave estrangeira não passam pela RLS e revelam que o valor existe em outro tenant ([PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)). Use `UNIQUE (tenant_id, email)` e chave estrangeira composta com `tenant_id`.
- Filtro automático do ORM é reforço, não barreira: SQL cru e gravação podem escapar dele ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)).

### Cache, fila, busca e arquivo
- Chave de cache leva o tenant e tudo o que muda a resposta, como usuário e permissão. Autorize antes de ler o cache ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)).
- Mensagem de fila leva o tenant posto pelo produtor autenticado. O consumidor remonta o contexto, autoriza de novo e limpa no fim. Chave de idempotência e fila de erro também são por tenant ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)).
- Tarefa agendada percorre os tenants um a um, com uma transação para cada. Tarefa que cruza empresas usa identidade própria, permissão mínima e registro.
- Busca, contagem, sugestão e agregação levam o filtro de tenant montado no servidor. Um total geral já vaza.
- Busca vetorial: separe por coleção ou espaço de nomes, com o tenant em cada trecho, e aplique o filtro na consulta, não depois ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html)).
- Prefixo no nome do arquivo não autoriza ninguém. Confira tenant, objeto e operação antes de assinar a URL. Ao apagar, use o prefixo com a barra final, porque `tenants/acme` também pega `tenants/acme-west` ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)).
- WebSocket, exportação, relatório por e-mail e webhook de saída passam pela mesma conferência. O canal é escolhido pelo servidor.

### Operação
- Limite de uso por tenant, além do geral, em pedidos, fila, conexões e tarefas pesadas ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)).
- Acesso do suporte: tenant escolhido de forma explícita, motivo, prazo e registro. Nada de usuário que vê tudo.
- Saída de cliente: bloqueie operação nova, revogue sessões e chaves e só depois apague. Restaurar um tenant é feito em ambiente separado, copiando só o que é dele ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)).

## Exemplo
```sql
-- errado: o tenant veio do pedido e ficou preso na conexão
-- SELECT set_config('app.tenant', :tenant_do_corpo, false);
BEGIN;
SELECT set_config('app.tenant', :tenant_da_sessao, true);
SELECT id, total FROM pedido WHERE id = :id AND tenant_id = :tenant_da_sessao;
COMMIT;
```

## Teste de abuso
Crie as empresas A e B com dados parecidos e use o papel de banco da aplicação, não o de administrador.
- A lê, altera e apaga um registro de B pelo identificador: 404 e nada muda.
- A envia `tenant_id` de B no corpo, na URL e no cabeçalho: ignorado ou recusado.
- A cria pedido apontando para `cliente_id` de B: recusado.
- Pedido de A e depois de B na mesma conexão do pool: B só vê o que é de B.
- Consulta sem tenant definido: erro, nunca lista cheia.
- Mesma busca e mesma rota com cache, feitas por A e por B: respostas próprias.
- Mensagem na fila com tenant trocado: recusada e registrada.
- Usuário removido de A com tarefa pendente: a tarefa não roda com o acesso antigo.
- Tabela nova com `tenant_id` e sem RLS: o CI falha. Compare o esquema com `pg_class.relrowsecurity`, `relforcerowsecurity` e `pg_policies`.

## Fontes
- [OWASP Multi-Tenant Security](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)
- [OWASP IDOR Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html)
- [OWASP RAG Security](https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html)
- [PostgreSQL: segurança por linha](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
