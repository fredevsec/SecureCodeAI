# MySQL

Conferido em 31/12/2026, para a linha 9.7 (LTS) e a 26.10 (Innovation). Exemplos com `mysql2` 3.27.

## Faça
- Em produção, prefira a LTS. A linha Innovation só recebe correção até sair a próxima. ([doc](https://dev.mysql.com/doc/refman/9.7/en/mysql-releases.html))
- No Node.js, use `mysql2` 3.26.5 ou mais novo. Antes há injeção de SQL mesmo com `?` e resposta falsa aceita antes do TLS. ([avisos](https://github.com/sidorares/node-mysql2/security/advisories))
- Prefira `execute()` a `query()`. O `query()` monta o texto no cliente, e o `execute()` manda o valor separado. ([aviso](https://github.com/sidorares/node-mysql2/security/advisories/GHSA-jxvc-9hcf-fw42))
- Conecte com `--ssl-mode=VERIFY_IDENTITY` e `--ssl-ca`. O padrão `PREFERRED` aceita conexão sem cifra. ([doc](https://dev.mysql.com/doc/refman/9.7/en/connection-options.html))
- No `mysql2`, passe `ssl: { ca, verifyIdentity: true }`. O nome do servidor não é conferido por padrão. ([tipos](https://github.com/sidorares/node-mysql2/blob/master/typings/mysql/lib/Connection.d.ts))
- No servidor, ligue `require_secure_transport` para recusar cliente sem cifra. ([doc](https://dev.mysql.com/doc/refman/9.7/en/using-encrypted-connections.html))
- Mantenha `STRICT_TRANS_TABLES` no `sql_mode`. Sem ele, valor inválido é ajustado e gravado só com aviso. O cliente pode mudar o modo da própria sessão. ([doc](https://dev.mysql.com/doc/refman/9.7/en/sql-mode.html))
- Compare coluna de texto com texto. `WHERE token = 0` casa com todo valor que não começa por número, até no modo estrito. Confira o tipo antes de ligar o valor. ([doc](https://dev.mysql.com/doc/refman/9.7/en/type-conversion.html))
- Token, código e hash em coluna `utf8mb4_0900_bin` ou `VARBINARY`. A comparação padrão ignora maiúscula, e `utf8mb4_bin` ignora espaço no fim. ([doc](https://dev.mysql.com/doc/refman/9.7/en/charset-binary-collations.html))
- Ler para decidir pede `SELECT ... FOR UPDATE` dentro da transação. Com `autocommit` ligado e sem transação, a trava não segura nada. ([doc](https://dev.mysql.com/doc/refman/9.7/en/innodb-locking-reads.html))
- Em view e rotina, escreva `SQL SECURITY INVOKER`. O padrão roda com os direitos de quem criou. ([doc](https://dev.mysql.com/doc/refman/9.7/en/stored-objects-security.html))
- Isole cada empresa na consulta ou em banco próprio. Em `GRANT` por banco, escape o sublinhado (`loja\_a`), porque `_` é curinga e alcança outro banco. ([doc](https://dev.mysql.com/doc/refman/9.7/en/grant.html))

## Não faça
- Passar corpo do pedido em `SET ?`. Cada chave vira coluna, e entra `papel` ou `saldo`. Use `expand(corpo, ['nome'])` ou escreva as colunas. ([doc](https://sidorares.github.io/node-mysql2/docs/documentation/extras))
- Ligar `multipleStatements` no `mysql2`. ([tipos](https://github.com/sidorares/node-mysql2/blob/master/typings/mysql/lib/Connection.d.ts))
- Ligar `local_infile`. Um servidor falso pode pedir qualquer arquivo que o cliente lê. ([doc](https://dev.mysql.com/doc/refman/9.7/en/load-data-local-security.html))
- Dar `FILE`, `PROCESS` ou `SUPER` à aplicação. `FILE` lê e grava arquivo no servidor. ([doc](https://dev.mysql.com/doc/refman/9.7/en/privileges-provided.html))
- Usar `INSERT IGNORE` para evitar duplicado. Ele também rebaixa outros erros a aviso, mesmo no modo estrito. ([doc](https://dev.mysql.com/doc/refman/9.7/en/sql-mode.html))
- Pôr `CREATE`, `ALTER`, `TRUNCATE` ou `GRANT` no meio da transação. Eles confirmam o que veio antes, e o `ROLLBACK` não desfaz. ([doc](https://dev.mysql.com/doc/refman/9.7/en/implicit-commit.html))
- Confiar no `SELECT` comum em `REPEATABLE READ` para prever o `UPDATE`. A leitura usa uma foto antiga, e a gravação age no dado atual. ([doc](https://dev.mysql.com/doc/refman/9.7/en/innodb-consistent-read.html))

## Exemplo
```js
// errado: lê, decide e grava em passos soltos, com o corpo inteiro no SET
// const [[conta]] = await pool.query('SELECT saldo FROM conta WHERE id = ?', [corpo.id])
// if (conta.saldo >= corpo.valor) await pool.query('UPDATE conta SET ? WHERE id = ?', [corpo, corpo.id])

export async function debitar(pool, usuarioId, corpo) {
  const { contaId, centavos } = corpo
  if (!Number.isSafeInteger(contaId) || !Number.isSafeInteger(centavos) || centavos <= 0) return false
  const [r] = await pool.execute(
    'UPDATE conta SET saldo = saldo - ? WHERE id = ? AND usuario_id = ? AND saldo >= ?',
    [centavos, contaId, usuarioId, centavos],
  )
  return r.affectedRows === 1
}
```

## Muda entre versões
- 9.0: `mysql_native_password` sai do servidor. Passe as contas para `caching_sha2_password` antes de atualizar. ([notas](https://dev.mysql.com/doc/relnotes/mysql/9.0/en/news-9-0-0.html))
- Depois da 9.7, a versão segue o calendário (26.7, 26.10). Da 8.4 vá para a 9.7, sem pular LTS. ([notas](https://dev.mysql.com/doc/relnotes/mysql/26.7/en/news-26-7-0.html), [doc](https://dev.mysql.com/doc/refman/9.7/en/mysql-releases.html))
- 26.7: `CUBE`, `EXTERNAL`, `QUALIFY` e `TABLESAMPLE` viram palavras reservadas. Chegam `tls_kex` e `force_pqc`, para troca de chave pós-quântica. ([notas](https://dev.mysql.com/doc/relnotes/mysql/26.7/en/news-26-7-0.html))

## Manual oficial
- [Privilégios](https://dev.mysql.com/doc/refman/9.7/en/privileges-provided.html) e [login](https://dev.mysql.com/doc/refman/9.7/en/caching-sha2-pluggable-authentication.html)
- [Novidades da 26.10](https://dev.mysql.com/doc/refman/26.10/en/mysql-nutshell.html)
