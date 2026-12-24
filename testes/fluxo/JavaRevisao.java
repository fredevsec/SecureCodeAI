// Casos achados em revisão. A linha marcada com FALHA precisa ser acusada. As outras não.
@RestController
class Revisao {
  @GetMapping("/lista")
  public List<Item> lista(@RequestParam Ordem ordem, @RequestParam Optional<Integer> limite, @RequestParam String campo) {
    jdbcTemplate.query("SELECT 1 FROM t ORDER BY " + ordem, mapa);
    jdbcTemplate.query("SELECT 1 FROM t LIMIT " + limite.orElse(10), mapa);
    if (!CAMPOS.contains(campo)) {
      throw new Invalido();
    }
    return jdbcTemplate.query("SELECT 1 FROM t ORDER BY " + campo, mapa);
  }

  @GetMapping("/chamar")
  public String chamar(@RequestParam String nome, @RequestParam String url) {
    restTemplate.getForObject(baseUrl + "/itens/" + nome, String.class);
    restTemplate.exchange(url, HttpMethod.GET, null, String.class); // FALHA FLX-004
    return webClient.get().uri(url).retrieve().toString(); // FALHA FLX-004
  }

  @GetMapping("/ola")
  public String ola(@RequestParam String nome) {
    return "<h1>" + nome + "</h1>"; // FALHA FLX-006
  }

  @GetMapping("/ola2")
  public String ola2(@RequestParam String nome) {
    return "Olá, " + nome;
  }

  @PostMapping("/envio")
  public void envio(@RequestParam MultipartFile arquivo) throws Exception {
    arquivo.transferTo(new File(PASTA, arquivo.getOriginalFilename())); // FALHA FLX-003
    arquivo.transferTo(new File(PASTA, FilenameUtils.getName(arquivo.getOriginalFilename())));
  }

  @GetMapping("/cache")
  public String emCache(@RequestParam String chave, @RequestParam String id) {
    webClient.get().uri("/itens/" + id).retrieve();
    if (cache.contains(chave)) {
      return cache.get(chave);
    }
    return jdbcTemplate.queryForObject("SELECT 1 FROM t WHERE nome = '" + chave + "'", String.class); // FALHA FLX-001
  }

  void json(@RequestBody Pedido pedido, HttpServletResponse response) throws Exception {
    response.getWriter().write(mapeador.writeValueAsString(pedido));
  }

  void servlet(HttpServletRequest request, HttpServletResponse response) throws Exception {
    PrintWriter out = response.getWriter();
    out.println("<h1>" + request.getParameter("nome") + "</h1>"); // FALHA FLX-006
  }
}
