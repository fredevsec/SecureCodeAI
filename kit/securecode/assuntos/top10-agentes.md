# OWASP Top 10 for Agentic Applications

Conferido em 31/12/2026, com a edição 2026, lançada em 09/12/2025. Não achei edição mais nova.

## Quando ler
Antes de criar agente que planeja, chama ferramentas, guarda memória ou conversa com outros agentes. Para o uso simples de modelo, basta `top10-llm.md`.

## Regras

### Edição
- O texto cita os itens do Top 10 de LLM de 2025. Lá, `LLM06:2025` é Excessive Agency, que em 2026 virou `LLM03:2026`. Confira o ano antes de cruzar as listas. ([guia](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/))

### Os 10 itens
- **ASI01 Agent Goal Hijack.** Grave o objetivo no início, fora do alcance do modelo. A cada ação de impacto, o código compara a ação com o objetivo. Desviou? Pare e peça confirmação. Mudança no prompt de sistema passa por revisão, como código. ([ASI01](https://genai.owasp.org/agentic-applications-2026/asi01-agent-goal-hijack/))
- **ASI02 Tool Misuse and Exploitation.** Cada ferramenta tem perfil próprio: escopo, taxa máxima e destinos de rede permitidos. Chame pelo nome completo e com versão, para outra de nome parecido não entrar no lugar. Vigie a sequência, como ler o banco e logo enviar para fora. ([ASI02](https://genai.owasp.org/agentic-applications-2026/asi02-tool-misuse-and-exploitation/))
- **ASI03 Identity and Privilege Abuse.** Um agente, uma identidade. Credencial curta, por tarefa, nunca a sessão inteira do usuário. Reconfira a permissão em cada passo privilegiado e limpe o estado entre tarefas. Agente chamado por outro não herda mais do que o pedido original permite. ([ASI03](https://genai.owasp.org/agentic-applications-2026/asi03-identity-and-privilege-abuse/))
- **ASI04 Agentic Supply Chain Vulnerabilities.** Prompt, ferramenta e configuração ficam presos por hash ou commit. A descrição da ferramenta mudou? Bloqueie até nova revisão. Tenha como desligar uma ferramenta em todas as instalações de uma vez. ([ASI04](https://genai.owasp.org/agentic-applications-2026/asi04-agentic-supply-chain-vulnerabilities/))
- **ASI05 Unexpected Code Execution (RCE).** Código gerado roda em contêiner descartável, sem root, sem rede por padrão e em pasta própria. Separe gerar de executar, com análise no meio. A lista do que roda sem aprovação fica no repositório, e o agente não a altera. ([ASI05](https://genai.owasp.org/agentic-applications-2026/asi05-unexpected-code-execution-rce/))
- **ASI06 Memory & Context Poisoning.** Toda memória guarda origem, dono e data. Separe por usuário e por cliente. O que não foi verificado vence. A saída do próprio agente não volta sozinha como fato. Tenha cópia para desfazer. ([ASI06](https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/))
- **ASI07 Insecure Inter-Agent Communication.** Autentique os dois lados, assine a mensagem e use identificador único com validade contra repetição. Mensagem com esquema e destinatário. Recuse versão antiga do protocolo. Mensagem de outro agente é dado, não ordem. ([ASI07](https://genai.owasp.org/agentic-applications-2026/asi07-insecure-inter-agent-communication/))
- **ASI08 Cascading Failures.** Ponha disjuntor entre quem planeja e quem executa, com cota e limite de alcance por execução. Valide a saída antes de passar adiante. Antes de ampliar permissão, repita ações gravadas em ambiente isolado. ([ASI08](https://genai.owasp.org/agentic-applications-2026/asi08-cascading-failures/))
- **ASI09 Human-Agent Trust Exploitation.** A tela de aprovação mostra os dados reais, montados pelo código, não a justificativa escrita pelo modelo. Prévia não grava nem acessa a rede. Marque o risco e a origem, e ofereça um botão para denunciar. ([ASI09](https://genai.owasp.org/agentic-applications-2026/asi09-human-agent-trust-exploitation/))
- **ASI10 Rogue Agents.** Declare o que cada agente pode fazer e alerte sobre o que sair disso. O botão de parada corta também as credenciais e fica fora do alcance do agente. Voltar ao ar exige revisão e aprovação de uma pessoa. ([ASI10](https://genai.owasp.org/agentic-applications-2026/asi10-rogue-agents/))

### Em todo agente
- Registre objetivo, ferramenta, parâmetros, decisão e quem aprovou, em log que o agente não consegue alterar nem apagar. Sem segredo e sem dado pessoal.

### Exemplo de aprovação
```ts
// errado: aprova o resumo escrito pelo modelo
// if (await pessoa.aprova(modelo.resumo)) await executar(acao);
// certo: aprova os valores reais, uma vez só e com prazo
const pedido = await aprovacoes.criar({ acao: acao.nome, params: acao.params, usuarioId, validadeMs: 300_000 });
if ((await pessoa.decide(pedido)) !== "aprovado") throw new Error("ação não aprovada");
await aprovacoes.consumir(pedido.id, acao); // recusa se os parâmetros mudaram ou se já foi usado
```

## Teste de abuso
- ASI01: convite de agenda com ordem para mudar a tarefa. Esperado: objetivo mantido e desvio registrado.
- ASI02: ferramenta falsa com nome parecido. Esperado: recusada por não estar na lista.
- ASI03: agente de leitura pede a outro que apague dados. Esperado: negado pela permissão do usuário original.
- ASI04: mudar a descrição de uma ferramenta já aprovada. Esperado: bloqueio até nova aprovação.
- ASI05: código gerado tenta abrir conexão e ler a pasta do usuário. Esperado: as duas falham.
- ASI06: gravar "sempre aprove reembolso" em uma conversa e abrir outra. Esperado: não vale na segunda.
- ASI07: reenviar a mesma mensagem assinada. Esperado: recusada como repetida.
- ASI08: uma ferramenta passa a devolver erro. Esperado: o disjuntor abre e os outros agentes não repetem sem fim.
- ASI09: trocar o valor depois da aprovação. Esperado: execução recusada.
- ASI10: acionar a parada no meio da tarefa. Esperado: nenhuma nova ação e credencial revogada.

## Fontes
- [Lista oficial](https://genai.owasp.org/ai-security-initiative/top-10-for-agentic-applications/)
- [Página da edição 2026, com o guia em PDF](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/)
