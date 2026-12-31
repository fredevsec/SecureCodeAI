# Firebase

Conferido em 31/12/2026, para o serviço na data, com SDK web 13.5, firebase-admin 14.7, firebase-functions 7.4 e CLI 16.0.

## Faça
- Comece as regras com `rules_version = '2'` e tudo negado. Escreva a regra antes de criar a coleção. ([doc](https://firebase.google.com/support/guides/security-checklist))
- Separe `get`, `list`, `create`, `update` e `delete`. Em `create` confira `request.resource.data`, em `delete` confira `resource.data`, em `update` confira os dois. ([doc](https://firebase.google.com/docs/rules/insecure-rules))
- Limite os campos: `keys().hasOnly([...])` ao criar e `diff(resource.data).affectedKeys().hasOnly([...])` ao alterar. Confira o tipo com `is`. ([doc](https://firebase.google.com/docs/firestore/security/rules-fields))
- Campo que nem todos podem ler vai em outro documento. A leitura entrega o documento inteiro. ([doc](https://firebase.google.com/docs/firestore/security/rules-fields))
- Exija limite na consulta: `allow list: if request.query.limit <= 50 && ...`. ([doc](https://firebase.google.com/docs/firestore/security/rules-query))
- Gravação em lote que depende de outro documento: confira com `getAfter()`. ([doc](https://firebase.google.com/docs/firestore/security/rules-conditions))
- Papel em `custom claims`, gravado só pelo Admin SDK, até 1.000 bytes. O token antigo vale até renovar. ([doc](https://firebase.google.com/docs/auth/admin/custom-claims))
- Ação sensível no servidor: `verifyIdToken(token, true)`. Sem o `true`, token revogado passa. ([doc](https://firebase.google.com/docs/auth/admin/manage-sessions))
- App Check: além de instalar o SDK, ative a exigência em cada produto. ([doc](https://firebase.google.com/docs/app-check/enable-enforcement))
- Função chamável: `enforceAppCheck: true` e, na operação que não pode repetir, `consumeAppCheckToken: true`. ([doc](https://firebase.google.com/docs/app-check/cloud-functions))
- Segredo com `defineSecret`, ligado só à função que usa. ([doc](https://firebase.google.com/docs/functions/config-env))
- Conta de serviço própria por função, com `serviceAccount`. A padrão tem permissão ampla. ([doc](https://firebase.google.com/docs/functions/manage-functions))
- Storage: limite `request.resource.size` e `contentType` na regra. ([doc](https://firebase.google.com/docs/storage/security/rules-conditions))
- Teste as regras no emulador e no CI. ([doc](https://firebase.google.com/docs/rules/unit-tests))

## Não faça
- Achar que `allow ... if false` bloqueia: se outra regra que casa com o caminho permitir, o acesso é liberado. ([doc](https://firebase.google.com/docs/firestore/security/rules-structure))
- No Realtime Database, negar no filho o que o pai liberou: `.read` e `.write` descem, e o filho só acrescenta. `.validate` não desce. ([doc](https://firebase.google.com/docs/database/security/core-syntax))
- Parar em `request.auth != null`: qualquer conta criada passa, inclusive anônima. Confira dono, `email_verified` ou `sign_in_provider`. ([doc](https://firebase.google.com/support/guides/security-checklist))
- Usar regra como filtro: a consulta precisa trazer o mesmo `where`, ou é toda recusada. ([doc](https://firebase.google.com/docs/firestore/security/rules-query))
- Contar com as regras no servidor: o Admin SDK ignora todas. A função confere a permissão no código. ([doc](https://firebase.google.com/docs/firestore/security/rules-fields))
- Trocar login por App Check: ele atesta o app, não a pessoa. ([doc](https://firebase.google.com/docs/app-check))
- Publicar o token de depuração do App Check ou pôr `localhost` nos domínios do reCAPTCHA. ([doc](https://firebase.google.com/docs/app-check/web/debug-provider))
- Exportar chave de conta de serviço: mesmo sem nenhum papel, ela assina token como qualquer usuário do projeto. ([doc](https://firebase.google.com/support/guides/security-checklist))
- Pôr a API do Gemini na chave pública do app. A chave do Firebase pode ser pública só com as APIs do Firebase. ([doc](https://firebase.google.com/docs/projects/api-keys))

## Exemplo
```txt
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // errado: qualquer conta lê e altera tudo
    // match /{doc=**} { allow read, write: if request.auth != null; }
    match /pedidos/{id} {
      function dono(d) { return request.auth != null && d.uid == request.auth.uid; }
      allow get: if dono(resource.data);
      allow list: if dono(resource.data) && request.query.limit <= 50;
      allow create: if dono(request.resource.data)
        && request.resource.data.keys().hasOnly(['uid', 'nota'])
        && request.resource.data.nota is string && request.resource.data.nota.size() <= 500;
      allow update: if dono(resource.data)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['nota'])
        && request.resource.data.nota is string && request.resource.data.nota.size() <= 500;
    }
  }
}
```

## Muda entre versões
- Regras sem `rules_version` usam a versão 1, em que `{doc=**}` não casa com caminho vazio. ([doc](https://firebase.google.com/docs/firestore/security/rules-structure))
- firebase-functions 7 remove `functions.config()`. Depois de março de 2027, deploy com ele falha. ([doc](https://firebase.google.com/docs/functions/config-env))
- Função chamável aceita qualquer origem por padrão. `onRequest` não libera nenhuma. Defina `cors`. ([doc](https://firebase.google.com/docs/reference/functions/2nd-gen/node/firebase-functions.https.httpsoptions))
- Projeto anterior a 15/09/2023 não tem a proteção contra descoberta de e-mail ligada. Ligue. ([doc](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection))
- firebase-admin 14 exige Node 22 ([notas](https://firebase.google.com/support/release-notes/admin/node)). Emulador na CLI 16 exige Java 25 ([notas](https://github.com/firebase/firebase-tools/releases/tag/v16.0.0)).

## Manual oficial
- [Lista de segurança](https://firebase.google.com/support/guides/security-checklist) e [regras inseguras comuns](https://firebase.google.com/docs/rules/insecure-rules)
