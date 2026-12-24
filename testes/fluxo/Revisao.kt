// Casos achados em revisão. A linha marcada com FALHA precisa ser acusada. As outras não.
class Revisao : Activity() {
    fun abre(intent: Intent) {
        val id = intent.getStringExtra("id")
        startActivity(Intent(this, Detalhe::class.java).putExtra("id", id))
        tela.loadUrl("https://app.exemplo.com/pedido?id=$id")
        val url = intent.extras?.getString("url")
        tela.loadUrl(url) // FALHA FLX-010
    }

    @GetMapping("/itens/{nome}")
    fun itens(@PathVariable nome: String) = jdbcTemplate.query("SELECT 1 FROM t WHERE nome = '$nome'", mapa) // FALHA FLX-001

    @GetMapping("/busca")
    fun busca(@RequestParam("n") nome: String): List<Item> {
        return jdbcTemplate.query("SELECT 1 FROM t WHERE nome = '$nome'", mapa) // FALHA FLX-001
    }
}
