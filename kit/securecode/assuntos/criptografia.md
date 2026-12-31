# Criptografia: chaves e pós-quântico

Conferido em 31/12/2026, com NIST SP 800-38D, FIPS 203, 204 e 205, NIST IR 8547 (final, outubro de 2026), RFC 10024 e o aviso da NSA PP-26-4956 (dezembro de 2026).

## Quando ler
Antes de cifrar campo ou arquivo, criar ou trocar chave, assinar algo que dura anos ou escolher curva e certificado. Algoritmo simétrico e TLS básico estão em `regras/dados.md`.

## Regras

### Chave e envelope
- Envelope: a chave de dados (DEK) cifra o conteúdo e a chave mestra (KEK), que fica no KMS ou HSM, cifra a DEK. Guarde a DEK cifrada junto do dado e a KEK em outro sistema ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)).
- Uma chave para cada uso: cifrar, assinar, HMAC de busca. Nunca reaproveite ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html)).
- Grave junto do dado a versão do formato, o algoritmo e o identificador da chave. Aceite só os algoritmos da sua lista: o rótulo escolhe, não autoriza.
- Ponha tenant, tabela, coluna e identificador da linha no dado autenticado (AAD). Assim ninguém troca o texto cifrado de lugar. No KMS da AWS isso é o `encryption context`, que sai em claro no CloudTrail: sem dado pessoal ([AWS](https://docs.aws.amazon.com/kms/latest/developerguide/encrypt_context.html)).
- AES-GCM com nonce sorteado de 96 bits: no máximo 2^32 cifragens por chave, somando todas as instâncias ([NIST SP 800-38D, 8.3](https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-38d.pdf)). Muito volume pede DEK por registro ou por lote.
- Não dá para garantir nonce único? Use AES-GCM-SIV, que perde pouco se ele repetir ([RFC 8452](https://www.rfc-editor.org/rfc/rfc8452.html)).
- Busca por CPF cifrado: coluna separada com HMAC e chave própria. Hash simples de CPF se descobre por tentativa.

### Troca de chave
- Trocar a KEK no KMS não recifra o dado nem conserta DEK vazada ([AWS](https://docs.aws.amazon.com/kms/latest/developerguide/rotate-keys.html)). Se a DEK vazou, recifre o conteúdo.
- Ordem: todos leem a chave nova, depois todos escrevem com ela, depois recifre o antigo em lotes, confira que sobrou zero e só então aposente a velha.
- Aposentada não é apagada: cópia de segurança antiga ainda precisa dela ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)). Chave perdida é dado perdido.
- Apagar chave no KMS não tem volta e tem espera de 7 a 30 dias ([AWS](https://docs.aws.amazon.com/kms/latest/developerguide/deleting-keys.html)). Alerte se alguém usar a chave nesse prazo. O agente nunca agenda isso.
- Quem usa a chave não a administra. Decifrar tem registro e alerta de volume.

### Curvas de 256 bits: mudança de dezembro de 2026
- O que é oficial: a NSA orienta inventariar, com foco em sistemas de segurança nacional e de defesa dos EUA, curvas que não sejam P-384 ou P-521, além de EdDSA, e acelerar o pós-quântico ([NSA PP-26-4956](https://www.aha.org/system/files/media/file/2026/12/national-security-agency-cybersecurity-advisory-immediate-actions-to-push-toward-post-quantum-december-2026.pdf)). O NIST mantém a confiança nos padrões pós-quânticos e promete prazo mais curto para o resto ([NIST](https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security)).
- O que é leitura do aviso: que P-256 já esteja quebrada. Nenhum dos dois documentos diz isso. A OWASP decidiu tratar assim ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Post_Quantum_Cryptography_Cheat_Sheet.html)).
- Em código novo, não escolha P-256, X25519 sozinho nem Ed25519. Onde o pós-quântico não chega, use P-384 ou RSA de 3072 bits. No que existe, faça a lista, com dono e data. A OWASP é mais dura: manda aposentar P-256 e ES256 já, até em token curto. Trocar de forma planejada é escolha deste kit. Não use `SecP256r1MLKEM768`.
- O Chrome pretende deixar de confiar, em 15/3/2027, em autoridade certificadora com chave P-256 ([Google](https://blog.google/security/keeping-https-connections-safe-in-chrome/)). Vale para cadeia que termina em raiz do Chrome Root Store, não para PKI privada. Confira toda a cadeia do seu certificado, não só o seu.

### Pós-quântico
- ML-KEM ([FIPS 203](https://csrc.nist.gov/pubs/fips/203/final)) combina chave. ML-DSA ([FIPS 204](https://csrc.nist.gov/pubs/fips/204/final)) e SLH-DSA ([FIPS 205](https://csrc.nist.gov/pubs/fips/205/final)) assinam. ML-KEM não cifra o conteúdo: gera a chave para o AES-256.
- Comece pelo sigilo longo. Tráfego gravado hoje pode ser aberto depois. No TLS 1.3, ligue `X25519MLKEM768` ou `SecP384r1MLKEM1024` ([RFC 10024](https://www.rfc-editor.org/rfc/rfc10024.html)) e confira o grupo negociado de verdade, inclusive entre proxy e aplicação.
- Prazo do IR 8547: RSA e curvas ficam desaconselhados depois de 2030 e proibidos depois de 2035 nas normas do NIST ([IR 8547](https://nvlpubs.nist.gov/nistpubs/ir/2026/NIST.IR.8547.pdf)). O NIST já avisou que vai encurtar.
- DEK embrulhada com RSA ou curva é o ponto fraco do envelope. Trocar o embrulho não protege a cópia já levada ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)).
- Use a biblioteca ou o protocolo pronto. Não monte combinação híbrida à mão ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Post_Quantum_Cryptography_Cheat_Sheet.html)).
- Chave e assinatura crescem muito. Teste limite de coluna, cabeçalho e proxy. Atualize quem confere antes de quem assina.

## Teste de abuso
- Texto cifrado copiado para outra linha ou outro tenant: decifrar falha.
- Um byte trocado: falha, sem devolver parte do texto.
- Algoritmo ou identificador de chave desconhecido: recusado.
- Troca com versões antiga e nova no ar juntas: tudo lê.
- Cópia de segurança de antes da troca: restaura e lê.
- Serviço sem permissão pede para decifrar: recusado e registrado.
- Cliente que exige pós-quântico e servidor que só tem o clássico: falha visível, sem queda calada.

## Fontes
- [OWASP: armazenamento](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html), [chaves](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html) e [pós-quântico](https://cheatsheetseries.owasp.org/cheatsheets/Post_Quantum_Cryptography_Cheat_Sheet.html)
- [NIST: projeto pós-quântico](https://csrc.nist.gov/projects/post-quantum-cryptography)
