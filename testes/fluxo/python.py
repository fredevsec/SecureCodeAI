# Exemplos de teste. A linha marcada com FALHA precisa ser acusada. As outras não.
import os, subprocess, pickle, requests, html


@app.route("/sql")
def sql():
    nome = request.args.get("nome")
    consulta = f"SELECT id FROM t WHERE nome = '{nome}'"
    cursor.execute(consulta)  # FALHA FLX-001
    cursor.execute("SELECT id FROM t WHERE nome = %s", (nome,))
    sessao.execute(select(Item).where(Item.nome == nome))
    sessao.execute(text("SELECT 1 FROM t ORDER BY " + request.args["ordem"]))  # FALHA FLX-001
    cursor.execute("SELECT id FROM t ORDER BY " + COLUNAS[request.args["ordem"]])
    cursor.execute("SELECT id FROM t LIMIT " + str(int(request.args["limite"])))
    return jsonify(cursor.fetchall())


@app.get("/itens/{nome}")
def item(nome: str, limite: int, db: Session = Depends(sessao)):
    db.execute(text(f"SELECT 1 FROM t WHERE nome = '{nome}'"))  # FALHA FLX-001
    db.execute(text(f"SELECT 1 FROM t LIMIT {limite}"))
    return db.execute(text("SELECT 1 FROM t WHERE nome = :n"), {"n": nome}).all()


@app.post("/comando")
def comando():
    arquivo = request.form["arquivo"]
    os.system("convert " + arquivo)  # FALHA FLX-002
    subprocess.run(f"convert {arquivo}", shell=True)  # FALHA FLX-002
    subprocess.run(["convert", "--", arquivo], check=True)
    subprocess.run([arquivo, "--ajuda"], check=True)  # FALHA FLX-002
    argumentos = ["convert", "--", arquivo]
    subprocess.run(argumentos, check=True)
    return jsonify({})


@app.get("/arquivo")
def arquivo():
    alvo = os.path.join(PASTA, request.args["nome"])
    open(alvo)  # FALHA FLX-003
    open(os.path.join(PASTA, secure_filename(request.args["nome"])))
    return jsonify({})


@app.get("/arquivo-conferido")
def arquivo_conferido():
    alvo = (PASTA / request.args["nome"]).resolve()
    if not alvo.is_relative_to(PASTA):
        abort(404)
    return send_file(alvo)


@app.get("/arquivo-filtrado")
def arquivo_filtrado():
    nome = "".join(c for c in request.args["nome"] if c.isalnum() or c in "-_")
    open(os.path.join(PASTA, nome + ".json"))
    codigo = request.args["codigo"]
    if not UUID_RE.match(codigo):
        abort(404)
    return send_file(os.path.join(PASTA, codigo))


@app.post("/envio")
async def envio(uid: str, nome: str, livre: str):
    if not UUID_RE.match(uid) or uid not in LISTA:
        abort(404)
    nome = "".join(c for c in nome if c.isalnum() or c in "-_")
    open(os.path.join(PASTA, uid, nome + ".json"), "w")
    open(os.path.join(PASTA, uid, livre), "w")  # FALHA FLX-003


@app.get("/busca")
def busca():
    requests.get(request.args["url"], timeout=5)  # FALHA FLX-004
    requests.get(f"https://{request.args['host']}/x", timeout=5)  # FALHA FLX-004
    requests.get("https://api.exemplo.com/cep/" + request.args["cep"], timeout=5)
    requests.get(f"https://api.exemplo.com/cep/{request.args['cep']}", timeout=5)
    requests.post("https://api.exemplo.com/", json=request.json, timeout=5)
    requests.get(URL_CEP.format(request.args["cep"]), timeout=5)
    requests.get(f"{API}/cep/{request.args['cep']}", timeout=5)
    requests.get(f"{API}{request.args['cep']}", timeout=5)  # FALHA FLX-004
    return jsonify({})


@app.post("/codigo")
def codigo():
    valor = eval(request.form["formula"])  # FALHA FLX-005
    render_template_string(request.form["modelo"])  # FALHA FLX-005
    render_template("a.html", nome=request.form["nome"])
    return jsonify(valor)


@app.route("/pagina")
def pagina():
    nome = request.args["nome"]
    if nome == "a":
        return f"<h1>{html.escape(nome)}</h1>"
    return f"<h1>{nome}</h1>"  # FALHA FLX-006


def pagina_django(request):
    if request.GET["a"] == "1":
        return HttpResponse(escape(request.GET["nome"]))
    return HttpResponse("<h1>" + request.GET["nome"] + "</h1>")  # FALHA FLX-006


@app.get("/ir")
def ir():
    destino = request.args["proximo"]
    if request.args.get("ok"):
        return redirect("/pedidos/" + destino)
    return redirect(destino)  # FALHA FLX-007


def ir_conferido(request):
    destino = request.GET["proximo"]
    if not url_has_allowed_host_and_scheme(destino, allowed_hosts={request.get_host()}):
        return redirect("/")
    return redirect(destino)


@app.post("/ir-barra")
def ir_barra(volta: str = Form("/")):
    if not volta.startswith("/"):
        volta = "/inicio"
    return RedirectResponse(volta)  # FALHA FLX-007


@app.post("/ir-barras")
def ir_barras(volta: str = Form("/")):
    if not volta.startswith("/") or volta.startswith("//") or "\\" in volta:
        volta = "/inicio"
    return RedirectResponse(volta)


@app.post("/ir-pasta")
def ir_pasta(volta: str = Form("/")):
    return RedirectResponse(volta if volta.startswith(("/painel", "/conta")) else "/")


@app.post("/objeto")
def objeto():
    pickle.loads(request.data)  # FALHA FLX-009
    return jsonify(json.loads(request.data))


def pedido(request, pedido_id):
    return render(request, "p.html", {"p": get_object_or_404(Pedido, pk=pedido_id)})  # FALHA AUZ-001


def meu_pedido(request, pedido_id):
    p = get_object_or_404(Pedido, pk=pedido_id)
    if p.cliente != request.user:
        raise Http404
    return render(request, "p.html", {"p": p})
