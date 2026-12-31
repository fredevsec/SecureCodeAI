# Go

Conferido em 31/12/2026, para a linha 1.27, com `net/http` e `database/sql`.

## Faça
- Compile com 1.27.5 ou 1.26.12, ou mais nova da mesma linha. A 1.27.5 corrige falhas em `net/http`, `mime/multipart` e `encoding/json`. ([versões](https://go.dev/doc/devel/release))
- Crie `http.Server` com `ReadHeaderTimeout`, `WriteTimeout` e `IdleTimeout`. Zerados, não há tempo máximo, então `http.ListenAndServe` puro fica exposto. ([doc](https://pkg.go.dev/net/http#Server))
- Crie `http.Client` com `Timeout` e reaproveite. `http.Get` usa o `DefaultClient`, que espera para sempre. ([doc](https://pkg.go.dev/net/http#Client))
- Limite o corpo com `http.MaxBytesReader` antes de ler. `MaxHeaderBytes` não limita o corpo. ([doc](https://pkg.go.dev/net/http#MaxBytesReader))
- JSON de fora: `UnmarshalRead` do `encoding/json/v2` com `RejectUnknownMembers(true)`. Ele recusa nome repetido e sobra no fim, mas ignora campo desconhecido por padrão. ([doc](https://pkg.go.dev/encoding/json/v2))
- Login por cookie: envolva o roteador com `http.NewCrossOriginProtection().Handler(mux)`. GET, HEAD e OPTIONS sempre passam, então não mude dado neles. ([doc](https://pkg.go.dev/net/http#CrossOriginProtection))
- Arquivo com nome de fora: `os.OpenInRoot` ou `os.Root`. Conferir com `EvalSymlinks` e abrir depois deixa uma corrida. ([blog](https://go.dev/blog/osroot))
- Passe `r.Context()` até o banco: `QueryContext`, `ExecContext`, `BeginTx`. Chame sempre o `cancel` do contexto, com `defer`. ([doc](https://pkg.go.dev/context))
- Depois de `rows.Next()`, confira `rows.Err()`. Sem isso, consulta cortada parece lista completa. ([doc](https://pkg.go.dev/database/sql#Rows.Err))
- Defina `SetMaxOpenConns`. O padrão é sem limite e pode esgotar o banco. ([doc](https://pkg.go.dev/database/sql#DB.SetMaxOpenConns))
- Goroutine sua precisa de `recover` próprio. O servidor só segura o pânico do handler. Em outra goroutine, o pânico derruba o processo. ([doc](https://go.dev/doc/effective_go#recover))
- Proxy reverso: use `Rewrite` com `SetURL` e `SetXForwarded`. `Director` está obsoleto, porque o cliente consegue remover cabeçalho que ele adicionou. ([notas](https://go.dev/doc/go1.26))
- No CI: `go vet`, `go test -race` e `govulncheck ./...`, que aponta só a falha que o código alcança. ([doc](https://go.dev/doc/security/best-practices))

## Não faça
- Montar SQL com `fmt.Sprintf`. O marcador muda com o driver: `?` ou `$1`. ([doc](https://go.dev/doc/database/sql-injection))
- Esquecer o `return` depois de `http.Error`: ele não encerra o handler, e o código protegido continua rodando. ([doc](https://pkg.go.dev/net/http#Error))
- Devolver ponteiro de erro próprio (`*MeuErro`) como `error`: ponteiro nulo dentro da interface é diferente de `nil`. Devolva `nil` direto. ([doc](https://go.dev/doc/faq#nil_error))
- `math/rand` para token ou senha. Use `rand.Text()` do `crypto/rand`. ([doc](https://pkg.go.dev/crypto/rand#Text))
- Gerar HTML com `text/template`, ou converter texto de fora em `template.HTML`, `template.JS` ou `template.URL`: o escape some. ([doc](https://pkg.go.dev/html/template#HTML))
- `import _ "net/http/pprof"` em serviço público: registra `/debug/pprof/` no `DefaultServeMux`. Use porta interna e um `ServeMux` seu. ([doc](https://pkg.go.dev/net/http/pprof))
- `http.FileServer(http.Dir("."))`: entrega `.git` e segue link simbólico para fora da pasta. ([doc](https://pkg.go.dev/net/http#Dir))
- `InsecureSkipVerify: true`: aceita qualquer certificado. Para CA própria, use `RootCAs`. ([doc](https://pkg.go.dev/crypto/tls#Config))
- `GOSUMDB=off` para resolver módulo privado: desliga a conferência de todos. Liste só os seus em `GOPRIVATE`. ([doc](https://go.dev/ref/mod))
- Gravar em `map` ou variável comum a partir de várias goroutines sem `sync.Mutex`. Todo handler já roda em paralelo. ([doc](https://go.dev/doc/articles/race_detector))

## Exemplo
```go
// errado: sem limite, aceita campo a mais e deixa editar pedido de outro
// json.NewDecoder(r.Body).Decode(&dados)
// db.Exec(fmt.Sprintf("UPDATE pedidos SET nota='%s' WHERE id=%s", dados.Nota, id))
// certo: aqui, json é o pacote encoding/json/v2
func (s *Servidor) editarNota(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		http.Error(w, "não encontrado", http.StatusNotFound)
		return
	}
	var dados struct {
		Nota string `json:"nota"`
	}
	corpo := http.MaxBytesReader(w, r.Body, 16<<10)
	if err := json.UnmarshalRead(corpo, &dados, json.RejectUnknownMembers(true)); err != nil {
		http.Error(w, "entrada inválida", http.StatusBadRequest)
		return
	}
	res, err := s.db.ExecContext(r.Context(),
		"UPDATE pedidos SET nota = $1 WHERE id = $2 AND usuario_id = $3",
		dados.Nota, id, usuarioDaSessao(r.Context()))
	if err != nil {
		s.log.Error("editar nota", "erro", err)
		http.Error(w, "erro interno", http.StatusInternalServerError)
		return
	}
	if n, err := res.RowsAffected(); err != nil || n != 1 {
		http.Error(w, "não encontrado", http.StatusNotFound)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
```

## Muda entre versões
- 1.22: rota com método e parâmetro, `"GET /pedidos/{id}"`. ([blog](https://go.dev/blog/routing-enhancements))
- 1.25: chega `CrossOriginProtection`. Usar o resultado antes de conferir `err` passa a dar pânico onde antes o compilador escondia. ([notas](https://go.dev/doc/go1.25))
- 1.27: `encoding/json/v2` é estável. O `encoding/json` antigo segue aceitando nome repetido e ignorando maiúsculas. ([notas](https://go.dev/doc/go1.27), [diferenças](https://pkg.go.dev/encoding/json))

## Manual oficial
- Segurança: https://go.dev/doc/security/
- Falhas conhecidas: https://pkg.go.dev/vuln/list
