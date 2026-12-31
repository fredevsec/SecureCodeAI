# PHP com Laravel

Conferido em 31/12/2026, para Laravel 13 e PHP 8.3 a 8.6.

## Faça
- Use Laravel 13.46.0 ou mais nova, ou 12.77.0 na linha 12, que só recebe correção até 24/02/2027. Antes há troca do domínio no link de recuperação de senha. ([aviso](https://github.com/laravel/framework/security/advisories/GHSA-mgcq-m6gm-6rf9))
- Grave só `$request->validated()` ou `safe()`, nunca `$request->all()`. ([doc](https://laravel.com/php/docs/13.x/validation))
- Campo lista: declare as chaves, `'endereco' => ['array:rua,cep']`. Com `array` puro, chave não validada também volta em `validated()`. ([doc](https://laravel.com/php/docs/13.x/validation))
- Proteja o modelo com `Fillable` (lista do que pode). A lista do que não pode, `$guarded`, já foi furada com nome escrito de outro jeito. ([aviso](https://github.com/laravel/framework/security/advisories/GHSA-6pxv-c29g-cc5h))
- Chame `Gate::authorize('update', $pedido)` em cada ação. Receber o modelo pela rota só busca o registro, não confere o dono. Na política, `Response::denyAsNotFound()` responde 404. ([doc](https://laravel.com/php/docs/13.x/authorization))
- Rota aninhada `/users/{user}/posts/{post}`: acrescente `scopeBindings()`, para o filho ser buscado dentro do pai. ([doc](https://laravel.com/php/docs/13.x/routing))
- Login manual: `$request->session()->regenerate()` logo após `Auth::attempt`. ([doc](https://laravel.com/php/docs/13.x/authentication))
- Token do Sanctum: defina `expiration` e as habilidades. O padrão nunca expira. ([doc](https://laravel.com/php/docs/13.x/sanctum))
- Trabalho na fila dentro de transação: `afterCommit()` ou `after_commit` ligado. Sem isso, ele roda antes de o dado existir. ([doc](https://laravel.com/php/docs/13.x/queues))
- Saldo e estoque: `lockForUpdate()` dentro de `DB::transaction`. ([doc](https://laravel.com/php/docs/13.x/queries))
- Fixe `trustHosts` ou o domínio no servidor web. Por padrão, o cabeçalho `Host` entra nas URLs geradas. ([doc](https://laravel.com/php/docs/13.x/requests))
- Upload: nome com `hashName()` e extensão com `extension()`. Os métodos `getClientOriginal*` devolvem o que o cliente mandou. ([doc](https://laravel.com/php/docs/13.x/filesystem))
- Comando do sistema: passe lista, `new Process(['programa', '--', $caminho])`, com caminho absoluto e nome gerado pelo servidor. Texto único passa pelo shell, e nome começado por `-` vira opção. ([doc](https://symfony.com/doc/current/components/process.html))
- Recuse campo desconhecido com `#[FailOnUnknownFields]` no `FormRequest`. Sem ele, o campo a mais só é descartado. ([doc](https://laravel.com/php/docs/13.x/validation))
- Compare com `===` e use `in_array($x, $lista, true)`. Sem o `true`, a comparação é frouxa. ([doc](https://www.php.net/manual/en/function.in-array.php))

## Não faça
- Guard `token` antigo com versão abaixo de 13.29.0 ou 12.68.0: em MySQL e MariaDB, dava para entrar como outro usuário. ([aviso](https://github.com/laravel/framework/security/advisories/GHSA-f9x3-7vq9-cph6))
- Passar entrada como segundo argumento de `whereRelation`, `wherePivot` ou `whereNot` sem o operador: `!=` virava operador. Escreva `'='` e garanta que é texto. ([aviso](https://github.com/laravel/framework/security/advisories/GHSA-4829-mfp9-g3rr))
- Nome de coluna vindo do cliente em `orderBy` ou `where`: o PDO não protege nome de coluna. ([doc](https://laravel.com/php/docs/13.x/queries))
- Entrada do cliente em `Rule::unique(...)->ignore($id)`: abre injeção de SQL. Use o id do modelo carregado. ([doc](https://laravel.com/php/docs/13.x/validation))
- `{!! $texto !!}` ou `HtmlString` com dado de fora. Para passar dado ao JavaScript, `Js::from($dados)`. ([doc](https://laravel.com/php/docs/13.x/blade))
- `env()` fora da pasta `config`: com `config:cache`, o `.env` não é lido e o valor some. ([doc](https://laravel.com/php/docs/13.x/configuration))
- `trustProxies(at: '*')` se o servidor também é alcançado sem passar pelo proxy. ([doc](https://laravel.com/php/docs/13.x/requests))
- `unserialize` em dado de fora, nem com `allowed_classes`. ([doc](https://www.php.net/manual/en/function.unserialize.php))
- `assert()` para permissão ou validação: ele some com `zend.assertions` em 0 ou -1. ([doc](https://www.php.net/manual/en/function.assert.php))
- Servir a raiz do projeto. O servidor web aponta para `public/`, ou o `.env` vaza. ([doc](https://laravel.com/php/docs/13.x/deployment))

## Exemplo
```php
<?php
// errado: aceita qualquer campo e edita pedido de outra pessoa
// Route::put('/pedidos/{pedido}', fn (Request $r, Pedido $pedido) => $pedido->update($r->all()));
final class PedidoController
{
    public function update(Request $request, Pedido $pedido): JsonResponse
    {
        Gate::authorize('update', $pedido);

        $dados = $request->validate([
            'nota' => ['required', 'string', 'max:500'],
            'endereco' => ['required', 'array:rua,cep'],
            'endereco.rua' => ['required', 'string', 'max:120'],
            'endereco.cep' => ['required', 'digits:8'],
        ]);

        $pedido->update($dados);

        return response()->json(['id' => $pedido->id]);
    }
}
```

## Muda entre versões
- Laravel 13: `VerifyCsrfToken` vira `PreventRequestForgery`, que confere `Sec-Fetch-Site` e depois o token. ([guia](https://laravel.com/php/docs/13.x/upgrade))
- Laravel 13: `serializable_classes` vem `false` no cache. Liste só as classes que você guarda. ([guia](https://laravel.com/php/docs/13.x/upgrade))
- PHP: 8.3 e 8.4 ficam só com correção de segurança em 2027. A 8.2 acabou. ([doc](https://www.php.net/supported-versions.php))

## Manual oficial
- Laravel: https://laravel.com/php/docs/13.x/releases
- Avisos: https://github.com/laravel/framework/security/advisories
- PHP: https://www.php.net/manual/en/security.php
