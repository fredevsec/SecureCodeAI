# Supabase

Conferido em 31/12/2026, para o serviço na data, com supabase-js 2.121, @supabase/server 1.10 e CLI 3.8.

## Faça
- Em cada tabela, na mesma migração: ligue a RLS, `revoke all` de `anon` e `authenticated` e devolva só o que a tela usa. Política não retira permissão já dada. ([doc](https://supabase.com/docs/guides/database/postgres/row-level-security))
- Uma política por operação, sempre com `to authenticated` ou `to anon`. Sem `to`, ela vale para todos. ([doc](https://supabase.com/docs/guides/database/postgres/row-level-security))
- Compare com `(select auth.uid())`, que roda uma vez por consulta, e crie índice na coluna do dono. ([doc](https://supabase.com/docs/guides/database/postgres/row-level-security))
- Papel e empresa ficam em `app_metadata` ou em tabela sua. `user_metadata` é editável pelo próprio usuário. ([doc](https://supabase.com/docs/guides/auth/managing-user-data))
- Função: revogue `execute` de `public`, `anon` e `authenticated`, e devolva só ao papel que chama. Função nova pode ser chamada por qualquer um pela API. ([doc](https://supabase.com/docs/guides/database/functions))
- `security definer` só com `set search_path = ''`, nomes com esquema e conferência de dono no corpo. Deixe fora dos esquemas expostos. ([doc](https://supabase.com/docs/guides/database/functions))
- Exija segundo fator com política `as restrictive` que confere `aal` igual a `aal2`. ([doc](https://supabase.com/docs/guides/auth/auth-mfa))
- Storage: bucket privado e política em `storage.objects` que confere `bucket_id` e a pasta do usuário. ([doc](https://supabase.com/docs/guides/storage/security/access-control))
- No servidor, identifique o usuário com `getClaims()`. ([doc](https://supabase.com/docs/guides/auth/server-side/creating-a-client))
- Com SSR, repasse os cabeçalhos de cache que `setAll` recebe. Sem eles, a CDN pode entregar a sessão de um usuário a outro. ([doc](https://supabase.com/docs/guides/auth/server-side/creating-a-client))
- Edge Function: declare quem entra com `withSupabase({ auth: 'user' })` e use `ctx.supabase`, que respeita a RLS. ([doc](https://supabase.com/docs/guides/functions/auth))
- Webhook externo: `verify_jwt = false`, `auth: 'none'` e assinatura do provedor conferida no código. ([doc](https://supabase.com/docs/guides/functions/auth))
- Realtime: desligue "Allow public access", use canal com `private: true` e política em `realtime.messages`. ([doc](https://supabase.com/docs/guides/realtime/authorization))
- Teste permitir e negar com `supabase test db`. `UPDATE` barrado por `using` não dá erro, só altera zero linhas. ([doc](https://supabase.com/docs/guides/database/postgres/row-level-security))

## Não faça
- Chave `sb_secret_` ou `service_role` no cliente: ela ignora toda a RLS. No cliente vai a `sb_publishable_`. ([doc](https://supabase.com/docs/guides/getting-started/api-keys))
- Usar `ctx.supabaseAdmin` sem filtrar por quem chamou: devolve as linhas de todos. ([doc](https://supabase.com/docs/guides/functions/auth))
- Confiar só em `verify_jwt`: ele também aceita chave publicável, que não identifica usuário. ([doc](https://supabase.com/docs/guides/functions/auth-headers))
- Decidir acesso por `getSession()` no servidor: ele lê o cookie sem validar. ([doc](https://supabase.com/docs/guides/auth/server-side/creating-a-client))
- View sem `security_invoker = true`: ela fura a RLS da tabela. ([doc](https://supabase.com/docs/guides/database/postgres/row-level-security))
- Dado pessoal em bucket público: quem tem o caminho baixa, sem passar por política. ([doc](https://supabase.com/docs/guides/storage/buckets/fundamentals))
- Tratar `authenticated` como cliente cadastrado: usuário anônimo também tem esse papel. Confira `is_anonymous`. ([doc](https://supabase.com/docs/guides/database/postgres/row-level-security))
- `**` nas URLs de retorno em produção. Use o caminho exato. ([doc](https://supabase.com/docs/guides/auth/redirect-urls))

## Exemplo
```sql
-- errado: vale para anon e confia em dado que o usuário edita
-- create policy p on pedidos using (auth.jwt() -> 'user_metadata' ->> 'papel' = 'admin');
alter table public.pedidos enable row level security;
revoke all on table public.pedidos from anon, authenticated;
grant select, insert on table public.pedidos to authenticated;

create policy "le os seus" on public.pedidos
  for select to authenticated
  using ((select auth.uid()) = usuario_id);
create policy "cria os seus" on public.pedidos
  for insert to authenticated
  with check ((select auth.uid()) = usuario_id);
```

## Muda entre versões
- Chaves `anon` e `service_role` serão descontinuadas no início de 2027. Criar as novas não desliga as antigas: desative no painel. ([doc](https://supabase.com/docs/guides/getting-started/api-keys))
- Tabela nova em `public` deixa de ser exposta sozinha: anunciado para projeto novo em 30/05/2026 e para os demais em 30/10/2026. Tabela antiga mantém as permissões. Confira o seu projeto e escreva o `grant`. ([aviso](https://github.com/orgs/supabase/discussions/45329))
- `auth: 'user'` recusa token HS256. Migre para chave de assinatura assimétrica. ([doc](https://supabase.com/docs/guides/functions/auth))
- CLI 3: comandos miram o ambiente local por padrão. Revise o CI antes de subir. ([notas](https://supabase.com/changelog))

## Manual oficial
- [Proteger a API](https://supabase.com/docs/guides/api/securing-your-api) e [ir para produção](https://supabase.com/docs/guides/deployment/going-into-prod)
