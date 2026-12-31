# Svelte e SvelteKit

Conferido em 31/12/2026, para Svelte 5.64 e SvelteKit 3.7.

## Faça
- Use `svelte` 5.59.2 e `@sveltejs/kit` 3.4.1 ou mais novos. Parte das falhas de novembro de 2026 atinge o SvelteKit 2 e só tem correção na linha 3. ([avisos](https://github.com/sveltejs/kit/security/advisories))
- Atualize também o adaptador. `@sveltejs/adapter-node` 6 cai com certos redirecionamentos antes da 6.0.6. ([avisos](https://github.com/sveltejs/kit/security/advisories))
- Feche tudo por padrão no `handle` de `hooks.server.js`, com lista de rotas públicas. ([doc](https://svelte.dev/docs/kit/auth))
- Compare `event.route.id`, não `event.url.pathname`: `/%61dmin` passa por `startsWith('/admin')`. ([doc](https://svelte.dev/docs/kit/auth))
- Repita a conferência de login e de dono em cada `load` de `+page.server.js`, action e `+server.js`, com uma função comum que usa `getRequestEvent`. ([doc](https://svelte.dev/docs/kit/load))
- Função remota (`query`, `form`, `command`) é endereço público: confira a permissão dentro dela e passe um esquema para o argumento. ([doc](https://svelte.dev/docs/kit/remote-functions))
- No `load` do servidor, devolva só os campos da tela. O retorno inteiro é serializado e enviado ao navegador. ([doc](https://svelte.dev/docs/kit/load))
- Segredo em `$app/env/private`, declarado em `src/env.ts` com `schema`. Módulo com segredo leva `server` no nome ou fica em pasta `server`. ([doc](https://svelte.dev/docs/kit/server-only-modules))
- Ligue a CSP na opção `csp` do plugin, com `mode: 'auto'`. Ele põe nonce na página dinâmica e hash na pré-renderizada. ([doc](https://svelte.dev/docs/kit/@sveltejs-kit-vite))
- Atrás de proxy, defina `paths.origin` ou `ORIGIN`. Sem isso, a origem usada contra CSRF vem do cabeçalho `Host`. ([doc](https://svelte.dev/docs/kit/adapter-node))
- IP do cliente: `ADDRESS_HEADER` e `XFF_DEPTH` com o número real de proxies confiáveis. ([doc](https://svelte.dev/docs/kit/adapter-node))
- Promessa devolvida sem `await` no `load` precisa de `catch`. Se falhar antes da renderização, pode derrubar o servidor. ([doc](https://svelte.dev/docs/kit/load))
- Campo de senha em `form` remoto começa com `_`, como `_password`. Assim o valor não volta na página quando a validação falha. ([doc](https://svelte.dev/docs/kit/remote-functions))

## Não faça
- Pôr a conferência de login só no `+layout.server.js`: ele não roda em toda navegação, e o `load` da página roda em paralelo. ([doc](https://svelte.dev/docs/kit/load))
- Guardar dado de usuário em variável de módulo, store global ou `$state` exportado no servidor: todos os visitantes compartilham. Use `locals`, o retorno do `load` ou contexto. ([doc](https://svelte.dev/docs/kit/state-management))
- `{@html texto}` com dado de fora: o Svelte não limpa nada. ([doc](https://svelte.dev/docs/svelte/@html))
- Espalhar objeto de fora em elemento, como `<div {...dados}>`: quem controla a chave cria um evento. Passe só atributos conhecidos. ([aviso](https://github.com/sveltejs/svelte/security/advisories/GHSA-p965-6jxv-r66x))
- `trustedOrigins: ['*']`: desliga a defesa contra CSRF. Ela também não roda em desenvolvimento, então teste com a versão compilada. ([doc](https://svelte.dev/docs/kit/@sveltejs-kit-vite))
- Decidir permissão em função remota por `url`, `route` ou `params`: eles descrevem a página que chamou, e o cliente pode mentir. ([doc](https://svelte.dev/docs/kit/remote-functions))
- `query('unchecked', ...)`: o tipo do TypeScript não confere nada em execução. ([doc](https://svelte.dev/docs/kit/remote-functions))
- `prerender` em página ou função com dado privado: vira arquivo público e não passa pelo `handle`. ([doc](https://svelte.dev/docs/kit/auth))
- `event.fetch` para subdomínio que não é seu: o cookie vai junto. ([doc](https://svelte.dev/docs/kit/hooks))

## Exemplo
```js
// src/routes/pedidos/[id]/+page.server.js
import { error } from '@sveltejs/kit';
import { exigirLogin } from '#lib/server/auth.js';
import { buscarPedido } from '#lib/server/pedidos.js';

// errado: confia no layout, não confere o dono e envia a linha inteira do banco
// export const load = ({ params }) => db.pedido(params.id);
export async function load({ params }) {
	const usuario = exigirLogin();
	const pedido = await buscarPedido({ id: params.id, usuarioId: usuario.id });
	if (!pedido) error(404, 'Pedido não encontrado');
	return { pedido: { id: pedido.id, status: pedido.status } };
}
```

## Muda entre versões
Tudo abaixo é do SvelteKit 3. ([migração](https://svelte.dev/docs/kit/migrating-to-sveltekit-3))
- A configuração sai de `svelte.config.js` e vai para o plugin em `vite.config.js`. Leve junto `csp` e `csrf`.
- `csrf.checkOrigin` saiu. Origem externa entra em `csrf.trustedOrigins`.
- `$env/*` está obsoleto. Use `$app/env/private` e `$app/env/public`.
- `handleError` recebe todos os erros, inclusive os criados com `error()`. `handleValidationError` saiu.
- Cookie sem `path` vale para o site todo.
- Funções remotas ainda são experimentais. ([doc](https://svelte.dev/docs/kit/remote-functions))

## Manual oficial
- SvelteKit: https://svelte.dev/docs/kit
- Avisos do Svelte: https://github.com/sveltejs/svelte/security/advisories
