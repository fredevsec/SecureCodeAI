# LGPD na prática

Conferido em 31/12/2026, com a Lei 13.709/2018 (texto com as mudanças da Lei 15.352/2026) e a Resolução CD/ANPD 15/2024.

Isto é orientação de engenharia, não parecer jurídico. Base legal, prazo de guarda e decisão de comunicar são da pessoa responsável, com o encarregado.

## Quando ler
Antes de criar campo, tabela, integração ou relatório com dado de pessoa, de escrever rotina de exclusão, e quando um incidente atingir dado pessoal.

## Regras

### Antes do campo
- Cada dado tem finalidade, base legal, prazo e quem recebe, em arquivo no repositório. Controlador e operador devem ter registro das operações ([art. 37](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Campo sem finalidade não entra.
- Consentimento é uma das bases, não a única ([art. 7º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Não crie caixa de aceite por reflexo: pergunte a base.
- Quando for consentimento, grave versão do texto, finalidade, data e canal, porque a prova é do controlador. Retirar é grátis e por caminho fácil ([art. 8º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). A retirada para os processos, não só muda um campo.
- Trocar CPF por hash ou código não anonimiza. Se dá para voltar com esforço razoável, continua dado pessoal ([art. 12](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- Criança e adolescente: o melhor interesse vem primeiro. A ANPD aceita as bases dos arts. 7º e 11 (Enunciado CD/ANPD 1/2023, lido em [resumo](https://www.machadomeyer.com.br/inteligencia-juridica/direito-digital-e-protecao-de-dados/nova-regra-de-tratamento-de-dados-de-criancas-e-adolescentes)). Se a base for consentimento de criança, ele é específico, de um dos pais ou responsável, com esforço para conferir quem é. Serviço digital também pode cair no ECA Digital, Lei 15.211/2025 ([art. 14](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Pare e leve à pessoa.

### Retenção
- Prazo por tipo de dado, com rotina que apaga sozinha e registra a quantidade. Fim da finalidade é fim do tratamento ([art. 15](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- A lei permite guardar depois disso por obrigação legal, entre outros casos ([art. 16](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Separe esse dado do uso comum, com acesso restrito e data de saída.
- Registro de acesso à aplicação: empresa com fim econômico guarda por 6 meses, sob sigilo ([Marco Civil, art. 15](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)). Não apague esse registro junto com a conta.

### Exclusão
- `deleted_at` não elimina. Defina por tabela: apagar, anonimizar ou guardar com motivo.
- A exclusão alcança banco, cache, busca, arquivo, fila, análise, planilha, índice vetorial e fornecedor. Quem recebeu o dado precisa ser avisado na hora para repetir ([art. 18, § 6º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- Cópia de segurança: dê prazo para expirar e guarde lista de identificadores excluídos, para reaplicar depois de restaurar.
- A rotina pode repetir sem dano, tem estado por sistema e só diz "concluída" quando todos confirmarem.

### Direitos do titular
- Preveja confirmar, acessar, corrigir, levar, eliminar, saber com quem foi compartilhado e retirar consentimento ([art. 18](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Atender é sem custo.
- Acesso simplificado é imediato e a declaração completa sai em até 15 dias do pedido ([art. 19](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Guarde data do pedido e alerta de prazo.
- Confira quem pede com autenticação recente, sem exigir documento a mais por hábito. Exportação errada é vazamento: filtre pelo titular e tire dado de terceiro.
- Decisão só automática que afeta a pessoa, como crédito ou perfil: guarde critério, versão e dados usados, e tenha caminho de revisão ([art. 20](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).

### Incidente
- Risco ou dano relevante: o controlador comunica a ANPD **e** o titular em 3 dias úteis, contados de quando soube que o incidente atingiu dado pessoal ([Resolução 15/2024, arts. 6º e 9º](https://www.lgpd.ms.gov.br/wp-content/uploads/2024/05/REGULAMENTO-DE-COMUNICACAO-DE-INCIDENTE-DE-SEGURANCA-ABRIL-2024-ANPD-.pdf)). Pequeno porte tem o dobro. Lei específica pode ter outro prazo.
- É relevante quando pode afetar de forma significativa a pessoa **e** envolve dado sensível, de criança, adolescente ou idoso, financeiro, de login, sob sigilo ou em larga escala ([art. 5º](https://www.lgpd.ms.gov.br/wp-content/uploads/2024/05/REGULAMENTO-DE-COMUNICACAO-DE-INCIDENTE-DE-SEGURANCA-ABRIL-2024-ANPD-.pdf)).
- Não espere a causa. A comunicação à ANPD aceita complemento em 20 dias úteis ([art. 6º, § 3º](https://www.lgpd.ms.gov.br/wp-content/uploads/2024/05/REGULAMENTO-DE-COMUNICACAO-DE-INCIDENTE-DE-SEGURANCA-ABRIL-2024-ANPD-.pdf)).
- Registre todo incidente por 5 anos, até o que não foi comunicado, com o motivo ([art. 10](https://www.lgpd.ms.gov.br/wp-content/uploads/2024/05/REGULAMENTO-DE-COMUNICACAO-DE-INCIDENTE-DE-SEGURANCA-ABRIL-2024-ANPD-.pdf)).
- Deixe pronta a consulta que responde quem foi afetado, quais dados e desde quando. Operador avisa o controlador logo. O agente prepara, a pessoa envia.

## Teste de abuso
- Titular A pede exportação com o identificador de B: recusado.
- Excluir a conta e buscar o CPF em banco, busca, cache, arquivo e log: só resta o que tem motivo escrito.
- Restaurar cópia antiga: o excluído não volta.
- Fornecedor fora do ar na exclusão: fica pendente e alerta.
- Retirar consentimento e rodar a campanha: a pessoa não recebe.
- Dado vencido: a rotina apaga e registra.
- Simulado de incidente: lista de afetados pronta em horas.

## Fontes
- [Lei 13.709/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) e [Lei 12.965/2014](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)
- [Resolução CD/ANPD 15/2024, cópia do governo de MS](https://www.lgpd.ms.gov.br/wp-content/uploads/2024/05/REGULAMENTO-DE-COMUNICACAO-DE-INCIDENTE-DE-SEGURANCA-ABRIL-2024-ANPD-.pdf). Confira mudança posterior no site da ANPD antes de decidir prazo.
