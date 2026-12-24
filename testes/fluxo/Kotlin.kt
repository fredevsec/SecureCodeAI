// Exemplos de teste. A linha marcada com FALHA precisa ser acusada. As outras não.
class Tela : Activity() {
    fun sql(intent: Intent) {
        val nome = intent.getStringExtra("nome")
        db.rawQuery("SELECT id FROM t WHERE nome = '" + nome + "'", null) // FALHA FLX-001
        db.rawQuery("SELECT id FROM t WHERE nome = ?", arrayOf(nome))
        db.execSQL("DELETE FROM t WHERE nome = '$nome'") // FALHA FLX-001
    }

    @GetMapping("/itens")
    fun itens(@RequestParam nome: String): List<Item> {
        return jdbcTemplate.query("SELECT 1 FROM t WHERE nome = '$nome'", mapa) // FALHA FLX-001
    }

    fun arquivo(intent: Intent) {
        val nome = intent.getStringExtra("nome")
        File(filesDir, nome).readText() // FALHA FLX-003
        File(filesDir, File(nome).name).readText()
    }

    fun pagina(intent: Intent) {
        val endereco = intent.getStringExtra("url")
        tela.loadUrl(endereco) // FALHA FLX-010
        tela.loadUrl("https://app.exemplo.com/pedido/" + intent.getStringExtra("id"))
    }

    fun paginaConferida(intent: Intent) {
        val endereco = intent.getStringExtra("url")
        if (Uri.parse(endereco).host !in PERMITIDOS) return
        tela.loadUrl(endereco)
    }

    fun repassa(intent: Intent) {
        val outro = intent.getParcelableExtra<Intent>("proximo")
        startActivity(outro) // FALHA FLX-010
    }
}
