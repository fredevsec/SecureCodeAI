# C# com .NET

Conferido em 31/12/2026, para .NET 10 e 11, com ASP.NET Core e EF Core.

## Faça
- Use 11.0.1 ou 10.0.16, ou mais nova da mesma linha. As anteriores têm falhas que derrubam o serviço. .NET 8 e 9 acabaram em 10/11/2026. ([avisos](https://github.com/dotnet/aspnetcore/security/advisories), [suporte](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core))
- Exija login em tudo com `SetFallbackPolicy`. O padrão é nulo: rota sem `[Authorize]` fica aberta. ([doc](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/policies?view=aspnetcore-10.0))
- Dono do registro: `[Authorize]` roda antes de carregar o dado. Filtre na consulta ou chame `IAuthorizationService.AuthorizeAsync` com o objeto. ([doc](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/resource-based?view=aspnetcore-10.0))
- Respeite a ordem `UseCors`, `UseAuthentication`, `UseAuthorization`. ([doc](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/?view=aspnetcore-11.0))
- Minimal API: chame `AddValidation()`. Sem ele, `[Required]` e `[Range]` não são conferidos. ([doc](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/validation?view=aspnetcore-11.0))
- Recuse campo desconhecido com `UnmappedMemberHandling = Disallow`. O padrão ignora, e `AddValidation` não muda isso. ([doc](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/missing-members))
- Entrada em `record` próprio, nunca na entidade do EF. `[Bind]` não vale para JSON e apaga campo na edição. ([doc](https://learn.microsoft.com/en-us/aspnet/core/mvc/models/model-binding?view=aspnetcore-10.0))
- JWT: defina `Authority` e `Audience`, e deixe a validação ligada. A API recebe token de acesso, nunca o ID token. ([doc](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/configure-jwt-bearer-authentication?view=aspnetcore-10.0))
- Atrás de proxy: cadastre `KnownProxies` ou `KnownIPNetworks`. Por padrão só o próprio computador é confiável. ([doc](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/proxy-load-balancer?view=aspnetcore-11.0))
- Várias instâncias: guarde as chaves do Data Protection em local comum e cifrado, com `SetApplicationName`. Elas protegem o cookie de login. ([doc](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/overview?view=aspnetcore-10.0))
- Edição concorrente: `[Timestamp]` ou `IsRowVersion()`, tratando `DbUpdateConcurrencyException`. ([doc](https://learn.microsoft.com/en-us/ef/core/saving/concurrency))
- `ExecuteUpdate` e `ExecuteDelete`: confira o número de linhas. Eles gravam na hora, sem transação comum e sem controle de concorrência. ([doc](https://learn.microsoft.com/en-us/ef/core/saving/execute-insert-update-delete))
- `HttpClient`: use `IHttpClientFactory` ou um fixo com `PooledConnectionLifetime`. Um novo por chamada esgota as portas. ([doc](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines))
- `Regex` em texto de fora: passe tempo máximo ou `RegexOptions.NonBacktracking`. O padrão não tem limite. ([doc](https://learn.microsoft.com/en-us/dotnet/standard/base-types/best-practices-regex))

## Não faça
- Contar com o CSRF automático em API JSON com cookie: ele confere `Sec-Fetch-Site`, mas só barra rota que lê formulário. ([doc](https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery?view=aspnetcore-11.0))
- `FromSqlRaw` com texto interpolado. Use `FromSql($"...")`, que vira parâmetro. Nome de coluna vem de lista fixa. ([doc](https://learn.microsoft.com/en-us/ef/core/querying/sql-queries))
- `IgnoreQueryFilters()` sem nome: desliga também o filtro por empresa. No EF 10 ou mais novo, dê nome aos filtros e desligue só um. ([doc](https://learn.microsoft.com/en-us/ef/core/querying/filters))
- `Path.Combine(pasta, nome)` com nome de fora: caminho absoluto descarta a pasta. Gere o nome no servidor. ([doc](https://learn.microsoft.com/en-us/dotnet/api/system.io.path.combine))
- `Redirect(returnUrl)` com valor de fora. Use `LocalRedirect`. ([doc](https://learn.microsoft.com/en-us/aspnet/core/security/preventing-open-redirects?view=aspnetcore-10.0))
- `async void`: quem chama não captura a exceção, e ela pode derrubar o processo. Devolva `Task`. ([doc](https://learn.microsoft.com/en-us/dotnet/csharp/asynchronous-programming/async-return-types))
- `.Result` e `.Wait()` em requisição: esgotam as threads. ([doc](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/best-practices?view=aspnetcore-11.0))
- Usar o mesmo `DbContext` em tarefas paralelas. ([doc](https://learn.microsoft.com/en-us/ef/core/dbcontext-configuration/))
- `EnableSensitiveDataLogging()` em produção: põe os valores no log. ([doc](https://learn.microsoft.com/en-us/ef/core/logging-events-diagnostics/extensions-logging))

## Exemplo
```csharp
// errado: entidade como entrada, sem conferir o dono
// app.MapPut("/pedidos/{id}", async (Pedido p, Loja db) => { db.Update(p); await db.SaveChangesAsync(); });
builder.Services.AddValidation();
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow);
builder.Services.AddAuthorizationBuilder().SetFallbackPolicy(
    new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

app.MapPut("/pedidos/{id:long}", async (
    long id, NotaEntrada dados, ClaimsPrincipal usuario, Loja db, CancellationToken ct) =>
{
    var dono = usuario.FindFirstValue("sub");
    if (dono is null) return Results.Unauthorized();
    var linhas = await db.Pedidos
        .Where(p => p.Id == id && p.DonoId == dono)
        .ExecuteUpdateAsync(s => s.SetProperty(p => p.Nota, dados.Nota), ct);
    return linhas == 1 ? Results.NoContent() : Results.NotFound();
});

public record NotaEntrada([Required, StringLength(500)] string Nota);
```
Para `sub` chegar com esse nome, use `MapInboundClaims = false` no JWT.

## Muda entre versões
- 9: `BinaryFormatter` sempre lança exceção. ([doc](https://learn.microsoft.com/en-us/dotnet/standard/serialization/binaryformatter-security-guide))
- 10: API com cookie responde 401 e 403, sem redirecionar. `KnownNetworks` vira `KnownIPNetworks`. ([mudanças](https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/10/overview?view=aspnetcore-10.0))

## Manual oficial
- Segurança: https://learn.microsoft.com/en-us/aspnet/core/security/?view=aspnetcore-11.0
- EF Core: https://learn.microsoft.com/en-us/ef/core/
