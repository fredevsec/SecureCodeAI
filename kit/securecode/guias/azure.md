# Azure

Conferido em 31/12/2026, para o serviço na data (Entra ID, Storage, Key Vault, App Service, Functions 4 e Azure SQL).

## Faça
- Em produção, use `ManagedIdentityCredential`. `DefaultAzureCredential` tenta várias fontes, e a que vence pode não ser a esperada. ([doc](https://learn.microsoft.com/en-us/dotnet/azure/sdk/authentication/best-practices))
- Se mantiver `DefaultAzureCredential`, defina `AZURE_TOKEN_CREDENTIALS=prod` e exija a variável com `requiredEnvVars`. ([doc](https://learn.microsoft.com/en-us/azure/developer/javascript/sdk/authentication/credential-chains))
- Storage: ponha `AllowSharedKeyAccess` em `false`. Sem valor definido, a chave da conta é aceita. ([doc](https://learn.microsoft.com/en-us/azure/storage/common/shared-key-authorization-prevent))
- Link temporário: SAS de delegação de usuário, assinado com Entra ID, só com a permissão usada e validade curta. ([doc](https://learn.microsoft.com/en-us/azure/storage/common/storage-sas-overview))
- Defina `MinimumTlsVersion` na conta de Storage criada por CLI, PowerShell ou modelo. Só o portal já preenche 1.2. ([doc](https://learn.microsoft.com/en-us/azure/storage/common/transport-layer-security-configure-minimum-version))
- Key Vault com RBAC e um cofre por aplicação e ambiente. Para a aplicação, basta `Key Vault Secrets User`. ([doc](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-guide))
- Ligue a proteção contra expurgo no cofre. A exclusão reversível já vem ligada, essa proteção não. ([doc](https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview))
- API com token do Entra: confira `aud`, `tid`, o sujeito e a permissão (`scp` ou `roles`). A chave do usuário é `tid` mais `oid`. ([doc](https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation))
- GitHub Actions: credencial federada do tipo Environment, com aprovação no ambiente. O valor precisa ser igual ao do workflow. ([doc](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-create-trust))
- Origem atrás do Front Door: aceite só a etiqueta `AzureFrontDoor.Backend` e confira também o `X-Azure-FDID`. ([doc](https://learn.microsoft.com/en-us/azure/frontdoor/origin-security))
- App Service: desligue a autenticação básica de FTP e de SCM. ([doc](https://learn.microsoft.com/en-us/azure/app-service/configure-basic-auth-disable))
- Restrinja também o site SCM (Kudu), que tem regras de rede próprias. ([doc](https://learn.microsoft.com/en-us/azure/app-service/app-service-ip-restrictions))
- Azure SQL: ligue a autenticação só por Entra ID, que desativa login com senha SQL. ([doc](https://learn.microsoft.com/en-us/azure/azure-sql/database/authentication-azure-ad-only-authentication?view=azuresql))

## Não faça
- Tratar chave de função como login. Ela só dificulta o acesso. Autentique quem chama e decida pela identidade. ([doc](https://learn.microsoft.com/en-us/azure/azure-functions/security-concepts))
- Entregar a chave `_master` a cliente ou terceiro: dá acesso administrativo ao app. Sem uso de `/admin`, ligue `functionsRuntimeAdminIsolationEnabled`. ([doc](https://learn.microsoft.com/en-us/azure/azure-functions/function-keys-how-to))
- Confiar no teste local de `authLevel`: fora de contêiner, a execução local não exige chave. ([doc](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-http-webhook-trigger))
- Achar que a autenticação embutida do App Service autoriza. Por padrão, qualquer usuário do seu tenant obtém token. ([doc](https://learn.microsoft.com/en-us/azure/app-service/overview-authentication-authorization))
- Decidir acesso por `email`, `preferred_username`, `unique_name` ou `upn`: podem mudar ou ser controlados por outra pessoa. ([doc](https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation))
- Ligar "Allow Azure services" (regra `0.0.0.0`) no Azure SQL: abre para recursos de outros clientes do Azure. ([doc](https://learn.microsoft.com/en-us/azure/azure-sql/database/firewall-configure?view=azuresql))
- Dar Contributor em cofre com política de acesso antiga: a pessoa pode liberar os segredos para si. ([doc](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-guide))

## Exemplo
```js
import { ManagedIdentityCredential } from '@azure/identity';
import { BlobServiceClient, BlobSASPermissions, SASProtocol, generateBlobSASQueryParameters } from '@azure/storage-blob';

// errado: a chave da conta assina e dá acesso a tudo
// const cred = new StorageSharedKeyCredential(conta, process.env.STORAGE_KEY);
export async function linkLeitura(conta, containerName, blobName) {
  // antes de chamar, confira se o usuário da sessão é dono do arquivo
  const cred = new ManagedIdentityCredential({ clientId: process.env.AZURE_CLIENT_ID });
  const servico = new BlobServiceClient(`https://${conta}.blob.core.windows.net`, cred);
  const startsOn = new Date(Date.now() - 5 * 60_000);
  const expiresOn = new Date(Date.now() + 5 * 60_000);
  const chave = await servico.getUserDelegationKey(startsOn, expiresOn);
  const sas = generateBlobSASQueryParameters({
    containerName, blobName, startsOn, expiresOn,
    permissions: BlobSASPermissions.parse('r'), protocol: SASProtocol.Https,
  }, chave, conta);
  return `${servico.getContainerClient(containerName).getBlobClient(blobName).url}?${sas}`;
}
```

## Muda entre versões
- Key Vault, API 2026-02-01: cofre novo nasce com RBAC. Cofre antigo não muda sozinho, e `enableRbacAuthorization` nulo ainda é política de acesso. ([doc](https://learn.microsoft.com/en-us/azure/key-vault/general/access-control-default))
- Functions: o suporte ao runtime 1.x acabou em 14/09/2026 e ao modelo .NET no mesmo processo em 10/11/2026. Use 4.x com processo isolado. ([doc](https://learn.microsoft.com/en-us/azure/azure-functions/functions-versions))
- Referência ao Key Vault sem versão pega a mais nova em até 24 horas. Na troca, mantenha o segredo antigo válido até lá ou reinicie pela configuração. ([doc](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references))

## Manual oficial
- [Segurança do Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/security-recommendations)
- [Segurança do Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/general/secure-key-vault)
