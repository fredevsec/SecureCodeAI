# Angular

Conferido em 31/12/2026, para as linhas 21 (LTS) e 22.

## Faça
- Use `@angular/core` 22.3.4 ou 21.2.28, e `@angular/ssr` 22.3.2 ou 21.2.34, ou mais novos. Da 20 para trás o suporte acabou. ([avisos](https://github.com/angular/angular/security/advisories), [SSR](https://github.com/angular/angular-cli/security/advisories), [suporte](https://angular.dev/reference/releases))
- SSR: preencha `security.allowedHosts` com os domínios exatos. `*` abre caminho para SSRF pelo cabeçalho `Host`. ([doc](https://angular.dev/best-practices/security))
- SSR: ligue `trustProxyHeaders` só atrás de proxy que reescreve esses cabeçalhos. O padrão descarta `Forwarded` e `X-Forwarded-*`. ([doc](https://angular.dev/best-practices/security))
- SSR: valor por pedido vem de `useFactory`. O de `useValue` fica no processo e serve a todos os usuários. ([doc](https://angular.dev/guide/ssr))
- CSRF: o `HttpClient` só faz a metade do cliente. O servidor grava o cookie `XSRF-TOKEN` e confere `X-XSRF-TOKEN` em cada gravação. ([doc](https://angular.dev/best-practices/security))
- Interceptor roda em toda chamada. Antes de juntar o token, compare `new URL(req.url, document.baseURI).origin` com a origem da sua API. ([doc](https://angular.dev/guide/http/interceptors))
- CSP com nonce novo por resposta, em `ngCspNonce`. Em SSR, use o atributo, porque o `CSP_NONCE` não alcança os scripts postos na compilação. ([doc](https://angular.dev/best-practices/security))
- Site estático: use `security.autoCsp`, que calcula hash dos scripts. Não vale com SSR e não cobre estilo nem `frame-ancestors`. ([doc](https://angular.dev/best-practices/security))
- Ligue Trusted Types: `trusted-types angular; require-trusted-types-for 'script'`. Some `angular#bundler` se carrega módulo sob demanda. ([doc](https://angular.dev/best-practices/security))
- Fora do template, limpe com `DomSanitizer.sanitize()` e o `SecurityContext` certo. Ele não limpa valor já marcado como confiável. ([doc](https://angular.dev/best-practices/security))
- Valide a resposta com `parse` no `httpResource`. O tipo genérico não confere nada em execução. ([doc](https://angular.dev/guide/http/http-resource))
- Em `resource`, passe `abortSignal` ao `fetch`, para cancelar a busca anterior quando o parâmetro muda. ([doc](https://angular.dev/guide/signals/resource))

## Não faça
- `bypassSecurityTrust...` com valor recebido. Valide um pedaço pequeno, monte o endereço com base fixa e só então marque. ([doc](https://angular.dev/best-practices/security))
- Contar com guarda de rota como permissão. Ela roda no navegador, e o usuário pode mudar o código. ([doc](https://angular.dev/guide/routing/route-guards))
- Esperar que `canMatch` com `false` bloqueie. O roteador tenta a próxima rota que casa. ([doc](https://angular.dev/guide/routing/route-guards))
- Usar `ElementRef.nativeElement.innerHTML` ou `document` direto. A limpeza do Angular não passa por ali. ([doc](https://angular.dev/best-practices/security))
- Montar template com texto de usuário, no servidor ou com o compilador JIT. Template é código. Em produção, só AOT. ([doc](https://angular.dev/best-practices/security))
- Ligar `[(innerHTML)]`, `[(href)]` ou `[(src)]` em elemento nativo. Versão antiga não limpava nessa forma. ([aviso](https://github.com/angular/angular/security/advisories/GHSA-58w9-8g37-x9v5))
- Ligar `includeRequestsWithAuthHeaders` no cache de transferência com dado pessoal. A resposta vai no HTML. ([doc](https://angular.dev/guide/ssr))
- Gravar com `httpResource`. Ele dispara sozinho e cancela o pedido pendente. Use `HttpClient`. ([doc](https://angular.dev/guide/http/http-resource))

## Exemplo
```ts
import { Component, computed, inject, input } from '@angular/core'
import { DomSanitizer } from '@angular/platform-browser'

// errado: marca como confiável o endereço que o usuário digitou
// url = this.limpador.bypassSecurityTrustResourceUrl(this.enderecoDoUsuario)

@Component({
  selector: 'app-video',
  template: `
    @if (url(); as endereco) {
      <iframe [src]="endereco" title="Vídeo"></iframe>
    }
  `,
})
export class Video {
  private readonly limpador = inject(DomSanitizer)
  readonly id = input.required<string>()
  readonly url = computed(() =>
    /^[A-Za-z0-9_-]{11}$/.test(this.id())
      ? this.limpador.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${this.id()}`)
      : null,
  )
}
```

## Muda entre versões
- 22: componente sem `changeDetection` passa a `OnPush`. Alterar objeto por dentro pode deixar a tela com permissão ou saldo velho. Use signal. ([mudanças](https://github.com/angular/angular/blob/main/CHANGELOG.md))
- 22: `paramsInheritanceStrategy` vira `always`. A rota filha herda `id` do pai: confira qual `id` a tela usa. ([mudanças](https://github.com/angular/angular/blob/main/CHANGELOG.md))
- 22: `HttpClient` usa `fetch` por padrão. Progresso de envio pede `withXhr()`. ([mudanças](https://github.com/angular/angular/blob/main/CHANGELOG.md))
- 22: exige TypeScript 6.0, e `ComponentFactoryResolver` sai. ([mudanças](https://github.com/angular/angular/blob/main/CHANGELOG.md))

## Manual oficial
- Segurança: https://angular.dev/best-practices/security
- SSR: https://angular.dev/guide/ssr
- Avisos: https://github.com/angular/angular/security/advisories
