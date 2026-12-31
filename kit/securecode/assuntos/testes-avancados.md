# Fuzzing, propriedades e mutação

Conferido em 31/12/2026, com a documentação de Go, cargo-fuzz, Atheris, Jazzer, fast-check, Hypothesis, Schemathesis, StrykerJS, PIT, mutmut e cargo-mutants.

## Quando ler
Antes de testar leitor de formato, cálculo de dinheiro, permissão ou fluxo com estados, e quando a cobertura é alta mas falhas passam.

## Regras

### Qual usar
| Dúvida | Técnica |
|---|---|
| Entrada estranha derruba ou trava? | Fuzzing |
| A regra vale para qualquer valor? | Propriedade |
| Meus testes percebem um erro no código? | Mutação |

- Comece por propriedade: roda junto dos testes comuns. Fuzzing vale onde entra byte ou texto de fora. Mutação vem por último, no código crítico que já tem teste.
- Nenhuma das três prova ausência de falha. Informe o que rodou, por quanto tempo e com qual semente.

### Fuzzing
- O alvo é rápido, sem estado guardado e sem sorteio próprio. Senão a falha não se repete ([Go](https://go.dev/doc/security/fuzz/)).
- Só "não caiu" acha pouco. Confira também uma regra: ler, escrever e ler de novo dá o mesmo valor.
- Não engula todo erro no alvo. Aceite só a recusa esperada e deixe o resto falhar.
- Entrada que quebrou vira teste fixo no repositório. Em Go ela já fica em `testdata/fuzz` e roda no `go test` comum ([Go](https://go.dev/doc/security/fuzz/)). Revise antes: não pode ter dado real.
- `go test -fuzz` roda sem fim se nada falhar ([Go](https://go.dev/doc/security/fuzz/)). Ponha `-fuzztime` no CI.
- Curto no PR e longo agendado. O ClusterFuzzLite faz os dois ([doc](https://google.github.io/clusterfuzzlite/)).
- libFuzzer só recebe correção de falha importante, sem recurso novo ([LLVM](https://llvm.org/docs/LibFuzzer.html)). Pese isso em projeto C ou C++ novo.
- Leitura: o que importa é achar caminho novo. Muitas execuções sem caminho novo pedem exemplos iniciais melhores.

### Propriedade
- Boas propriedades: ida e volta, nada some nem é criado (soma dos saldos), repetir não muda, ordem não importa, usuário A nunca lê dado de B.
- Não copie a conta do código para dentro do teste. O modelo deve ser mais simples que o sistema ([fast-check](https://fast-check.dev/docs/guides/model-based-testing/)).
- Gere o valor certo em vez de filtrar. Filtro que descarta quase tudo testa pouco.
- O padrão é 100 casos no [fast-check](https://fast-check.dev/docs/introduction/what-is-property-based-testing/) e no [Hypothesis](https://hypothesis.readthedocs.io/en/latest/tutorial/settings.html). Suba em dinheiro e permissão.
- Falhou? Guarde o caso menor como exemplo fixo. No Hypothesis use `@example`, porque o banco local pode ser invalidado e `@reproduce_failure` não vale entre versões ([doc](https://hypothesis.readthedocs.io/en/latest/tutorial/replaying-failures.html)).
- Não rode de novo até passar. Falha que some costuma ser estado compartilhado ou corrida.
- Fluxo com estados: gere sequências de ações ([Hypothesis](https://hypothesis.readthedocs.io/en/latest/stateful.html)). Corrida em JavaScript: `fc.scheduler()` troca a ordem das promessas ([fast-check](https://fast-check.dev/docs/guides/race-conditions/)). Ele não simula a corrida dentro do banco.

### API
- O Schemathesis gera testes a partir do OpenAPI ou GraphQL ([doc](https://schemathesis.readthedocs.io/en/stable/)). Ele grava e apaga de verdade: só em ambiente isolado.
- Quase tudo voltou 401, 403 ou 404? A execução passa mesmo assim. Ligue o `fail-on` desses avisos ([doc](https://schemathesis.readthedocs.io/en/stable/guides/cicd/)).
- Ele não sabe quem é o dono do registro. Acesso entre contas continua com teste próprio.

### Mutação
- Mutante sobrevivente: o código mudou e nenhum teste falhou. Falta conferência ([Stryker](https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/)). Sem cobertura: falta o teste inteiro.
- Tempo esgotado conta como detectado. Erro de compilação fica fora da nota ([Stryker](https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/)).
- Leia os sobreviventes, não só a nota. Comece por comparação de limite, negação e checagem removida em permissão e dinheiro.
- 100% não é meta. Há mutante equivalente, que não muda o resultado ([Stryker](https://stryker-mutator.io/docs/mutation-testing-elements/equivalent-mutants/)). Anote o motivo e siga.
- Rode só no que mudou: `--incremental` no [StrykerJS](https://stryker-mutator.io/docs/stryker-js/incremental/), `--in-diff` no [cargo-mutants](https://mutants.rs/pr-diff.html). Faça a execução completa de tempos em tempos, porque o modo parcial perde casos.
- No StrykerJS a nota baixa não reprova por padrão: `thresholds.break` vem nulo ([doc](https://stryker-mutator.io/docs/stryker-js/configuration/)). Fixe perto da nota atual e suba aos poucos.

### Ferramentas
| Linguagem | Fuzzing | Propriedade | Mutação |
|---|---|---|---|
| JS e TS | [Jazzer.js](https://github.com/CodeIntelligenceTesting/jazzer.js) | [fast-check](https://fast-check.dev/docs/introduction/) | [StrykerJS](https://stryker-mutator.io/docs/) |
| Python | [Atheris](https://github.com/google/atheris) | [Hypothesis](https://hypothesis.readthedocs.io/en/latest/) | [mutmut](https://mutmut.readthedocs.io/en/latest/) |
| Rust | [cargo-fuzz](https://rust-fuzz.github.io/book/cargo-fuzz.html) | [proptest](https://proptest-rs.github.io/proptest/intro.html) | [cargo-mutants](https://mutants.rs/) |
| Go | [nativo](https://go.dev/doc/security/fuzz/) | - | - |
| Java | [Jazzer](https://github.com/CodeIntelligenceTesting/jazzer) | - | [PIT](https://pitest.org/) |
| PHP | [PHP-Fuzzer](https://github.com/nikic/PHP-Fuzzer) | - | [Infection](https://infection.github.io/guide/) |

O traço quer dizer que este guia não conferiu opção.

## Exemplo

```ts
import fc from 'fast-check';
import { dividir } from './dividir';

test('dividir a conta não cria nem perde centavo', () => {
  fc.assert(fc.property(
    fc.integer({ min: 0, max: 1_000_000_00 }), fc.integer({ min: 1, max: 60 }),
    (totalCentavos, partes) => {
      const parcelas = dividir(totalCentavos, partes);
      expect(parcelas).toHaveLength(partes);
      expect(parcelas.reduce((a, b) => a + b, 0)).toBe(totalCentavos);
    },
  ));
});
```

## Teste de abuso
- Troque `>=` por `>` no limite de saque: algum teste falha.
- Apague a checagem de dono: algum teste falha. Se passar, a permissão não está testada.
- Faça `dividir` perder um centavo: a propriedade acha e mostra um caso pequeno.
- Repita a falha com a mesma semente: o resultado é igual.
- Entrada aninhada mil vezes ou texto enorme: recusa rápida, sem travar.
- Alvo de fuzzing com `catch` vazio: a revisão recusa.

## Fontes
- [Go Fuzzing](https://go.dev/doc/security/fuzz/)
- [fast-check](https://fast-check.dev/docs/introduction/) e [Hypothesis](https://hypothesis.readthedocs.io/en/latest/)
- [Stryker: estados e métricas](https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/)
