---
name: revisar-seguranca
description: Revisão de segurança do código alterado, com prova para cada achado. Use antes de entregar, abrir PR ou publicar mudança que toque login, permissão, dinheiro, dado pessoal, entrada externa, mobile ou infraestrutura.
---

# Revisar segurança

Quem revisa não é quem escreveu. No Claude Code, chame o agente `revisor-seguranca`. No Codex, use um subagente ou uma sessão nova. Entregue a ele o objetivo da mudança, a lista de arquivos, o diff completo (com as linhas removidas) e o resultado da varredura, sem a sua conclusão. No Claude Code ele só lê: não roda comando nem vê o histórico. Se não der, revise você e diga que não foi independente.

1. Rode `node .securecode/guard/varrer.mjs --alterados`. Se já houve commit na branch, rode também com `--base origin/main` (troque pela branch de destino), porque `--alterados` só vê o que ainda não teve commit. "0 arquivo(s) lido(s)" não é aprovação. A varredura acha padrão conhecido. Ela não enxerga falha de permissão nem de regra de negócio: isso é trabalho da revisão.
2. Rode `node .securecode/guard/fluxo.mjs`. Ele usa o Opengrep para seguir a entrada de um arquivo a outro. Se sair com 2, a análise não rodou: diga isso, não trate como aprovação. `AUZ-001` é pista, não prova: abra a rota e confira o dono. Depois, para cada entrada nova (rota, formulário, link, mensagem, arquivo), siga você o dado até o uso final.
3. Confira, nesta ordem:
   - **Permissão:** toda rota confere login, papel e dono no servidor? Troque o identificador mentalmente.
   - **Entrada:** SQL, comando, HTML, caminho, URL e desserialização.
   - **Sessão, token e segredo.**
   - **Negócio:** valor negativo, repetição, corrida entre duas chamadas, passo pulado.
   - **Vazamento:** campo a mais na resposta, erro, log.
   - **Correção:** erro engolido, permissão sem `await`, `return` em `finally`, condição sempre verdadeira, regra de segurança copiada, teste que não confere nada (`.securecode/regras/codigo-correto.md`).
   - **Mobile:** armazenamento, link de abertura, WebView, componente exportado.
   - **Entrega:** dependência nova (`node .securecode/guard/versoes.mjs`), CI, contêiner.
4. Achado só vale com caminho completo: quem ataca, por onde entra, o que consegue. Sem isso, marque como dúvida.
5. Relate por gravidade: arquivo e linha, o ataque, o impacto, a correção, e o requisito do ASVS quando houver (`node .securecode/guard/asvs.mjs --buscar`). Se não achou nada, diga o que foi lido e o que ficou fora.
6. Corrigiu? Escreva o teste que falhava antes e passa depois, e revise de novo só a correção.
