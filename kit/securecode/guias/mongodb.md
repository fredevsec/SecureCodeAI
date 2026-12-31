# MongoDB

Conferido em 31/12/2026, para o servidor 8.0 a 9.0, o driver Node.js 8 e o Mongoose 8 e 9.

## Faça
- Aplique toda correção menor. Na linha 9.0, a 9.0.9 corrige queda remota antes do login. ([notas](https://www.mongodb.com/docs/manual/release-notes/9.0/), [avisos](https://www.mongodb.com/resources/products/alerts))
- Escreva `security.authorization: enabled` exatamente assim. Versão antiga ignora `Enabled` em silêncio e deixa o banco aberto. ([doc](https://www.mongodb.com/docs/manual/reference/configuration-options/))
- Desligue `security.javascriptEnabled` se não usa `$where`, `$function`, `$accumulator` nem `mapReduce`. O padrão é ligado. ([doc](https://www.mongodb.com/docs/manual/reference/configuration-options/))
- Mongoose: ligue `mongoose.set('sanitizeFilter', true)`, que vem desligado, e use 9.13.5, 8.24.14 ou mais nova da linha. Antes há vários desvios dessa proteção. ([doc](https://mongoosejs.com/docs/api/mongoose.html), [avisos](https://github.com/Automattic/mongoose/security/advisories))
- Mongoose: use `strictQuery: 'throw'`. Com `true`, o campo fora do esquema some do filtro, e um filtro que ficou vazio pega a coleção toda. ([doc](https://mongoosejs.com/docs/tutorials/query_casting.html))
- Passe `runValidators: true` em `updateOne` e `findOneAndUpdate`. Sem isso o Mongoose não valida a atualização. ([doc](https://mongoosejs.com/docs/validation.html))
- Garanta unicidade com índice único criado na migração. `unique: true` no esquema não valida nada, só ajuda a criar o índice. ([doc](https://mongoosejs.com/docs/validation.html))
- Ponha o valor esperado no próprio filtro da gravação e use `$inc`: `{ _id, saldo: { $gte: valor } }`. Depois confira `modifiedCount`. ([doc](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/))
- Use transação quando mais de um documento precisa mudar junto. `updateMany` só é atômico em cada documento. ([doc](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/))
- Ponha `$jsonSchema` também na coleção. Ele vale para script e serviço que não passam pelo Mongoose. ([doc](https://www.mongodb.com/docs/manual/core/schema-validation/))
- Em cluster fragmentado, crie um administrador em cada fragmento ou use `enableLocalhostAuthBypass: 0`. A exceção de localhost vale em cada um. ([doc](https://www.mongodb.com/docs/manual/core/localhost-exception/))

## Não faça
- Passar `req.body` ou `req.query` inteiro como filtro, atualização ou opções. O valor certo não basta: a chave também vem de fora. ([aviso](https://github.com/Automattic/mongoose/security/advisories/GHSA-25v4-hrwm-qj9f))
- Ligar `sanitizeFilter` só em `connect()` ou `createConnection()`. Antes de 9.11.4 e 8.24.7 a opção aparece ligada e não age. ([aviso](https://github.com/Automattic/mongoose/security/advisories/GHSA-gg4r-jv3p-qx3c))
- Aceitar pipeline de agregação do cliente. `$out` troca a coleção de destino inteira. ([doc](https://www.mongodb.com/docs/manual/reference/operator/aggregation/out/))
- Montar texto de `$where` ou `$function` com valor de fora. É JavaScript rodando no servidor do banco. ([doc](https://www.mongodb.com/docs/manual/faq/fundamentals/))
- Usar `$regex` com texto cru do usuário. Escape os sinais e prenda o começo com `^`, que é a forma que usa bem o índice. ([doc](https://www.mongodb.com/docs/manual/reference/operator/query/regex/))
- Contar com índice TTL para expirar sessão ou código na hora. A remoção atrasa, e campo que não é data nunca expira. Confira a validade na consulta. ([doc](https://www.mongodb.com/docs/manual/core/index-ttl/))
- Dar `dbAdmin` à aplicação. O papel permite pular a validação da coleção. ([doc](https://www.mongodb.com/docs/manual/core/schema-validation/bypass-document-validation/))
- Pôr `tlsAllowInvalidCertificates`, `tlsAllowInvalidHostnames` ou `tlsInsecure` na conexão. ([doc](https://www.mongodb.com/docs/manual/reference/connection-string-options/))

## Exemplo
```js
// errado: corpo {"codigo":{"$ne":null}} encontra o convite de outra pessoa
// const convite = await convites.findOne(req.body)
// if (!convite.usado) await convites.updateOne({ _id: convite._id }, { $set: { usado: true } })

export async function usarConvite(convites, corpo, usuarioId) {
  const codigo = corpo?.codigo
  if (typeof codigo !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(codigo)) return false
  const { modifiedCount } = await convites.updateOne(
    { codigo, usuarioId, usado: false, expiraEm: { $gt: new Date() } },
    { $set: { usado: true } },
  )
  return modifiedCount === 1
}
```
Dois pedidos ao mesmo tempo: só um recebe `true`.

## Muda entre versões
- 8.0: `{ campo: null }` deixa de achar valor `undefined`. Reveja filtro que usa isso como permissão. ([doc](https://www.mongodb.com/docs/manual/release-notes/8.0-compatibility/))
- 8.0: `$where`, `$function` e `$accumulator` ficam obsoletos, e LDAP também. ([doc](https://www.mongodb.com/docs/manual/release-notes/8.0-compatibility/))
- 9.0: JavaScript no servidor calcula hora local em UTC. O resultado muda sem erro. ([doc](https://www.mongodb.com/docs/manual/release-notes/9.0-compatibility/))
- 9.0: `authorization` com maiúscula errada impede o início, em vez de ser ignorado. Vale também desde 8.0.30. ([doc](https://www.mongodb.com/docs/manual/reference/configuration-options/))
- Mongoose 9: `pre()` não recebe `next()`, e atualização com lista de estágios é recusada sem `updatePipeline: true`. ([guia](https://mongoosejs.com/docs/migrating_to_9.html))

## Manual oficial
- [Lista de segurança](https://www.mongodb.com/docs/manual/administration/security-checklist/) e [injeção](https://www.mongodb.com/docs/manual/faq/fundamentals/)
- [Mudanças do driver Node.js](https://www.mongodb.com/docs/drivers/node/current/reference/upgrade/)
