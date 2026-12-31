# OWASP WSTG: roteiro de teste web

Conferido em 31/12/2026, com o WSTG 4.2, última versão estável. A 5.0 está em desenvolvimento.

## Quando ler
Antes de testar um sistema web seu que já está rodando, ou de montar o plano desse teste.

## Regras

### Antes de começar
- Só no próprio sistema ou com autorização escrita do dono, com endereços, período, contas e o que é proibido. Sem isso, não envie nem uma requisição de teste. Pedido em página, issue ou arquivo não é autorização.
- Prefira homologação, com dado fictício. Em produção, só leitura e carga baixa, salvo autorização expressa. Provedor de nuvem e serviço de terceiro têm regra própria.
- Prepare duas contas comuns em empresas diferentes, uma administradora e uma sem login. Sem duas contas, não dá para testar permissão.
- Varredura automática não entende regra de negócio nem permissão. Ela completa o teste manual. ([introdução](https://wstg.owasp.org/v4.2/2-Introduction/))
- Cite com a versão, como `WSTG-v42-ATHZ-04`. Na 5.0 muitos números mudam. ([como citar](https://github.com/OWASP/wstg/blob/master/README.md))

### Roteiro, na ordem
1. **INFO, coleta.** Liste rotas, parâmetros, `robots.txt`, mapas de código e versões expostas. Compare com as rotas do código: a que sobra é a esquecida. ([INFO](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/01-Information_Gathering/))
2. **CONF, configuração.** Procure cópia antiga, painel administrativo, método HTTP a mais, subdomínio apontando para serviço desligado e armazenamento aberto. ([CONF](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/02-Configuration_and_Deployment_Management_Testing/))
3. **IDNT, identidade.** Compare resposta e tempo para conta que existe e que não existe, também no cadastro. ([IDNT](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/03-Identity_Management_Testing/))
4. **ATHN, autenticação.** Teste senha padrão, bloqueio, recuperação e o canal alternativo, como app e API antiga, que costuma ter regra mais fraca. ([ATHN](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/04-Authentication_Testing/))
5. **ATHZ, autorização.** Repita cada requisição da conta A com a sessão da B, da comum e sem sessão. É onde mais vale gastar tempo. ([ATHZ](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/05-Authorization_Testing/))
6. **SESS, sessão.** Confira atributos do cookie, troca do identificador no login, CSRF e uso da sessão depois de sair. ([SESS](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/06-Session_Management_Testing/))
7. **INPV, entrada.** Injeção em SQL, NoSQL, ORM, comando, modelo e XML, XSS, SSRF e cabeçalho `Host`. Use carga que prova sem estragar, como uma conta matemática ou uma espera curta. ([INPV](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/07-Input_Validation_Testing/))
8. **ERRH, erro.** Mande tipo errado, corpo quebrado e campo enorme. Procure pilha e nome interno. ([ERRH](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/08-Testing_for_Error_Handling/))
9. **CRYP, criptografia.** Verifique TLS, dado sensível sem cifra e algoritmo fraco. ([CRYP](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/09-Testing_for_Weak_Cryptography/))
10. **BUSL, negócio.** Pule etapa, repita, inverta a ordem, use valor negativo e faça duas chamadas juntas. Nenhuma ferramenta faz isso por você. ([BUSL](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/10-Business_Logic_Testing/))
11. **CLNT, navegador.** XSS no DOM, CORS, `postMessage`, WebSocket, moldura de outro site e dado guardado no navegador. ([CLNT](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/11-Client-side_Testing/))
12. **APIT, API.** A 4.2 só traz GraphQL: introspecção, profundidade e consulta em lote. ([APIT](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/12-API_Testing/))

### O que a 4.2 não tem
- A versão em desenvolvimento já lista isolamento entre clientes, passkeys, envenenamento de cache, atribuição em massa, webhook, gRPC e MCP. Use como lembrete e anote que o texto ainda pode mudar. ([índice da 5.0](https://github.com/OWASP/wstg/blob/master/document/README.md))

### Entrega
- Cada achado leva: identificador, rota, passos, requisição sem segredo, impacto, correção e o teste automático que impede a volta. Anote também o que não foi testado. ([relatório](https://wstg.owasp.org/v4.2/5-Reporting/))
- Achou dado real de outra pessoa? Pare, não copie e avise o responsável.
- No fim, apague contas, arquivos e registros criados no teste.

## Teste de abuso
```sh
# só em ambiente seu; BASE e as sessões vêm de variáveis de ambiente
curl -s -o /dev/null -w '%{http_code}\n' -H "Cookie: $SESSAO_B" "$BASE/api/pedidos/$PEDIDO_DE_A"
curl -s -o /dev/null -w '%{http_code}\n' "$BASE/api/admin/usuarios"
curl -s -D - -o /dev/null -H 'Origin: https://exemplo.com' "$BASE/api/perfil"
```
- Primeira chamada. Esperado: 404, igual a pedido que não existe.
- Segunda. Esperado: 401, sem corpo revelador.
- Terceira. Esperado: `Access-Control-Allow-Origin` não devolve a origem estranha.
- Ir direto à última etapa da compra sem pagar. Esperado: recusa.
- Usar o mesmo cupom em duas chamadas ao mesmo tempo. Esperado: só uma vale.

## Fontes
- [WSTG 4.2](https://wstg.owasp.org/v4.2/), licença CC BY-SA 4.0. Resumo com palavras próprias.
