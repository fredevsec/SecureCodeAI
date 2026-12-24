# Casos achados em revisão. A linha marcada com FALHA precisa ser acusada. As outras não.
@app.route("/p/<int:pid>")
def produto(pid):
    cursor.execute(f"SELECT id FROM t WHERE id = {pid}")
    n = request.args.get("n", type=int)
    cursor.execute(f"SELECT id FROM t LIMIT {n}")
    return jsonify({})


@app.route("/c/<nome>")
def categoria(nome):
    cursor.execute(f"SELECT id FROM t WHERE nome = '{nome}'")  # FALHA FLX-001
    return jsonify({})


@app.get("/meus")
def meus(tipo: Literal["a", "b"], usuario: Usuario = Depends(atual), db: Session = Depends(sessao)):
    db.execute(text(f"SELECT 1 FROM t WHERE dono = {usuario.id} AND tipo = '{tipo}'"))
    return []


@app.get("/ordem")
def ordem(campo: str, sentido: str, nome: str):
    if campo not in ("nome", "data"):
        raise HTTPException(400)
    cursor.execute(f"SELECT id FROM t ORDER BY {campo}")
    lado = sentido if sentido in LADOS else "ASC"
    cursor.execute(f"SELECT id FROM t ORDER BY id {lado}")
    sessao.query(Item).filter(text("nome = '" + nome + "'"))  # FALHA FLX-001
    sessao.execute(select(Item).where(Item.nome == nome))
    return []


@app.get("/chamar")
def chamar():
    requests.get(f"{settings.API}/itens/{request.args['id']}", timeout=5)
    requests.Session().get(request.args["url"])  # FALHA FLX-004
    return jsonify({})


def texto(request):
    if request.GET["a"] == "1":
        return HttpResponse(request.GET["nome"], content_type="text/plain")
    return HttpResponse(request.GET["nome"])  # FALHA FLX-006


@app.route("/pagina2")
def pagina2():
    corpo = "<h1>{}</h1>".format(request.args["nome"])
    if request.args.get("json"):
        return {"nome": request.args["nome"]}
    if request.args.get("itens"):
        return servico.montar(request.args["nome"])
    return corpo  # FALHA FLX-006


@app.route("/envio", methods=["POST"])
def envio():
    f = request.files["arquivo"]
    f.save(os.path.join(PASTA, secure_filename(f.filename)))
    f.save(os.path.join(PASTA, f.filename))  # FALHA FLX-003
    subprocess.run(["sh", "-c", "convert " + request.form["nome"]])  # FALHA FLX-002
    yaml.load(request.data)  # FALHA FLX-009
    yaml.safe_load(request.data)
    return jsonify({})


@app.route("/entrar", methods=["POST"])
def entrar():
    db.usuarios.find_one({"email": request.json["email"]})  # FALHA FLX-008
    db.usuarios.find_one({"email": str(request.json["email"])})
    return jsonify({})


@app.route("/cache/<nome>")
def em_cache(nome):
    if nome in cache:
        return jsonify(cache[nome])
    cursor.execute(f"SELECT id FROM t WHERE nome = '{nome}'")  # FALHA FLX-001
    return jsonify({})


@app.route("/chamar2")
def chamar2():
    url = request.args["url"]
    if urlparse(url).hostname not in PERMITIDOS:
        abort(400)
    requests.get(url, timeout=5)
    outra = request.args["outra"]
    if outra in BLOQUEADOS:
        abort(400)
    requests.get(outra, timeout=5)  # FALHA FLX-004
    return jsonify({})


@app.route("/json", methods=["POST"])
def devolve():
    data = request.get_json()
    if data.get("x"):
        return data, 201
    if data.get("y"):
        return f"<b>{data['nome']}</b>"  # FALHA FLX-006
    if data.get("z"):
        return MODELO.replace("{nome}", request.args["nome"])  # FALHA FLX-006
    return data
