// Casos achados em revisão. A linha marcada com FALHA precisa ser acusada. As outras não.
package exemplos

func corpo(w http.ResponseWriter, r *http.Request) {
	var b Pedido
	err := json.NewDecoder(r.Body).Decode(&b)
	if err != nil {
		fmt.Fprintln(w, err)
		return
	}
	db.Query("SELECT id FROM t WHERE nome = '" + b.Nome + "'") // FALHA FLX-001
	db.Query("SELECT id FROM t WHERE nome = $1", b.Nome)
	fmt.Fprintf(w, "%d", len(b.Nome))
	w.Write([]byte("<b>" + r.FormValue("nome") + "</b>")) // FALHA FLX-006
	http.Redirect(w, r, r.URL.Path+"/", http.StatusMovedPermanently)
}

func gorm(c *gin.Context) {
	db.Where("nome = '" + c.Query("nome") + "'").Find(&itens) // FALHA FLX-001
	db.Where("nome = ?", c.Query("nome")).Find(&itens)
	db.Order(c.Query("ordem")).Find(&itens) // FALHA FLX-001
	c.File(c.Query("arquivo")) // FALHA FLX-003
}

func formulario(w http.ResponseWriter, r *http.Request) {
	db.Query("SELECT id FROM t WHERE nome = '" + r.Form.Get("nome") + "'") // FALHA FLX-001
	client.Get(r.FormValue("url")) // FALHA FLX-004
}

func filtro(c *gin.Context) {
	var in Filtro
	c.ShouldBindJSON(&in)
	db.Where(in).Find(&itens)
	condicao := "nome = '" + c.Query("nome") + "'"
	db.Where(condicao).Find(&itens) // FALHA FLX-001
}

func numero(w http.ResponseWriter, r *http.Request) {
	var b Pedido
	json.NewDecoder(r.Body).Decode(&b)
	fmt.Fprintf(w, "ok %d", b.ID)
	fmt.Fprint(w, strings.ReplaceAll(modelo, "{nome}", b.Nome)) // FALHA FLX-006
}
