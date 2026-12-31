# Google Cloud

Conferido em 31/12/2026, para o serviço na data (IAM, Cloud Run, Cloud Storage, Secret Manager e Pub/Sub).

## Faça
- Crie uma conta de serviço por aplicação e informe-a no deploy. Sem isso, o Cloud Run usa a conta padrão do Compute Engine, que pode ter o papel Editor no projeto. ([doc](https://docs.cloud.google.com/run/docs/securing/service-identity))
- No código, use as credenciais padrão do ambiente (ADC). Fora do Google Cloud, use Workload Identity Federation, sem arquivo de chave. ([doc](https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys))
- Federação com GitHub: ponha condição de atributo no provedor. O emissor é o mesmo para todos os clientes do GitHub. ([doc](https://docs.cloud.google.com/iam/docs/best-practices-for-using-workload-identity-federation))
- Nessa condição, compare `repository_id` e `repository_owner_id`. Nome de repositório ou organização apagado pode ser registrado por outra pessoa. ([doc](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines))
- Um provedor por pool de identidade. Dois provedores no mesmo pool podem gerar o mesmo `google.subject`. ([doc](https://docs.cloud.google.com/iam/docs/best-practices-for-using-workload-identity-federation))
- Cloud Run atrás de balanceador: use `--ingress internal-and-cloud-load-balancing`. O padrão aceita a internet inteira, inclusive pela URL `run.app`. ([doc](https://docs.cloud.google.com/run/docs/securing/ingress))
- Chamada entre serviços: envie token de identidade com `aud` igual à URL do serviço ou à audiência própria configurada. Domínio personalizado não vale como `aud`. ([doc](https://docs.cloud.google.com/run/docs/authenticating/service-to-service))
- Atrás do IAP, valide a assinatura, o `iss` e o `aud` de `x-goog-iap-jwt-assertion`. ([doc](https://docs.cloud.google.com/iap/docs/signed-headers-howto))
- Push do Pub/Sub: valide o JWT e confira também `email` e `email_verified`. ([doc](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions))
- Bucket: ligue acesso uniforme, que desativa as ACLs por objeto ([doc](https://docs.cloud.google.com/storage/docs/uniform-bucket-level-access)), e `public access prevention` em `enforced` ([doc](https://docs.cloud.google.com/storage/docs/public-access-prevention)).
- URL assinada: validade curta. Quem tiver o link usa, e o limite é de 7 dias. ([doc](https://docs.cloud.google.com/storage/docs/access-control/signed-urls))
- Secret Manager: dê acesso por segredo, não no projeto, e cite o número da versão em vez de `latest`. ([doc](https://docs.cloud.google.com/secret-manager/docs/best-practices))
- Ligue os logs de acesso a dados nos serviços sensíveis. Quase todos vêm desligados. ([doc](https://docs.cloud.google.com/logging/docs/audit/configure-data-access))

## Não faça
- Dar papel básico em produção: Owner, Editor e Viewer, ou os novos `roles/admin`, `roles/writer` e `roles/reader`. Use papel predefinido no recurso. ([doc](https://docs.cloud.google.com/iam/docs/roles-overview))
- Confiar em `x-goog-authenticated-user-email`: esse cabeçalho não é assinado, e quem desvia do balanceador o forja. ([doc](https://docs.cloud.google.com/iap/docs/signed-headers-howto))
- Pôr segredo em metadado de VM: todo processo que alcança o servidor de metadados lê. ([doc](https://docs.cloud.google.com/compute/docs/metadata/overview))
- Contar com URL assinada barrada por `public access prevention`: ela continua funcionando. ([doc](https://docs.cloud.google.com/storage/docs/public-access-prevention))
- Aceitar JSON de credencial enviado por cliente sem validar: ele pode apontar para endereço do atacante. ([doc](https://docs.cloud.google.com/docs/authentication/client-libraries#external-credentials))
- Mandar chave de API na URL. Use o cabeçalho `x-goog-api-key` e restrinja a chave. ([doc](https://docs.cloud.google.com/docs/authentication/api-keys-best-practices))

## Exemplo
```js
import { OAuth2Client } from 'google-auth-library';
const cliente = new OAuth2Client();

// errado: aceita token de qualquer conta Google e não confere a audiência
// const { payload } = await cliente.verifyIdToken({ idToken });
export async function conferirPush(req) {
  const [tipo, idToken] = (req.headers.authorization ?? '').split(' ');
  const audience = process.env.PUSH_AUDIENCE;
  const conta = process.env.PUSH_SERVICE_ACCOUNT;
  if (tipo !== 'Bearer' || !idToken || !audience || !conta) throw new Error('push recusado');
  const ticket = await cliente.verifyIdToken({ idToken, audience });
  const dados = ticket.getPayload();
  if (dados?.email !== conta || dados.email_verified !== true) throw new Error('push recusado');
}
```

## Muda entre versões
- Organização criada desde 03/05/2024 já nasce com bloqueio de chave de conta de serviço, sem Editor automático e com acesso uniforme em bucket. Em organização antiga, ligue essas políticas. ([doc](https://docs.cloud.google.com/resource-manager/docs/manage-baseline-constraints))
- Outubro de 2026: `roles/admin`, `roles/writer` e `roles/reader` ficam disponíveis para todos. Regra que só procura Owner e Editor deixa passar. ([notas](https://docs.cloud.google.com/iam/docs/release-notes))
- Serviço público no Cloud Run: o caminho recomendado hoje é `--no-invoker-iam-check`. Procure essa opção na revisão, não só `allUsers`. ([doc](https://docs.cloud.google.com/run/docs/authenticating/public))
- Acesso uniforme ligado por 90 dias seguidos não pode mais ser desligado. ([doc](https://docs.cloud.google.com/storage/docs/uniform-bucket-level-access))

## Manual oficial
- [Contas de serviço](https://docs.cloud.google.com/iam/docs/best-practices-service-accounts)
- [Notas do Cloud Run](https://docs.cloud.google.com/run/docs/release-notes)
