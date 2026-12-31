# Segredos

Conferido em 31/12/2026, com o guia de gestão de segredos da OWASP e as documentações do GitHub, do Vault e do AWS Secrets Manager.

## Quando ler
Antes de criar, guardar, trocar ou revogar senha de serviço, chave de API, certificado ou chave de assinatura, e na hora em que um deles vazar. O básico está em `regras/dados.md`.

## Regras

### Onde fica
- Prefira não ter segredo: identidade da carga de trabalho na nuvem e OIDC no CI dão credencial curta, sem chave fixa ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)).
- Se precisar, o programa busca no cofre com identidade própria ou lê de volume em memória. Variável de ambiente aparece em lista de processo, processo filho e despejo de memória ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)).
- Cada serviço e ambiente lê só o seu caminho. Quem administra o cofre não precisa ler o valor.
- Cada segredo tem ficha: dono, onde é usado, data de criação, próxima troca e como revogar ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)). Sem ela, ninguém troca com segurança na hora ruim.
- Banco: prefira usuário gerado por instância, com validade. O prazo do cofre só vale se o cofre revogar no destino ou o destino conferir a validade ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)).
- Não ponha a conta raiz do banco em papel estático do Vault. Ela tem troca própria ([Vault](https://developer.hashicorp.com/vault/docs/secrets/databases)).
- Cofre fora do ar é cenário previsto: guarde em memória por tempo curto e tenha acesso de emergência em lugar separado, com registro ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)).

### Troca periódica sem parada
- O código aceita dois valores durante a janela: o atual e o próximo. Sem isso, toda troca derruba alguém.
- Ordem: crie o novo, faça quem confere aceitar os dois, mude quem usa, confirme pelo registro que o antigo parou e revogue o antigo.
- Banco: alterne dois usuários. Um continua valendo enquanto a senha do outro muda ([AWS](https://docs.aws.amazon.com/secretsmanager/latest/userguide/tutorials_rotation-alternating.html)).
- Webhook: na troca planejada, quem envia assina com os dois segredos e quem recebe aceita qualquer assinatura válida ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html)).
- Chave que assina token: publique a pública nova, espere o cache dos leitores vencer, passe a assinar com ela e retire a antiga quando o último token expirar.
- O programa relê o segredo sem reiniciar, ou a troca reinicia as instâncias aos poucos. Conexão aberta segue com a senha velha: limite a vida dela no pool.
- Automatize e ensaie. Troca que nunca rodou falha no dia do vazamento.
- Senha de pessoa é diferente: sem troca por calendário, só com sinal de comprometimento ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)).

### Vazou: o que fazer, nesta ordem
1. Considere usado. Apagar a linha, o commit ou o repositório não invalida a chave ([GitHub](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret)).
2. Descubra o que ele abre, quem é o dono e que serviço depende dele. Não teste a chave você mesmo sem o dono.
3. Revogue no emissor. Risco alto não espera janela: para segredo de assinatura, manter os dois valores deixa forjar mensagem ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html)). Se parar o serviço for pior, crie o novo, troque e revogue em seguida ([GitHub](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret)).
4. Derrube o que nasceu dele: sessões, tokens, usuários e chaves criados no período.
5. Leia o registro de uso do emissor desde a data da exposição, não desde a descoberta ([GitHub](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret)).
6. Procure cópias: outros repositórios, registro de CI, imagem, chat, chamado e cópia de segurança.
7. Só então pense em limpar o histórico. Reescrever quebra clones e pede acordo do time ([GitHub](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret)).
8. Houve acesso a dado pessoal? Siga `lgpd.md`. O prazo já corre.

O agente não cola o valor em issue, commit, log nem resposta. Cite o nome, o arquivo e a linha. Revogar e trocar são da pessoa.

### Prevenção
- Bloqueio no envio, antes de chegar ao repositório, e não só alerta depois ([GitHub](https://docs.github.com/en/code-security/concepts/secret-security/push-protection)). Quem fura o bloqueio escreve o motivo.
- Registre leitura, recusa, troca e revogação no cofre. Alerte para leitura fora do normal e para uso de segredo já revogado ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)).

## Exemplo
```js
// errado: um valor só, então trocar derruba os avisos em trânsito
// const segredos = [process.env.WEBHOOK_SEGREDO];
const segredos = [cofre.WEBHOOK_SEGREDO_ATUAL, cofre.WEBHOOK_SEGREDO_PROXIMO].filter(Boolean);
if (segredos.length === 0) throw new Error("segredo do webhook ausente");
const valido = segredos.some((s) => assinaturaConfere(corpoCru, assinatura, s));
```

## Teste de abuso
- Troca completa com tráfego simulado: nenhum erro de autenticação.
- Segredo antigo depois de revogado: recusado e alertado.
- Serviço A tenta ler o segredo de B: recusado e registrado.
- Cofre fora do ar na partida: o programa para com erro claro, sem valor padrão.
- Commit com segredo falso de teste: bloqueado antes do envio.
- Erro forçado na conexão: a mensagem e o log não mostram a senha.
- Ensaio de vazamento: meça o tempo até revogar.

## Fontes
- [OWASP Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
- [GitHub: segredo vazado](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret)
- [AWS: troca com usuários alternados](https://docs.aws.amazon.com/secretsmanager/latest/userguide/tutorials_rotation-alternating.html)
