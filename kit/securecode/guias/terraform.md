# Terraform

Conferido em 31/12/2026, para a linha 1.17.

## Faça
- Segredo: recurso `ephemeral` ligado a argumento de só escrita (`password_wo`). Nenhum dos dois vai para o estado nem para o plano. ([doc](https://developer.hashicorp.com/terraform/language/manage-sensitive-data/write-only))
- Para trocar o valor, aumente também o `password_wo_version`. O Terraform não guarda o segredo e não percebe a mudança sozinho. ([doc](https://developer.hashicorp.com/terraform/language/manage-sensitive-data/write-only))
- Estado remoto, cifrado, com acesso restrito e registro de quem leu. Quem lê o estado lê os segredos dele. ([doc](https://developer.hashicorp.com/terraform/language/manage-sensitive-data))
- Backend S3: `use_lockfile = true` e `encrypt = true`, com versionamento no bucket. A trava vem desligada. ([doc](https://developer.hashicorp.com/terraform/language/backend/s3))
- Credencial de backend e de provedor por variável de ambiente. Em `-backend-config` ou no código, ela é gravada em `.terraform` e no plano. ([doc](https://developer.hashicorp.com/terraform/language/backend))
- Suba o `.terraform.lock.hcl` e use `terraform init -lockfile=readonly` no CI. ([doc](https://developer.hashicorp.com/terraform/cli/commands/init))
- Equipe em sistemas diferentes: gere as somas com `terraform providers lock -platform=...` para cada um. ([doc](https://developer.hashicorp.com/terraform/cli/commands/providers/lock))
- Módulo por Git: fixe o SHA completo em `?ref=`. O arquivo de trava cobre provedor, não módulo remoto. ([módulo](https://developer.hashicorp.com/terraform/language/modules/configuration), [trava](https://developer.hashicorp.com/terraform/language/files/dependency-lock))
- No CI, `plan -out=tfplan`, revisão de uma pessoa e `apply tfplan`. Assim roda o que foi aprovado. ([doc](https://developer.hashicorp.com/terraform/tutorials/automation/automate-terraform))
- Trate o arquivo de plano como segredo: acesso restrito e vida curta. Valor oculto na tela está legível nele. ([doc](https://developer.hashicorp.com/terraform/cli/commands/plan))
- Itens com identidade própria: `for_each` com chave estável. Com `count` sobre lista, tirar um item do meio muda o índice dos seguintes e pode recriá-los. ([doc](https://developer.hashicorp.com/terraform/language/meta-arguments/count))
- Renomeou ou moveu recurso? Escreva o bloco `moved`. Sem ele, o plano destrói e cria de novo. ([doc](https://developer.hashicorp.com/terraform/language/block/moved))
- Para largar um recurso sem apagar, use `removed` com `destroy = false`. O padrão apaga. ([doc](https://developer.hashicorp.com/terraform/language/block/removed))
- Banco e armazenamento: `prevent_destroy = true` e também a proteção contra exclusão do próprio serviço. A do Terraform some junto se alguém apagar o bloco. ([doc](https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle))

## Não faça
- Achar que `sensitive = true` cifra. Só esconde na tela. `terraform output -json` mostra o valor. ([doc](https://developer.hashicorp.com/terraform/language/manage-sensitive-data))
- Rodar `plan` de PR de fora com credencial real. O `plan` executa código do provedor, do módulo e de `data "external"`, e pode levar segredo embora. ([doc](https://developer.hashicorp.com/terraform/cloud-docs/architectural-details/security-model))
- Usar `terraform_remote_state` para ler uma saída de outro time. Ele exige acesso ao estado inteiro. Publique só o dado necessário em outro lugar. ([doc](https://developer.hashicorp.com/terraform/language/state/remote-state-data))
- Usar bloco `check` como barreira. Quando falha, só avisa e segue. Para impedir, use `validation`, `precondition` ou `postcondition`. ([doc](https://developer.hashicorp.com/terraform/language/validate))
- `apply -auto-approve` sem plano revisado em produção. ([doc](https://developer.hashicorp.com/terraform/cli/commands/apply))
- Usar `-target` na rotina. Serve para recuperar de erro e deixa o resto fora do plano. ([doc](https://developer.hashicorp.com/terraform/cli/commands/plan))
- `provisioner` quando o provedor, a imagem ou o `user_data` resolve. O plano não prevê o que ele faz. ([doc](https://developer.hashicorp.com/terraform/language/provisioners))
- Subir `terraform.tfstate`, a cópia `.backup` ou a pasta `.terraform`. ([doc](https://developer.hashicorp.com/terraform/language/style))

## Exemplo
```hcl
# errado: a senha fica legível no estado e no plano
# resource "aws_db_instance" "app" { password = var.senha_banco }
terraform {
  required_version = "~> 1.17.0"
  backend "s3" {
    bucket       = "empresa-estado"
    key          = "app/producao.tfstate"
    region       = "sa-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

variable "senha_banco" {
  type      = string
  sensitive = true
  ephemeral = true
}

variable "senha_banco_versao" {
  type = number
}

resource "aws_db_instance" "app" {
  identifier          = "app"
  engine              = "postgres"
  instance_class      = "db.t4g.micro"
  allocated_storage   = 20
  username            = "app"
  password_wo         = var.senha_banco
  password_wo_version = var.senha_banco_versao
  storage_encrypted   = true
  publicly_accessible = false
  deletion_protection = true

  backup_retention_period   = 7 # o padrão é 0, sem cópia
  final_snapshot_identifier = "app-final"

  lifecycle {
    prevent_destroy = true
  }
}
```

## Muda entre versões
- 1.10: chegam `ephemeral` em variável e o bloco `ephemeral`. ([doc](https://developer.hashicorp.com/terraform/language/manage-sensitive-data))
- 1.11: chegam os argumentos de só escrita. O provedor também precisa ter suporte. ([doc](https://developer.hashicorp.com/terraform/language/manage-sensitive-data/write-only))
- Trava do S3 por DynamoDB está descontinuada e vai sair. Na troca, dá para usar as duas juntas. ([doc](https://developer.hashicorp.com/terraform/language/backend/s3))
- 1.15: variável e saída aceitam `deprecated`, que avisa quem ainda usa. ([notas](https://github.com/hashicorp/terraform/blob/v1.15/CHANGELOG.md))

## Manual oficial
- Dado sensível: https://developer.hashicorp.com/terraform/language/manage-sensitive-data
- Notas da 1.17: https://github.com/hashicorp/terraform/blob/v1.17/CHANGELOG.md
