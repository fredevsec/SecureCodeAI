# Cópia de segurança e restauração

Conferido em 31/12/2026, com PostgreSQL 19, CISA StopRansomware Guide, NIST SP 800-61r3 e documentação do S3 Object Lock e do AWS Backup.

## Quando ler
Antes de criar rotina de cópia, escolher retenção, migrar banco ou escrever o roteiro de recuperação. Cópia sem restauração testada conta como cópia inexistente.

## Regras

### Metas
- RPO é quanto dado se aceita perder, em tempo. RTO é quanto tempo se aceita ficar fora ([AWS](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/disaster-recovery-dr-objectives.html)). Quem decide é o negócio, por sistema. Pergunte antes de escolher a ferramenta.
- Cópia diária não atende RPO de 1 hora. O pior caso é o intervalo entre cópias somado à duração e ao envio.
- O RTO inclui perceber, decidir, baixar, restaurar, conferir e trocar o endereço. Meça tudo, não só o comando.
- Réplica não é cópia. O `DELETE` errado chega nela em segundos.

### Guardar
- Tenha uma cópia fora do alcance da rede, cifrada. Sequestro de dados procura e apaga a cópia acessível ([CISA](https://www.cisa.gov/stopransomware/ransomware-guide)).
- Ponha a cópia em outra conta, com outro login. O servidor de produção grava e não apaga nem lê as antigas.
- A chave que decifra fica fora do sistema copiado. Se ela só existe no cofre que caiu, a cópia não abre.
- Copie também o que recria o ambiente: infraestrutura como código, imagens base e código-fonte ([CISA](https://www.cisa.gov/stopransomware/ransomware-guide)). Liste os segredos por nome e onde recuperar cada um.

### Cópia imutável no S3
- No modo governança, quem tem permissão especial ainda apaga. No modo conformidade, nem a conta raiz apaga antes do prazo ([AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)).
- Conformidade não tem volta: o prazo não encurta e o custo fica. Teste em governança e peça decisão da pessoa antes ([AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)).
- Encerrar a conta AWS apaga até o que está em conformidade ([AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)). Proteja a conta das cópias.
- `DELETE` sem versão responde 200 e só cria um marcador. O objeto travado continua lá. Teste a trava apagando pela versão, que deve dar 403 ([AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)).
- Dado pessoal em cópia travada não sai antes do prazo. Defina retenção curta e reaplique as exclusões pendentes depois de restaurar.

### PostgreSQL
- `pg_dump` copia um banco. Papéis e outros dados globais pedem `pg_dumpall --globals-only` ([doc](https://www.postgresql.org/docs/current/backup-dump.html)). Esse arquivo leva hash de senha: trate como segredo.
- `psql` segue depois de erro e termina com o banco pela metade. Use `ON_ERROR_STOP` e, se couber, `--single-transaction` ([doc](https://www.postgresql.org/docs/current/backup-dump.html)).
- RPO de minutos pede cópia base com arquivamento de WAL. Com pouco movimento o segmento demora a fechar, então defina `archive_timeout` ([doc](https://www.postgresql.org/docs/current/continuous-archiving.html)).
- `archive_command` só devolve zero se gravou de verdade, e recusa sobrescrever. Zero falso faz o servidor descartar o WAL ([doc](https://www.postgresql.org/docs/current/continuous-archiving.html)).
- `pg_verifybackup` acha arquivo faltando ou alterado, mas não substitui a restauração de teste ([doc](https://www.postgresql.org/docs/current/app-pgverifybackup.html)).
- Restaurar executa código escolhido pelo superusuário da origem ([doc](https://www.postgresql.org/docs/current/app-pgrestore.html)). Arquivo de terceiro: inspecione antes e restaure isolado.
- Em `cp | gzip` ou `pg_dump | gzip`, use `set -o pipefail`. Sem isso o erro do primeiro comando some.

### Restaurar
- Nunca restaure por cima do original. Suba ao lado, confira e só então troque. O estado estragado pode ser prova.
- Depois de invasão, a cópia mais nova pode já estar contaminada. Procure sinais antes de usar ([NIST](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf)).
- Restaure na ordem dos serviços essenciais e do que eles dependem ([CISA](https://www.cisa.gov/stopransomware/ransomware-guide)).
- Ambiente restaurado nasce sem saída para fora. Senão ele reenvia e-mail, cobrança e webhook antigos.
- Teste com dado real pede a mesma proteção da produção, e o ambiente é apagado no fim.

### Provar
- Agende a restauração de teste e meça a duração. O AWS Backup faz isso, com validação opcional ([AWS](https://docs.aws.amazon.com/aws-backup/latest/devguide/restore-testing.html)).
- Tarefa concluída não é prova. Confira contagem, registro mais recente, soma de controle do negócio e um login na aplicação.
- Alerte quando a última cópia boa passar do RPO, e não só quando a tarefa falhar. Tarefa que nem rodou não dá erro.
- Guarde o registro: data, cópia usada, quem fez, RPO e RTO medidos, o que falhou.

## Exemplo

```bash
set -euo pipefail
# DESTINO_TESTE é um banco novo e isolado, nunca o de produção
inicio=$(date +%s)
pg_restore --exit-on-error --no-owner --dbname="$DESTINO_TESTE" "$ARQUIVO"
psql -X --set ON_ERROR_STOP=on --dbname="$DESTINO_TESTE" \
  -c "select count(*), max(criado_em) from pedidos"
echo "restauração em $(( $(date +%s) - inicio )) segundos"
```

## Teste de abuso
- Credencial de produção tenta apagar cópia pela versão: 403.
- Administrador tenta encurtar a retenção em conformidade: recusado.
- Arquivo cortado ao meio: a rotina acusa erro e não marca como boa.
- Tarefa desligada por um dia: o alerta de RPO dispara.
- Restauração sem acesso à conta de produção: funciona, com a chave guardada fora.
- `DELETE` sem `WHERE` às 14h03 em teste: o banco volta para 14h02 dentro do RTO.
- Ambiente restaurado tenta enviar e-mail: bloqueado.
- Usuário excluído ontem, cópia de anteontem: a exclusão é refeita antes de abrir o acesso.

## Fontes
- [PostgreSQL: arquivamento contínuo](https://www.postgresql.org/docs/current/continuous-archiving.html) e [SQL dump](https://www.postgresql.org/docs/current/backup-dump.html)
- [CISA StopRansomware Guide](https://www.cisa.gov/stopransomware/ransomware-guide)
- [S3 Object Lock](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)
- [NIST SP 800-184, recuperação](https://csrc.nist.gov/pubs/sp/800/184/final)
