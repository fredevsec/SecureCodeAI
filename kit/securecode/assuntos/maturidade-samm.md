# Maturidade com OWASP SAMM

Conferido em 31/12/2026, com OWASP SAMM 2.2.0 (julho de 2026).

## Quando ler
Quando pedirem para medir o time, montar um plano de melhoria ou responder "qual é o nosso nível". SAMM mede o processo do time. Não mede se um sistema está seguro.

## Regras

### Como a nota funciona
- São 5 funções, 15 práticas e 2 fluxos por prática ([modelo](https://owaspsamm.org/model/)). Cada fluxo tem uma pergunta por nível, do 1 ao 3. São 90 perguntas.
- Cada pergunta traz critérios de qualidade. Faltou um critério, a resposta é "Não", mesmo que o time faça uma parte ([avaliação](https://owaspsamm.org/assessment/)).
- Atendeu a todos os critérios? A resposta mede a cobertura: 0,25 para algumas aplicações, 0,5 para metade ou mais, 1 para a maioria ou todas ([respostas](https://raw.githubusercontent.com/owaspsamm/core/v2.2.0/model/answer_sets/A.yml)). O texto da opção muda conforme a pergunta.
- Na [planilha oficial](https://github.com/owaspsamm/core/releases/tag/v2.2.0), cada nível é a média dos dois fluxos. A prática soma os três níveis, de 0 a 3. A função é a média das suas três práticas.
- A soma aceita nível 2 sem nível 1. Se aparecer, mostre: costuma ser resposta errada.
- Mostre as 15 notas. A média geral esconde uma prática zerada.

### As 15 práticas
Pergunta inicial resumida. A coluna de prova é sugestão deste kit.

| Prática | Nível 1 quer saber | Prova possível |
|---|---|---|
| [Strategy & Metrics](https://owaspsamm.org/model/governance/strategy-and-metrics/) | Risco aceito e métricas definidos? | Documento de risco, painel |
| [Policy & Compliance](https://owaspsamm.org/model/governance/policy-and-compliance/) | Política comum e obrigações mapeadas? | Política, lista de leis |
| [Education & Guidance](https://owaspsamm.org/model/governance/education-and-guidance/) | Treino e referência de segurança por time? | Lista de presença, nomes |
| [Threat Assessment](https://owaspsamm.org/model/design/threat-assessment/) | Aplicações classificadas e ameaças modeladas? | Modelo de ameaças datado |
| [Security Requirements](https://owaspsamm.org/model/design/security-requirements/) | Requisitos no projeto e com fornecedor? | Tarefas, contrato |
| [Secure Architecture](https://owaspsamm.org/model/design/secure-architecture/) | Princípios no desenho e tecnologias avaliadas? | Registro de decisão |
| [Secure Build](https://owaspsamm.org/model/implementation/secure-build/) | Construção descrita e dependências conhecidas? | CI, arquivo de trava, SBOM |
| [Secure Deployment](https://owaspsamm.org/model/implementation/secure-deployment/) | Implantação repetível e segredo restrito? | Fluxo, permissões do cofre |
| [Defect Management](https://owaspsamm.org/model/implementation/defect-management/) | Falhas registradas e medidas? | Fila com dono e prazo |
| [Architecture Assessment](https://owaspsamm.org/model/verification/architecture-assessment/) | Arquitetura revisada contra ameaças? | Ata, achados |
| [Requirements-driven Testing](https://owaspsamm.org/model/verification/requirements-driven-testing/) | Controles testados e entrada aleatória? | Teste de abuso, fuzzing |
| [Security Testing](https://owaspsamm.org/model/verification/security-testing/) | Varredura e revisão manual do que é crítico? | Relatórios, achados tratados |
| [Incident Management](https://owaspsamm.org/model/operations/incident-management/) | Log analisado e incidente respondido? | Registro, ensaio |
| [Environment Management](https://owaspsamm.org/model/operations/environment-management/) | Configuração reforçada e correção aplicada? | Base de configuração, versões |
| [Operational Management](https://owaspsamm.org/model/operations/operational-management/) | Dado protegido e sistema velho removido? | Inventário, desligamentos |

### Passo a passo
O guia oficial tem [seis passos](https://owaspsamm.org/docs/getting-started/).

1. **Preparar:** escolha o escopo (empresa, time ou produto), quem responde e a versão do SAMM. Liste as aplicações, porque a cobertura é uma fração delas.
2. **Avaliar:** entreviste quem faz, não só quem chefia. Para cada "Sim", anote a prova e a data. Use a planilha oficial.
3. **Definir a meta:** escolha por risco. Nível 3 em tudo não é objetivo.
4. **Planejar:** poucas práticas por fase, com dono, prazo e prova esperada. Comece pelo zero que mais expõe o negócio.
5. **Implantar:** a melhoria vira parte do fluxo, como trava no CI ou modelo de PR.
6. **Espalhar:** leve às outras aplicações e meça o uso.

- Os quatro primeiros passos são de planejamento e cabem em um ou dois dias de uma pessoa ([guia](https://owaspsamm.org/docs/getting-started/)).
- Repita com o mesmo escopo e a mesma versão. Mudou um deles? Diga, porque a comparação perde valor.
- Cuidado ao se comparar com o mercado: a base pública tinha só 30 conjuntos em 2024, a maioria de empresa grande ([benchmark](https://owaspsamm.org/benchmark/)).

### Limite do agente
- O agente lê o repositório e aponta prova. Não responde pelo time: treino, política e risco aceito não estão no código.
- Sem prova, escreva "sem prova". Não troque por "Sim" nem por "Não" sem perguntar.
- Instalar o SecureCodeAI não dá nota. Conta o uso real, nas aplicações do escopo.

## Exemplo

```text
prática: Secure Build | fluxo: B | nível: 1
critérios atendidos: todos | cobertura: 3 de 8 aplicações | valor: 0,25
prova: SBOM da versão 1.8.2, 12/12/2026 | quem respondeu: papel, não nome
```

## Teste de abuso
Sinais de nota falsa. Cada um pede que a resposta seja revista antes de publicar.

- "Sim" sem prova, ou com prova sem data: volta para "sem prova".
- Critério de qualidade ignorado: a resposta vira "Não".
- Documento criado na semana da avaliação e nunca usado: peça um caso real anterior.
- "Todas as aplicações", mas a lista de aplicações não existe: cobertura desconhecida.
- Escolha três aplicações ao acaso. Se uma não segue a prática, "todas" cai.
- Ferramenta ligada com achados que ninguém abre: há varredura, falta tratamento.
- Chefia responde "Sim" e quem desenvolve não conhece o processo: vale a prática.
- Nota subiu e o escopo encolheu: compare de novo com o escopo antigo.
- Nível 3 alto com nível 1 baixo no mesmo fluxo: refaça a entrevista.
- Todas as práticas com a mesma nota: sinal de preenchimento em bloco.
- Nota ligada a bônus ou venda: peça revisão de alguém de fora do time.
- Incidente grave recente e nota máxima em Incident Management: confira o relatório.

## Fontes
- [Modelo SAMM](https://owaspsamm.org/model/)
- [Avaliação e planilha](https://owaspsamm.org/assessment/)
- [Guia de início](https://owaspsamm.org/docs/getting-started/)
- [Versão 2.2.0](https://github.com/owaspsamm/core/releases/tag/v2.2.0)
