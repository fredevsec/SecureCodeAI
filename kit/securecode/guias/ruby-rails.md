# Ruby on Rails

Conferido em 31/12/2026, para a linha 8.1 (8.1.4.1).

## Faça
- Use 8.1.4.1 ou mais nova. A 8.0 (8.0.5.2) perde suporte em 31/01/2027, e a 7.2 já não recebe correção. ([suporte](https://rubyonrails.org/maintenance))
- Aceitou upload com versão anterior? Leia os avisos do Active Storage: há leitura de arquivo e execução de código, e pode ser preciso trocar `secret_key_base` e os demais segredos. ([aviso](https://github.com/rails/rails/security/advisories/GHSA-v924-7rp8-4mxh))
- Busque pelo dono: `Current.user.pedidos.find(params.expect(:id))`, nunca `Pedido.find(params[:id])`. ([doc](https://guides.rubyonrails.org/security.html))
- Parâmetros com `params.expect(pedido: [:nome])`. Formato errado vira 400. Com `require.permit`, vira erro 500. ([doc](https://api.rubyonrails.org/classes/ActionController/Parameters.html))
- Exija login no `ApplicationController` e abra exceção com `except:`. Com `only:`, ação nova nasce sem proteção. ([doc](https://guides.rubyonrails.org/security.html))
- Expressão regular de validação com `\A` e `\z`. Em Ruby, `^` e `$` casam com cada linha, e `javascript:` passa na primeira. ([doc](https://guides.rubyonrails.org/security.html))
- `validates uniqueness` precisa de índice único no banco. Sozinha, duas requisições juntas gravam duplicado. ([doc](https://guides.rubyonrails.org/active_record_validations.html))
- Saldo e estoque: `conta.with_lock do ... end`, que recarrega e trava a linha antes da conta. ([doc](https://guides.rubyonrails.org/active_record_querying.html))
- `self.enqueue_after_transaction_commit = true` no `ApplicationJob`. Assim a tarefa não roda antes da gravação nem depois de um `rollback`. ([doc](https://guides.rubyonrails.org/active_job_basics.html))
- `reset_session` no login feito à mão, e `User.authenticate_by` para conferir a senha. ([doc](https://guides.rubyonrails.org/security.html))
- `has_secure_password` não exige tamanho mínimo e usa bcrypt, com teto de 72 bytes. Valide o tamanho você mesmo. ([doc](https://guides.rubyonrails.org/security.html))
- `rate_limit to: 10, within: 3.minutes, only: :create` no login. Conta no `cache_store`, que precisa ser comum a todos os processos. ([doc](https://api.rubyonrails.org/classes/ActionController/RateLimiting/ClassMethods.html))
- Preencha `config.hosts` em produção. A conferência do `Host` só vem ligada em desenvolvimento. ([doc](https://guides.rubyonrails.org/security.html))
- Destino vindo do usuário: `redirect_to url_from(params[:voltar]) || root_path`. ([doc](https://api.rubyonrails.org/classes/ActionController/Redirecting.html))
- Arquivo privado do Active Storage: controlador próprio com login. Os padrões são públicos para quem tem o endereço. ([doc](https://guides.rubyonrails.org/active_storage_overview.html))

## Não faça
- `permit!`, ou `permit(dados: {})` em campo que vai para o modelo: aceita qualquer atributo, inclusive os futuros. ([doc](https://guides.rubyonrails.org/action_controller_overview.html))
- Interpolar em SQL: `where("nome = '#{x}'")`. Use `where(nome: x)` ou `?`. Em `LIKE`, passe por `sanitize_sql_like`. ([doc](https://guides.rubyonrails.org/active_record_querying.html))
- `raw`, `html_safe` ou `<%==` com dado de fora. Para HTML permitido, `sanitize` com lista de `tags` e `attributes`. ([doc](https://api.rubyonrails.org/classes/ActionView/Helpers/OutputSafetyHelper.html))
- `update_column`, `update_all`, `insert_all`, `upsert_all` ou `save(validate: false)` com dado do usuário: pulam a validação. ([doc](https://guides.rubyonrails.org/active_record_validations.html))
- Ignorar o retorno de `save` e `update`: devolvem `false` sem erro. Dentro de transação, use `save!`. ([doc](https://guides.rubyonrails.org/active_record_validations.html))
- Guardar saldo, crédito ou etapa de compra em `session`: fica em cookie, e a pessoa pode devolver um cookie antigo. ([doc](https://guides.rubyonrails.org/security.html))
- `allow_other_host: true` com endereço do usuário. ([doc](https://api.rubyonrails.org/classes/ActionController/Redirecting.html))
- `system("cmd #{x}")` ou crase com dado de fora. Passe os argumentos separados: `system("cmd", x)`. ([doc](https://guides.rubyonrails.org/security.html))
- `config.active_record.use_yaml_unsafe_load = true` para calar erro de coluna serializada. Libere só a classe necessária em `yaml_column_permitted_classes`. ([doc](https://guides.rubyonrails.org/configuring.html))
- Versionar `config/master.key`: ela abre o `credentials.yml.enc`. ([doc](https://guides.rubyonrails.org/security.html))

## Exemplo
```ruby
class SaquesController < ApplicationController
  # errado: conta de qualquer um, e dois saques ao mesmo tempo passam
  # conta = Conta.find(params[:conta_id])
  # conta.update(saldo: conta.saldo - params[:valor].to_i)
  def create
    conta = Current.user.contas.find(params.expect(:conta_id))
    valor = Integer(params.expect(:valor).to_s, 10, exception: false)
    return head :unprocessable_content unless valor&.positive?

    sacou = conta.with_lock do
      next false if conta.saldo < valor

      conta.update!(saldo: conta.saldo - valor)
      true
    end
    head(sacou ? :created : :conflict)
  end
end
```

## Muda entre versões
- 8.0: `Regexp.timeout` passa a 1 segundo com `load_defaults 8.0`. App atualizado sem mudar `load_defaults` fica sem isso. ([doc](https://guides.rubyonrails.org/configuring.html))
- 8.1: `bin/ci` já traz `bundler-audit` e Brakeman. Mantenha os dois. ([notas](https://guides.rubyonrails.org/8_1_release_notes.html))
- 8.1: `;` deixa de separar parâmetros na URL. ([notas](https://guides.rubyonrails.org/8_1_release_notes.html))

## Manual oficial
- Segurança: https://guides.rubyonrails.org/security.html
- Avisos: https://github.com/rails/rails/security/advisories
