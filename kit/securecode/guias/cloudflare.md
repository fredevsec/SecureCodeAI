# Cloudflare

Conferido em 31/12/2026, para o serviço na data (Workers, WAF, Access e proteção da origem).

## Faça
### Origem
- Prefira o Tunnel e feche a entrada pública do servidor. Com a origem aberta, quem descobre o IP passa por fora do WAF. ([doc](https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/))
- Sem Tunnel, use Authenticated Origin Pulls por zona ou por hostname, com certificado seu. Exija e confira esse certificado no servidor. ([doc](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/))
- Use o modo Full (strict). O modo Full cifra, mas não confere o certificado da origem. ([doc](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/))
- Leia o IP do visitante em `CF-Connecting-IP`, e só depois de autenticar a conexão com a origem. ([doc](https://developers.cloudflare.com/fundamentals/reference/http-headers/))

### Access
- Confira na origem o JWT de `Cf-Access-Jwt-Assertion`: assinatura, `iss` da sua equipe, `aud` da aplicação e validade. ([doc](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/))
- Escolha a chave pelo `kid`. As chaves giram, e a fixa no código para de funcionar. ([doc](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/))
- No Worker, use `ctx.access` e recuse quando vier `undefined`. Ele não atravessa service binding nem chega a Worker com Static Assets. Nesses casos, valide o JWT de `Cf-Access-Jwt-Assertion`, sem tirar a conferência. ([doc](https://developers.cloudflare.com/workers/configuration/cloudflare-access/))

### Workers
- Escreva `"workers_dev": false` e `"preview_urls": false`, ou proteja os dois com Access. São endereços públicos fora do seu domínio, e a URL de versão usa os recursos de produção. ([workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/), [versões](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/))
- Guarde segredo com `wrangler secret put` e declare o nome em `secrets.required`. Ponha `.dev.vars*` e `.env*` no `.gitignore`. ([doc](https://developers.cloudflare.com/workers/configuration/secrets/))
- Chame outro Worker por service binding, sem URL pública. ([doc](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/))
- Ponha a rota do Worker que faz segurança em "fail closed". Em "fail open", ao estourar a cota diária do plano gratuito, o pedido segue sem passar por ele. ([doc](https://developers.cloudflare.com/workers/platform/limits/#daily-requests))
- Confira o token do Turnstile no servidor, pela API Siteverify, com `hostname` e `action`. O widget sozinho não protege. ([doc](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/))

## Não faça
- Liberar só as faixas de IP da Cloudflare e dar a origem por protegida. Outros clientes usam os mesmos IPs. O certificado global do Origin Pulls também é compartilhado. ([doc](https://developers.cloudflare.com/fundamentals/reference/http-headers/#trust-visitor-ip-headers))
- Política Bypass para integração. Ela desliga o Access e não registra o pedido. Use Service Auth. ([doc](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/))
- Regra Skip ampla no WAF. Ela pode pular limite de taxa e regras gerenciadas. Restrinja caminho e origem. ([doc](https://developers.cloudflare.com/waf/feature-interoperability/))
- Limite de taxa como trava exata de saldo, cupom ou senha. A contagem é por local e atrasa, no WAF e no binding. ([WAF](https://developers.cloudflare.com/waf/rate-limiting-rules/request-rate/), [binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/))
- Usuário ou pedido em variável global do Worker. A mesma instância atende outras pessoas. ([doc](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/))
- `passThroughOnException()` em Worker que autoriza. No erro, o pedido vai direto à origem. ([doc](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/))
- Deixar `r2.dev` ligado em bucket com domínio próprio. Ele contorna o WAF e o Access. ([doc](https://developers.cloudflare.com/r2/buckets/public-buckets/))
- Servir arquivo privado sem `Cache-Control: private`. PDF e imagem entram no cache pela extensão, e o cache não separa por permissão. ([doc](https://developers.cloudflare.com/r2/buckets/public-buckets/#access-control))

## Exemplo
```js
// errado: let usuario; no topo do arquivo, compartilhado entre pedidos
export default {
  async fetch(request, env, ctx) {
    // errado: confiar em request.headers.get('Cf-Access-Authenticated-User-Email')
    if (!ctx.access) return new Response('Acesso negado', { status: 403 });
    const identidade = await ctx.access.getIdentity();
    if (!identidade?.email) return new Response('Acesso negado', { status: 403 });

    const { success } = await env.LIMITE.limit({ key: identidade.email });
    if (!success) return new Response('Muitos pedidos', { status: 429 });

    const { results } = await env.DB
      .prepare('SELECT id, titulo FROM notas WHERE dono = ?')
      .bind(identidade.email)
      .all();
    return Response.json(results, { headers: { 'Cache-Control': 'private, no-store' } });
  },
};
```

## Muda entre versões
- O comportamento do Worker segue a `compatibility_date`. Atualize com teste, porque ela liga mudanças do ambiente. ([doc](https://developers.cloudflare.com/workers/configuration/compatibility-dates/))
- Sem `global_fetch_strictly_public`, o `fetch()` para a própria zona vai direto à origem e pula WAF, Access e outros Workers. ([doc](https://developers.cloudflare.com/workers/configuration/compatibility-flags/))
- As antigas "preview URLs" agora se chamam Version URLs, mas o campo ainda é `preview_urls`. Omitir o campo não muda o que já está ligado. ([doc](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/))
- `cloudflared` 2026.10.0 sabe normalizar a URL antes de escolher a regra, mas isso vem desligado. Se o túnel valida o Access por caminho, atualize e ligue com `TUNNEL_DISABLE_PATH_NORMALIZATION=false` em cada réplica. Versões lançadas a partir de 25/01/2027 devem ligar por padrão. ([aviso](https://developers.cloudflare.com/changelog/post/2026-10-22-cloudflared-path-normalization/))

## Manual oficial
- [Boas práticas de Workers](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
- [Proteger a origem](https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/)
- [Políticas do Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/)
