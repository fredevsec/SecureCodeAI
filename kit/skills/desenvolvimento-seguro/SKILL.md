---
name: desenvolvimento-seguro
description: Ciclo de desenvolvimento seguro (OWASP SAMM + SSDLC) para web, API e mobile. Use antes de criar ou mudar qualquer código, tela, rota, app, script ou infraestrutura, e ao fechar a entrega.
---

# Desenvolvimento seguro

Cada etapa acompanha o tamanho da mudança. Numa linha, cada uma pode ser uma frase. Nenhuma é pulada.

1. **Requisitos.** O que muda, dado tocado, quem pode usar, o que não pode acontecer. Transforme cada "não pode" em um requisito que dê para testar. Cite os requisitos do ASVS que valem para a mudança (`node .securecode/guard/asvs.mjs --nivel 2 --capitulo V6`, ou `--buscar`). Nível 1 é o mínimo, 2 é o alvo de quem trata dado pessoal ou dinheiro, 3 é para risco alto.
2. **Ameaças.** STRIDE mais abuso do negócio, cada ameaça com a defesa. Função nova com login, dinheiro, dado pessoal, upload ou integração: use a skill `modelar-ameacas`.
3. **Design.** Leia a regra da área em `.securecode/regras/` e o guia da tecnologia em `.securecode/guias/`. Dinheiro, vários clientes, dado pessoal, login ou IA: leia também o assunto em `.securecode/assuntos/`. Diga onde valida, onde confere permissão, onde fica o segredo e como falha.
4. **Implementação.** Comece pela defesa: esquema de entrada, permissão, depois a função. Use os recursos do framework. Conferiu a API da biblioteca na documentação da versão instalada?
5. **Verificação.** Teste do caso que passa e de cada abuso da etapa 2. Rode os testes, `node .securecode/guard/varrer.mjs --alterados` (se já houve commit, também `--base <branch de destino>`) e `node .securecode/guard/versoes.mjs` se mexeu em dependência. Mudança sensível: skill `revisar-seguranca`.
6. **Liberação.** Só com pedido da pessoa. Diga como voltar atrás. Merge e deploy são da pessoa.
7. **Operação.** O que conferir depois do deploy, que alerta existe e o que fazer se der errado (`.securecode/assuntos/incidente.md`).

## Projeto novo

Antes da primeira função, deixe pronto: `.gitignore` com `.env`, configuração que para se faltar segredo, tratamento de erro neutro, login exigido por padrão, validação de entrada, limite de requisições, cabeçalhos de segurança (web), armazenamento seguro de token (mobile), log sem dado pessoal, arquivo de trava das dependências e testes no CI. Escolha a versão de cada dependência com `node .securecode/guard/versoes.mjs npm:nome`.

## Quadro de fechamento

```markdown
### SAMM + SSDLC
| Etapa | Como foi atendida |
|---|---|
| Requisitos | |
| Ameaças | |
| Design | |
| Implementação | |
| Verificação | testes: N passaram, N falharam. Varredura: N bloqueios. Fluxo: N bloqueios ou não rodou. ASVS: requisitos conferidos. Revisão: |
| Liberação | |
| Operação | |

**Pendente ou não verificado:**
```

Preencha só com o que aconteceu. Teste que não rodou aparece como não rodado.
