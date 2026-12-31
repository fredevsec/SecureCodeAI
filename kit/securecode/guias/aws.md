# AWS

Conferido em 31/12/2026, para o serviço na data (IAM, S3, Lambda, Secrets Manager e rede).

## Faça
### IAM
- Restrinja `iam:PassRole` ao ARN exato do papel e use `iam:PassedToService`. O CloudTrail não registra `PassRole`: procure a chamada que criou o recurso. ([doc](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_passrole.html))
- Quando um serviço da AWS é o `Principal`, condicione com `aws:SourceArn` ou `aws:SourceAccount`. Senão, outra conta pode usar o serviço contra você. ([doc](https://docs.aws.amazon.com/IAM/latest/UserGuide/confused-deputy.html))
- Papel assumido por fornecedor externo exige `sts:ExternalId`, único por cliente e gerado pelo fornecedor. ([doc](https://docs.aws.amazon.com/IAM/latest/UserGuide/confused-deputy.html))
- No papel do GitHub Actions, compare `aud` e `sub` com `StringEquals`, até a branch ou o ambiente. ([doc](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create_for-idp_oidc.html#idp_oidc_Create_GitHub))
- Em `Allow` com `ForAllValues`, some `Null` com `false`. Sem a chave no pedido, `ForAllValues` dá verdadeiro. ([doc](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_condition-single-vs-multi-valued-context-keys.html))

### S3
- Ligue o Block Public Access na conta ou na organização, não só no bucket. ([doc](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html))
- Crie o bucket no espaço de nomes regional da conta e informe `ExpectedBucketOwner` nas chamadas. Nome global apagado pode ser recriado por outra conta. ([nomes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html), [dono](https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-owner-condition.html))
- Negue pedido sem TLS na política do bucket, com `aws:SecureTransport` igual a `false`. ([doc](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html))
- URL assinada vale para quem a tiver. Autorize o usuário antes, gere a chave do objeto no servidor e limite a idade com `s3:signatureAge`. ([doc](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html))
- Para limitar o tamanho do envio, use POST assinado com `content-length-range`. ([doc](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-HTTPPOSTConstructPolicy.html))
- Site por CloudFront: bucket privado com OAC e `AWS:SourceArn` da distribuição. OAC não funciona com o endereço de site do S3. ([doc](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html))

### Lambda, segredo e rede
- Trate evento repetido. A fila pode entregar o mesmo registro duas vezes. ([doc](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html))
- Leia segredo em tempo de execução, com cache curto, pela extensão ou biblioteca oficial. A extensão guarda por 300 segundos: na troca, tente de novo. ([doc](https://docs.aws.amazon.com/lambda/latest/dg/with-secrets-manager.html))
- Quem pode chamar `PutResourcePolicy` em segredo recebe a condição `secretsmanager:BlockPublicPolicy`. ([doc](https://docs.aws.amazon.com/secretsmanager/latest/userguide/best-practices.html))
- Exija IMDSv2 (`HttpTokens: required`) em cada EC2 e como padrão da conta em cada região. O padrão não muda máquina que já existe. ([doc](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-IMDS-new-instances.html))
- Libere o banco pelo grupo de segurança da aplicação, não por faixa de IP. ([doc](https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html#security-group-referencing))

## Não faça
- `Principal: "*"` com `Allow`. Em política de recurso, inclui anônimo. ([doc](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_elements_principal.html#principal-anonymous))
- Ler `arn:aws:iam::CONTA:root` como só o usuário raiz. Vale para a conta inteira. ([doc](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_elements_principal.html))
- `NotPrincipal` para abrir exceção. Use `aws:PrincipalArn` na condição. ([doc](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_elements_notprincipal.html))
- URL de função com `AuthType: NONE` sem autenticação no código. Qualquer um chama. ([doc](https://docs.aws.amazon.com/lambda/latest/dg/urls-auth.html))
- Senha de banco em variável de ambiente da Lambda. ([doc](https://docs.aws.amazon.com/lambda/latest/dg/configuration-envvars-encryption.html))
- Dado de usuário em variável global ou `/tmp` da Lambda. O ambiente é reaproveitado. ([doc](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html))
- `aws:SourceIp` para S3 por VPC endpoint. Use `aws:VpcSourceIp`. ([doc](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html))

## Exemplo
```yaml
Parameters:
  Bucket: { Type: String }
Resources:
  Privado:
    Type: AWS::S3::BucketPolicy
    Properties:
      Bucket: { Ref: Bucket }
      PolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Deny
            Principal: "*"
            Action: "s3:*"
            Resource:
              - { "Fn::Sub": "arn:aws:s3:::${Bucket}" }
              - { "Fn::Sub": "arn:aws:s3:::${Bucket}/*" }
            Condition: { Bool: { "aws:SecureTransport": "false" } }
          - Effect: Allow
            # errado: Principal: "*"
            Principal: { Service: logging.s3.amazonaws.com }
            Action: s3:PutObject
            Resource: { "Fn::Sub": "arn:aws:s3:::${Bucket}/logs/*" }
            Condition:
              StringEquals: { "aws:SourceAccount": { Ref: "AWS::AccountId" } }
```

## Muda entre versões
- S3, abril de 2026: SSE-C vem desligado em bucket novo. Gravação com chave do cliente dá 403. ([doc](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html))
- Lambda, outubro de 2025: URL de função nova exige `lambda:InvokeFunctionUrl` e `lambda:InvokeFunction`. ([doc](https://docs.aws.amazon.com/lambda/latest/dg/urls-auth.html))
- Lambda: `nodejs22.x` sai de suporte em 30/05/2027. Para função nova, `nodejs24.x` ou `nodejs26.x`. ([doc](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html))

## Manual oficial
- [Boas práticas de IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
- [Boas práticas de S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html)
- [Boas práticas de Lambda](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html)
