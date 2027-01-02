# Como contribuir

Obrigado pelo interesse. Issue e PR podem ser em português ou inglês.

## Antes do PR

1. **Falha de segurança no kit não vai em issue.** Veja [SECURITY.md](SECURITY.md).
2. Mudança grande começa por uma issue: diga o problema, quem sofre com ele e um exemplo fictício.
3. Leia o [AGENTS.md](AGENTS.md). Ele vale para pessoas e para agentes de IA.

## O que ajuda mais

- **Alarme falso:** a linha que a trava recusou sem motivo, reescrita com dado fictício.
- **Falha que passou:** o código inseguro que nenhuma regra viu, e a versão segura ao lado.
- **Guia ou assunto desatualizado:** o trecho e o link oficial que mostra a mudança.

## Regras do PR

- Regra nova leva um caso que acusa e um caso seguro parecido que passa.
- Guia e assunto levam link oficial que você abriu e data de conferência. Escreva com suas palavras.
- Sem dependência nova, sem segredo, sem dado de pessoa ou empresa real.
- Rode `node --test "testes/*.test.mjs"` e cole o resultado, inclusive o que foi pulado.
- Usou IA? Tudo bem. Você precisa conseguir explicar cada linha.

## Licença da contribuição

Você pode copiar e alterar o kit para preparar um PR para este repositório. Ao enviar, você continua sendo o autor e autoriza o uso da contribuição no kit, como diz o item 5 da [licença](LICENSE). Para qualquer outra alteração, peça autorização por issue.

## Versões

O projeto usa [versionamento semântico](https://semver.org/lang/pt-BR/). Enquanto estiver em 0.x, a do meio pode mudar comportamento.

| Muda | Número |
|---|---|
| Trava nova que pode reprovar projeto que passava, ou arquivo que muda de lugar | do meio |
| Correção, guia ou assunto novo | do fim |

Quem mantém o projeto cria a etiqueta `vX.Y.Z` depois do merge, com o trecho do [CHANGELOG.md](CHANGELOG.md).
