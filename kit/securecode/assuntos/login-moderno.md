# Login moderno: passkeys, OAuth e OpenID Connect

Conferido em 31/12/2026, com WebAuthn Level 3 (recomendação do W3C de 25/8/2026), OAuth 2.1 no rascunho 18, RFC 9700, RFC 10017, RFC 9449 e OpenID Connect Core 1.0.

## Quando ler
Antes de criar ou mudar passkey, login por terceiro, emissão de token ou recuperação de conta. Senha, sessão, JWT e o básico de OAuth estão em `regras/autenticacao.md`.

## Regras

### Passkeys
- Use biblioteca de servidor mantida. Não escreva leitura de CBOR nem conferência de assinatura ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)).
- Desafio sorteado no servidor, com 16 bytes ou mais, prazo curto e uso único. Prenda à sessão e ao tipo e, no cadastro, também à conta: desafio de cadastro não serve para login. No login sem usuário, ache a conta depois, pela credencial e pelo `userHandle`, que precisam apontar para a mesma ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)).
- Confira tipo, desafio, origem em lista exata, hash do RP ID, assinatura e dono da credencial. A origem esperada vem da configuração, não do cabeçalho ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)).
- Presença (UP) não é verificação (UV). Para valer como dois fatores, peça `userVerification: "required"` e confira a marca UV na resposta ([W3C](https://www.w3.org/TR/webauthn-3/)).
- RP ID é o domínio mais estreito que atende. Usar o domínio pai põe todos os subdomínios na confiança.
- Contador de assinatura parado não prova clone. Passkey sincronizada pode não contar. Registre como sinal, sem bloquear só por isso ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)).
- Incluir ou remover passkey pede autenticação recente e avisa a pessoa por canal já conhecido. Sessão roubada não pode plantar credencial ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)).
- Falhou a passkey? Não caia calado para senha ou SMS: é por aí que o phishing entra. A recuperação tem a mesma força do login ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)).
- Grave o algoritmo de cada credencial. A OWASP pede para sair de ES256 e EdDSA até o fim de 2027 e preferir ML-DSA onde houver suporte ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)). Não corte ES256 sem alternativa testada: há chave física que só tem ele. Veja `criptografia.md`.

### OAuth
- OAuth 2.1 ainda é rascunho, não RFC ([IETF](https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/)). Escreva "segue a RFC 9700", que já vale. O rascunho tira o fluxo implícito, a senha direta, o PKCE `plain` e o token na URL.
- O servidor recusa `code_verifier` quando o pedido não teve `code_challenge`. Sem isso, dá para rebaixar o PKCE ([RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)).
- Cliente que fala com mais de um emissor guarda qual usou e confere o `iss` da resposta. Emissor que anuncia `iss` e não manda é recusado ([RFC 9207](https://www.rfc-editor.org/rfc/rfc9207.html)).
- Página web: prefira o servidor intermediário (BFF), que guarda os tokens e dá ao navegador só um cookie. Ele é cliente confidencial e precisa de defesa contra CSRF ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).
- Token de renovação de cliente público: preso ao cliente ou trocado a cada uso. A troca não estende o prazo final do primeiro ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).
- App nativo abre o navegador do sistema, nunca tela web embutida ([RFC 8252](https://www.rfc-editor.org/rfc/rfc8252.html)).

### DPoP
- Prende o token a uma chave do cliente. A API confere assinatura, `htm`, `htu`, `iat` ou `nonce`, `ath` igual ao hash do token e chave igual à do token ([RFC 9449](https://www.rfc-editor.org/rfc/rfc9449.html)).
- Janela de segundos ou poucos minutos e `jti` guardado nesse tempo, compartilhado entre instâncias ([RFC 9449](https://www.rfc-editor.org/rfc/rfc9449.html)).
- Token DPoP mandado como `Bearer` é recusado. Senão a proteção some ([RFC 9449](https://www.rfc-editor.org/rfc/rfc9449.html)).
- DPoP não salva de XSS: o script usa a chave dentro da página.

### OpenID Connect
- A conta é ligada pelo par `iss` e `sub`. E-mail muda e pode passar a outra pessoa ([OIDC Core, 5.7](https://openid.net/specs/openid-connect-core-1_0.html)).
- ID Token prova login para o seu cliente. Não serve para chamar API, e a API não o aceita.
- Para ação sensível, mande `max_age` e confira `auth_time` na volta ([OIDC Core](https://openid.net/specs/openid-connect-core-1_0.html)).
- Emissor com várias empresas: confira também o tenant do token. Assinatura válida não diz que é cliente seu.
- Se o provedor oferece saída por canal de servidor, receba e encerre a sessão local ([OIDC Back-Channel](https://openid.net/specs/openid-connect-backchannel-1_0.html)).

## Teste de abuso
- Mesma resposta de passkey enviada duas vezes: a segunda falha.
- Desafio da conta A usado na conta B: recusado.
- Resposta sem UV onde é exigido: recusada.
- Sessão antiga tenta incluir passkey: pede autenticação de novo.
- Código trocado sem `code_verifier`, ou com ele sem desafio inicial: recusado.
- Resposta do emissor A na volta do emissor B: recusada.
- Prova DPoP repetida, de outra rota ou de outra chave: 401.
- Mesmo e-mail vindo de outro emissor: não entra na conta existente.
- Token de renovação já trocado: a família toda é revogada.

## Fontes
- [WebAuthn Level 3](https://www.w3.org/TR/webauthn-3/) e [OWASP Passkey](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)
- [OAuth 2.1, situação do rascunho](https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/)
- [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html), [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html) e [RFC 9449](https://www.rfc-editor.org/rfc/rfc9449.html)
