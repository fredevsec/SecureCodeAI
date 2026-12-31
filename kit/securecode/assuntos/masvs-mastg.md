# OWASP MASVS e MASTG

Conferido em 31/12/2026, com MASVS 2.1.0 (24 controles em 8 grupos) e MASTG 2.0.0.

## Quando ler
Antes de testar ou revisar app Android ou iOS e quando pedirem evidência por controle. Como escrever o app está em `.securecode/regras/mobile.md`.

## Regras

### Como usar
- O MASVS diz o que cumprir. O MASWE lista as fraquezas. O MASTG mostra o teste. Cite os três no achado: controle, fraqueza e `MASTG-TEST`. ([MASTG](https://mas.owasp.org/MASTG/))
- L1, L2 e R agora são perfis, e existe o P, de privacidade. Escolha pelo risco: L1 para o básico, L2 se nem o sistema do aparelho é confiável, R se o próprio usuário pode ser o atacante. ([perfis](https://mas.owasp.org/Profiles/))
- O MASVS cobre só o app. A API é verificada à parte, com o ASVS. ([avaliação](https://mas.owasp.org/MASVS/04-Assessment_and_Certification/))
- A OWASP não certifica app. Não escreva "certificado MASVS". Relatório de ferramenta sozinho não basta como prova. ([avaliação](https://mas.owasp.org/MASVS/04-Assessment_and_Certification/))
- Teste a versão de loja, assinada e com ofuscação, não só a de desenvolvimento. Use seu app, conta de teste e aparelho de teste.
- O MASTG 2 trocou os testes grandes da versão 1 por testes pequenos. Número antigo em relatório velho pode ter outro equivalente. ([versão 2.0.0](https://github.com/OWASP/mastg/releases/tag/v2.0.0))

### Grupos e um teste de partida
- **MASVS-STORAGE (1 e 2), guardar e não vazar.** Use o app, saia da conta e procure o dado de teste nos arquivos internos, no log e na cópia de segurança. ([controles](https://mas.owasp.org/MASVS/05-MASVS-STORAGE/), [TEST-0207](https://mas.owasp.org/MASTG/tests/android/MASVS-STORAGE/MASTG-TEST-0207/))
- **MASVS-CRYPTO (1 e 2), algoritmo e chave.** Descompile e procure chave fixa no código, modo fraco e vetor inicial repetido. ([controles](https://mas.owasp.org/MASVS/06-MASVS-CRYPTO/), [TEST-0212](https://mas.owasp.org/MASTG/tests/android/MASVS-CRYPTO/MASTG-TEST-0212/))
- **MASVS-AUTH (1 a 3), protocolo, biometria e operação sensível.** Veja se a biometria libera uma chave ou só devolve `true`, se cai para o PIN sem querer e se percebe digital nova cadastrada. ([controles](https://mas.owasp.org/MASVS/07-MASVS-AUTH/), [TEST-0327](https://mas.owasp.org/MASTG/tests/android/MASVS-AUTH/MASTG-TEST-0327/))
- **MASVS-NETWORK (1 e 2), tráfego e fixação de certificado.** Confira a configuração e também o código, porque uma biblioteca pode abrir conexão fora dela. ([controles](https://mas.owasp.org/MASVS/08-MASVS-NETWORK/), [TEST-0282](https://mas.owasp.org/MASTG/tests/android/MASVS-NETWORK/MASTG-TEST-0282/))
- **MASVS-PLATFORM (1 a 3), comunicação entre apps, WebView e tela.** Liste no manifesto final cada componente exportado, inclusive os que vieram de SDK, e chame um por um de outro app. ([controles](https://mas.owasp.org/MASVS/09-MASVS-PLATFORM/), [TEST-0364](https://mas.owasp.org/MASTG/tests/android/MASVS-PLATFORM/MASTG-TEST-0364/))
- **MASVS-CODE (1 a 4), versão do sistema, atualização, dependências e entrada.** Gere o SBOM do app e compare com falhas conhecidas. Prove que a versão bloqueada não passa da tela de atualização. ([controles](https://mas.owasp.org/MASVS/10-MASVS-CODE/), [TEST-0274](https://mas.owasp.org/MASTG/tests/android/MASVS-CODE/MASTG-TEST-0274/))
- **MASVS-RESILIENCE (1 a 4), aparelho, adulteração, análise parada e em execução.** Só no perfil R. Confira ao menos que a versão de loja não aceita depuração. Isso atrasa o ataque, não corrige falha dos outros grupos. ([controles](https://mas.owasp.org/MASVS/11-MASVS-RESILIENCE/), [TEST-0226](https://mas.owasp.org/MASTG/tests/android/MASVS-RESILIENCE/MASTG-TEST-0226/))
- **MASVS-PRIVACY (1 a 4), mínimo, identificação, transparência e controle.** Capture o tráfego e compare com o que foi declarado na loja, incluindo os SDKs. ([controles](https://mas.owasp.org/MASVS/12-MASVS-PRIVACY/), [TEST-0206](https://mas.owasp.org/MASTG/tests/android/MASVS-PRIVACY/MASTG-TEST-0206/))

### Entrega
- Uma linha por controle: passou, falhou ou não se aplica, com versão do app, aparelho, passo e prova. Mascare o dado pessoal na captura.

## Teste de abuso
```sh
# aparelho de teste, seu app; troque pelo nome do pacote e da tela
adb shell dumpsys package com.exemplo.app
adb shell am start -n com.exemplo.app/.TelaInterna
adb logcat --pid="$(adb shell pidof com.exemplo.app)"
```
- Abrir tela interna direto pelo `adb`. Esperado: recusa ou pedido de login.
- Procurar o token de teste no log. Esperado: nada.
- Cadastrar digital nova e tentar a operação sensível. Esperado: o app pede login completo.
- Interceptar com certificado não confiável pelo aparelho. Esperado: a conexão falha.
- Chamar a API com versão bloqueada do app. Esperado: o servidor recusa.
- Negar todas as permissões. Esperado: o app abre e explica o que deixou de funcionar.

## Fontes
- [MASVS](https://mas.owasp.org/MASVS/)
- [MASWE](https://mas.owasp.org/MASWE/)
- [Testes do MASTG](https://mas.owasp.org/MASTG/tests/)
- [Listas de conferência](https://mas.owasp.org/checklists/)
