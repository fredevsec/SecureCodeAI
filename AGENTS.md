# SecureCodeAI: para quem desenvolve o kit

- `kit/` é o que vai para os projetos. `instalar.mjs` monta os destinos a partir dele. Regras e skills têm uma fonte só: não crie cópia para cada agente.
- Node 22 ou mais novo, só biblioteca padrão. Sem dependência. Só `versoes.mjs` acessa a rede, e só os endereços da lista `HOSTS`.
- Trava falha fechada: qualquer erro no hook sai com código 2.
- Regra nova em `kit/securecode/guard/regras.mjs` exige, em `testes/regras.test.mjs`, um caso que acusa e um caso seguro parecido que passa. Repetição com limite, para texto hostil não travar.
- Regra nova em `kit/securecode/opengrep/` exige, em `testes/fluxo/`, a linha falha marcada com `FALHA FLX-000` e a versão segura ao lado. Escreva a regra do zero: as prontas do Semgrep e do Opengrep têm licença restrita.
- Guia em `kit/securecode/guias/` só com regra própria da tecnologia, escrita com as nossas palavras e com o link da fonte oficial lida. Mudou o guia? Atualize a data. Guia novo entra na lista de `kit/instrucoes.md`.
- Assunto em `kit/securecode/assuntos/` segue a mesma ideia: palavras nossas, fonte lida, data. Norma com licença restrita (CIS, PCI) só é resumida e apontada.
- `kit/securecode/modelos/ci-extra.yml` nunca é instalado em `.github/`. Quem copia é a pessoa.
- Mudança que chega a quem usa o kit entra no `CHANGELOG.md`.
- `kit/securecode/asvs/` é CC BY-SA 4.0. Mantenha a atribuição.
- Achado nunca mostra o valor encontrado.
- Segredo falso em teste é montado em partes, como em `testes/apoio.mjs`.
- Ação de CI só com SHA completo. Ferramenta baixada só com SHA-256.
- Mudou a superfície de ataque? Atualize `docs/modelo-de-ameacas.md`.
- Texto em português do Brasil, curto. Nunca prometa "sem vulnerabilidades".
- Rode `node --test "testes/*.test.mjs"` e informe o resultado real. Sem o Opengrep no PATH, os testes de fluxo são pulados: diga isso. Commit, push e PR só com pedido.
