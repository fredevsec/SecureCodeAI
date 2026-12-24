---
name: verificar-asvs
description: Verifica o projeto contra o OWASP ASVS 5.0.0, requisito por requisito, com prova em arquivo e linha. Use quando a pessoa pedir ASVS, checklist de segurança, nível 1, 2 ou 3, ou antes de publicar a primeira versão.
---

# Verificar pelo ASVS

O ASVS vale para aplicação web, API e servidor. No app mobile, vale o MASVS, em `.securecode/regras/mobile.md`.

1. Combine o nível com a pessoa. Nível 1: 70 requisitos, o mínimo. Nível 2: 253, para quem trata dado pessoal ou dinheiro. Nível 3: 345, para risco alto. O nível de cima inclui o de baixo.
2. Crie a ficha: `node .securecode/guard/asvs.mjs --criar --nivel 1`. Ela fica em `docs/seguranca/asvs.md`, com tudo como "Não verificado".
3. Vá por capítulo. Leia o código e a configuração, e só então mude a situação:
   - **Atende:** com a prova `caminho/arquivo.ext:linha` do controle, não de um comentário nem deste kit. Se o controle precisa estar em toda rota, confira todas. A prova é o ponto central ou o teste.
   - **Não atende:** com o que falta e o ataque que isso permite.
   - **Não se aplica:** com o motivo concreto, como "não há upload". Função que existe e ninguém olhou é "Não verificado".
   - **Não verificado:** o que depende de servidor, nuvem ou processo que você não vê. Diga quem pode responder.
4. Confira: `node .securecode/guard/asvs.mjs --conferir --nivel 1`. Ele acha requisito faltando, prova que não existe e motivo vazio. Não julga se a prova basta: isso é da revisão.
5. Peça a revisão das respostas "Atende" a quem não preencheu (skill `revisar-seguranca`).
6. Mostre à pessoa a contagem por situação e os "Não atende" por gravidade. Corrija só o que ela pedir.

Nunca diga que o projeto é "certificado" ou "conforme com a OWASP". A OWASP não certifica. Diga a versão, o nível, quantos requisitos foram verificados e quantos ficaram abertos. Se o repositório for público, a lista de falhas abertas não deve ir para ele.
