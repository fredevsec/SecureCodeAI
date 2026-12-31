# Java com Spring

Conferido em 31/12/2026, para Spring Boot 4.2, Spring Security 7.2 e Java 17 ou mais novo.

## Faça
- Use Boot 4.2.1, 4.1.4 ou 4.0.11, ou mais nova da mesma linha. Em 17/12/2026 saíram avisos para Framework, Security e LDAP. ([avisos](https://spring.io/security/))
- Termine as regras com `anyRequest().denyAll()` ou `.authenticated()`. A ordem conta: regra específica antes da geral. ([doc](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html))
- Anote `@EnableMethodSecurity`. Sem ela, `@PreAuthorize` não faz nada, e o Boot não liga sozinho. Método sem anotação fica aberto. ([doc](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html))
- Várias `SecurityFilterChain`: só a primeira que casa com a URL roda. Ordene com `@Order` e deixe uma final para o resto. ([doc](https://docs.spring.io/spring-security/reference/servlet/architecture.html))
- API com JWT: além de `issuer-uri`, defina `audiences`. O `issuer-uri` só confere quem emitiu, não para quem. ([doc](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html))
- Entrada em `record` próprio, nunca na entidade JPA. Com `@ModelAttribute`, todo setter público pode ser preenchido de fora. ([doc](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/modelattrib-method-args.html))
- Ligue `spring.jackson.deserialization.fail-on-unknown-properties=true`. No Jackson 3 o padrão é ignorar campo desconhecido. ([doc](https://github.com/FasterXML/jackson/blob/main/jackson3/MIGRATING_TO_JACKSON_3.md))
- Ponha `@Valid` no `@RequestBody` e em cada objeto interno. Trate `MethodArgumentNotValidException` e `HandlerMethodValidationException`. ([doc](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html))
- `@Transactional` com exceção verificada: use `rollbackFor` ou `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`. O padrão confirma a transação. ([doc](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html))
- Senha com `new DelegatingPasswordEncoder("argon2", Map.of("argon2", new Argon2PasswordEncoder(16, 32, 1, 19456, 2), "bcrypt", new BCryptPasswordEncoder()))`. O `bcrypt` fica só para ler hash antigo: o codificador pronto, de `PasswordEncoderFactories`, grava nele. Argon2 pede o Bouncy Castle. ([doc](https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html))
- Chamada para fora: `RestClient` com `spring.http.clients.connect-timeout`, `read-timeout` e `redirects=dont-follow`. URL do usuário pede também `InetAddressFilter.externalAddresses()`. ([doc](https://docs.spring.io/spring-boot/reference/io/rest-client.html))
- Actuator: exponha só `health` e proteja o resto com `EndpointRequest.toAnyEndpoint()`. Ao criar sua `SecurityFilterChain`, a proteção automática sai. ([doc](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html))
- Ligue o CORS no `HttpSecurity`, para ele rodar antes do login. A requisição prévia do navegador não leva cookie. ([doc](https://docs.spring.io/spring-security/reference/servlet/integrations/cors.html))

## Não faça
- Chamar método `@Transactional`, `@PreAuthorize` ou `@Async` pela própria classe (`this.pagar()`): não passa pelo proxy, e a anotação é ignorada. ([doc](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html))
- Repetir na `@PreAuthorize` do método só a regra extra: a do método substitui a da classe, não soma. ([doc](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html))
- `@PostAuthorize` em método que grava: a recusa vem depois da mudança. Leia e autorize antes. ([doc](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html))
- `csrf.disable()` em aplicação com cookie. Para página única, use `csrf.spa()`. Só desligue se nenhum navegador usa a API. ([doc](https://docs.spring.io/spring-security/reference/features/exploits/csrf.html))
- `web.ignoring()` para liberar rota: ela sai do filtro inteiro. Prefira `permitAll()`. ([doc](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html))
- Avaliar SpEL com texto de fora: pode executar código. O `SimpleEvaluationContext` reduz o alcance, mas a própria documentação não o trata como garantia. ([doc](https://docs.spring.io/spring-framework/reference/core/expressions/evaluation.html))
- Passar ordenação do cliente em `JpaSort.unsafe`. O `Sort` comum recusa função. ([doc](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html))
- `spring.h2.console.enabled=true` em produção. ([doc](https://docs.spring.io/spring-boot/reference/data/sql.html))
- Contar com o usuário e a senha gerados no log: são só para desenvolvimento. ([doc](https://docs.spring.io/spring-boot/reference/web/spring-security.html))

## Exemplo
```java
// errado: entidade como entrada, sem validação e sem conferir o dono
// @PutMapping("/pedidos/{id}")
// Pedido editar(@RequestBody Pedido pedido) { return repo.save(pedido); }
record NotaEntrada(@NotBlank @Size(max = 500) String nota) {}

@RestController
class PedidoController {
    private final PedidoRepository repo;

    PedidoController(PedidoRepository repo) { this.repo = repo; }

    @PutMapping("/pedidos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void editar(@PathVariable long id, @Valid @RequestBody NotaEntrada dados,
                @AuthenticationPrincipal Jwt jwt) {
        if (repo.mudarNota(id, jwt.getSubject(), dados.nota()) != 1) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }
}

interface PedidoRepository extends JpaRepository<Pedido, Long> {
    @Transactional
    @Modifying
    @Query("update Pedido p set p.nota = :nota where p.id = :id and p.dono = :dono")
    int mudarNota(@Param("id") long id, @Param("dono") String dono, @Param("nota") String nota);
}
```

## Muda entre versões
- Security 7: saíram `authorizeRequests`, `.and()`, `AntPathRequestMatcher` e `MvcRequestMatcher`. ([doc](https://docs.spring.io/spring-security/reference/7.0/whats-new.html))
- Boot 4.0: Jackson 3, com pacote `tools.jackson`. ([guia](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide))
- Boot 4.2: `RestTemplate` obsoleto e `server.forward-headers-strategy` vira `server.request.header.forwarded.strategy`. ([notas](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes))

## Manual oficial
- Segurança: https://docs.spring.io/spring-security/reference/servlet/index.html
- Avisos: https://spring.io/security/
