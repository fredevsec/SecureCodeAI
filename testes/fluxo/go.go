// Exemplos de teste. A linha marcada com FALHA precisa ser acusada. As outras não.
package exemplos

func sql(w http.ResponseWriter, r *http.Request) {
	nome := r.URL.Query().Get("nome")
	consulta := fmt.Sprintf("SELECT id FROM t WHERE nome = '%s'", nome)
	db.Query(consulta) // FALHA FLX-001
	db.QueryContext(r.Context(), "SELECT id FROM t WHERE nome = '"+nome+"'") // FALHA FLX-001
	db.QueryContext(r.Context(), "SELECT id FROM t WHERE nome = $1", nome)
	limite, _ := strconv.Atoi(r.FormValue("limite"))
	db.Query("SELECT id FROM t LIMIT " + strconv.Itoa(limite))
}

func rotaGin(c *gin.Context) {
	db.Raw("SELECT 1 FROM t WHERE nome = '" + c.Query("nome") + "'") // FALHA FLX-001
	db.Raw("SELECT 1 FROM t WHERE nome = ?", c.Query("nome"))
}

func comando(w http.ResponseWriter, r *http.Request) {
	arquivo := r.FormValue("arquivo")
	exec.Command("sh", "-c", "convert "+arquivo).Run() // FALHA FLX-002
	exec.Command("convert", "--", arquivo).Run()
}

func arquivo(w http.ResponseWriter, r *http.Request) {
	os.Open(filepath.Join(pasta, r.FormValue("nome"))) // FALHA FLX-003
	os.Open(filepath.Join(pasta, filepath.Base(r.FormValue("nome"))))
}

func arquivoConferido(w http.ResponseWriter, r *http.Request) {
	nome := r.FormValue("nome")
	if !filepath.IsLocal(nome) {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, filepath.Join(pasta, nome))
}

func busca(w http.ResponseWriter, r *http.Request) {
	http.Get(r.FormValue("url")) // FALHA FLX-004
	http.Get("https://api.exemplo.com/cep/" + r.FormValue("cep"))
}

func pagina(w http.ResponseWriter, r *http.Request) {
	fmt.Fprintf(w, "<h1>%s</h1>", r.FormValue("nome")) // FALHA FLX-006
	fmt.Fprintf(w, "<h1>%s</h1>", html.EscapeString(r.FormValue("nome")))
}

func ir(w http.ResponseWriter, r *http.Request) {
	http.Redirect(w, r, r.FormValue("proximo"), http.StatusFound) // FALHA FLX-007
	http.Redirect(w, r, "/pedidos/"+r.FormValue("id"), http.StatusFound)
}
