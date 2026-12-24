// Exemplos de teste. A linha marcada com FALHA precisa ser acusada. As outras não.
class Exemplos extends HttpServlet {
  void sql(HttpServletRequest request, HttpServletResponse response) throws Exception {
    String nome = request.getParameter("nome");
    String sql = "SELECT id FROM t WHERE nome = '" + nome + "'";
    conexao.createStatement().executeQuery(sql); // FALHA FLX-001
    PreparedStatement ps = conexao.prepareStatement("SELECT id FROM t WHERE nome = ?");
    ps.setString(1, nome);
    ps.executeQuery();
    conexao.prepareStatement("SELECT id FROM t LIMIT " + Integer.parseInt(request.getParameter("limite")));
  }

  @GetMapping("/itens")
  public List<Item> itens(@RequestParam String nome, @RequestParam int limite) {
    jdbcTemplate.query("SELECT 1 FROM t WHERE nome = '" + nome + "'", mapa); // FALHA FLX-001
    jdbcTemplate.query("SELECT 1 FROM t LIMIT " + limite, mapa);
    return jdbcTemplate.query("SELECT 1 FROM t WHERE nome = ?", mapa, nome);
  }

  void comando(HttpServletRequest request) throws Exception {
    String arquivo = request.getParameter("arquivo");
    Runtime.getRuntime().exec("convert " + arquivo); // FALHA FLX-002
    new ProcessBuilder("sh", "-c", "convert " + arquivo).start(); // FALHA FLX-002
    new ProcessBuilder("convert", "--", arquivo).start();
  }

  void arquivo(HttpServletRequest request) throws Exception {
    new FileInputStream("/dados/" + request.getParameter("nome")); // FALHA FLX-003
    new FileInputStream("/dados/" + FilenameUtils.getName(request.getParameter("nome")));
    Path alvo = PASTA.resolve(request.getParameter("nome")).normalize();
    if (!alvo.startsWith(PASTA)) {
      throw new NaoEncontrado();
    }
    Files.readAllBytes(alvo);
  }

  @GetMapping("/baixar")
  public byte[] baixar(@RequestParam String nome, @RequestParam String livre) throws Exception {
    nome = FilenameUtils.getName(nome);
    Files.readAllBytes(PASTA.resolve(livre)); // FALHA FLX-003
    return Files.readAllBytes(PASTA.resolve(nome));
  }

  void busca(HttpServletRequest request) throws Exception {
    new URL(request.getParameter("url")).openStream(); // FALHA FLX-004
    new URL("https://api.exemplo.com/cep/" + request.getParameter("cep")).openStream();
  }

  void codigo(HttpServletRequest request) throws Exception {
    leitor.parseExpression(request.getParameter("formula")).getValue(); // FALHA FLX-005
  }

  void pagina(HttpServletRequest request, HttpServletResponse response) throws Exception {
    response.getWriter().println("<h1>" + request.getParameter("nome") + "</h1>"); // FALHA FLX-006
    response.getWriter().println("<h1>" + HtmlUtils.htmlEscape(request.getParameter("nome")) + "</h1>");
  }

  void ir(HttpServletRequest request, HttpServletResponse response) throws Exception {
    response.sendRedirect(request.getParameter("proximo")); // FALHA FLX-007
    response.sendRedirect("/pedidos/" + request.getParameter("id"));
  }

  void objeto(HttpServletRequest request) throws Exception {
    new ObjectInputStream(request.getInputStream()).readObject(); // FALHA FLX-009
    mapeador.readValue(request.getInputStream(), Pedido.class);
  }
}
