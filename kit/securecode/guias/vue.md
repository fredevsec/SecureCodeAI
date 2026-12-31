# Vue e Nuxt

Conferido em 31/12/2026, para as linhas Vue 3.5, Vue Router 5 e Nuxt 4.7.

## Faça
- Use Vue 3.5.46 ou mais novo em SSR. Antes, nome de atributo vindo de fora derruba o servidor. ([aviso](https://github.com/vuejs/core/security/advisories/GHSA-4vq7-jqv7-j374))
- Use Nuxt 4.7.0 ou mais novo. O 3 acabou e não recebe as correções de desvio de rota. ([aviso](https://github.com/nuxt/nuxt/security/advisories/GHSA-vrh2-cfcx-c3fg))
- Confira login e dono dentro de cada handler de `server/api`. Caminho com `//` já pulou conferência feita por prefixo em `server/middleware`. ([aviso](https://github.com/nuxt/nuxt/security/advisories/GHSA-r99w-jh2x-3mg9))
- Estado em SSR: crie app, router e store a cada pedido. Variável no topo do módulo passa o dado de um usuário a outro. ([doc](https://vuejs.org/guide/scaling-up/ssr.html))
- No Nuxt, use `useState` dentro de função: `const useX = () => useState('x')`. Nunca `export const x = ref()`. ([doc](https://nuxt.com/docs/4.x/getting-started/state-management))
- SSR próprio com Pinia: grave o estado na página com `devalue`, que escapa o que é perigoso em `<script>`. ([doc](https://pinia.vuejs.org/ssr/))
- Segredo no `runtimeConfig`: deixe `''` no `nuxt.config` e preencha com `NUXT_...`. Valor lido de `process.env` ali fica gravado no pacote do servidor. ([doc](https://nuxt.com/docs/4.x/guide/going-further/runtime-config))
- Cookie de sessão nasce no servidor, com `httpOnly`, `secure` e `sameSite` escritos. No `useCookie`, os dois primeiros são `false` por padrão. ([doc](https://nuxt.com/docs/4.x/api/composables/use-cookie))
- Entrada do handler: `readValidatedBody`, `getValidatedQuery` e `getValidatedRouterParams` com esquema. ([doc](https://nuxt.com/docs/4.x/directory-structure/server))
- Devolva da API só os campos da tela. O resultado de `useFetch` vai no HTML. `pick` tira o campo da página, não da resposta da API. ([doc](https://nuxt.com/docs/4.x/getting-started/data-fetching))
- Na tela, observe `route.params` com `watch`. De `/usuarios/1` para `/usuarios/2` o componente é reusado e mostra o dado anterior. ([doc](https://router.vuejs.org/guide/essentials/dynamic-matching.html))
- Estilo vindo do usuário: objeto com propriedades escolhidas, nunca o texto inteiro em `:style`. Ele cobre botão e engana o clique. ([doc](https://vuejs.org/guide/best-practices/security))

## Não faça
- Usar texto de fora em `template` ou montar o Vue sobre HTML do servidor que contém texto de usuário. `{{ }}` ali é executado como código. ([doc](https://vuejs.org/guide/best-practices/security))
- `v-html` ou `innerHTML` com conteúdo de usuário. ([doc](https://vuejs.org/api/built-in-directives.html))
- `v-bind="objeto"` com chaves vindas de fora. A chave vira nome de atributo. ([aviso](https://github.com/vuejs/core/security/advisories/GHSA-g2v6-rqmx-r4w6))
- Proteger página só com `routeRules` (`redirect`, `appMiddleware`). O `_payload.json` da mesma página já escapou da regra. ([aviso](https://github.com/nuxt/nuxt/security/advisories/GHSA-jxc9-w3j6-pwp2))
- `cache`, `swr` ou `isr` em página com dado do usuário. O dado de um já foi entregue a outro. ([aviso](https://github.com/nuxt/nuxt/security/advisories/GHSA-wm8w-6qjm-cv43))
- `useRequestFetch` para endereço de terceiro. Ele repassa `cookie` e `authorization`. ([doc](https://nuxt.com/docs/4.x/api/composables/use-request-fetch))
- `navigateTo(destino, { external: true })` com destino vindo da URL. Sem essa opção, endereço externo dá erro. ([doc](https://nuxt.com/docs/4.x/api/utils/navigate-to))
- Pôr detalhe interno em `createError`. `message` e `data` chegam ao navegador. ([aviso](https://github.com/nuxt/nuxt/security/advisories/GHSA-96x6-fvhx-49hg))

## Exemplo
```ts
// errado: server/middleware/admin.ts confere só o começo do caminho
// if (event.path.startsWith('/admin')) exigirLogin(event)

// server/api/pedidos/[id].get.ts
import { z } from 'zod'

const Parametros = z.object({ id: z.uuid() })

export default defineEventHandler(async (event) => {
  const usuario = await exigirUsuario(event) // lança 401 sem sessão válida
  const { id } = await getValidatedRouterParams(event, Parametros.parse)
  const pedido = await buscarPedido({ id, usuarioId: usuario.id })
  if (!pedido) throw createError({ statusCode: 404 })
  return { id: pedido.id, situacao: pedido.situacao }
})
```
`exigirUsuario` e `buscarPedido` são do projeto, em `server/utils`.

## Muda entre versões
- Vue Router 5: sem quebra para quem vem do 4. Em guarda, prefira `return false` ou a rota de destino. O `next()` está de saída. ([guia](https://router.vuejs.org/guide/migration/v4-to-v5.html), [doc](https://router.vuejs.org/guide/advanced/navigation-guards.html))
- Nuxt 4.6.4: erro comum lançado na renderização deixa de mostrar a mensagem ao cliente. Antes, ia inteira. ([aviso](https://github.com/nuxt/nuxt/security/advisories/GHSA-96x6-fvhx-49hg))
- Nuxt 4.7: `useSession` de `nuxt/server` usa `NUXT_APP_SECRET`. O de importação automática é do h3 e não lê a mesma sessão. ([doc](https://nuxt.com/docs/4.x/guide/going-further/server-imports))

## Manual oficial
- Segurança do Vue: https://vuejs.org/guide/best-practices/security
- Avisos do Nuxt: https://github.com/nuxt/nuxt/security/advisories
- Atualização do Nuxt: https://nuxt.com/docs/4.x/getting-started/upgrade
