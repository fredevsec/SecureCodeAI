// Exemplos de teste em NestJS. A linha marcada com FALHA precisa ser acusada. As outras não.
@Controller('itens')
export class ItensController {
  @Get()
  async lista(@Query('nome') nome: string, @Query('pagina', ParseIntPipe) pagina: number) {
    await this.db.query(`SELECT id FROM t WHERE nome = '${nome}'`); // FALHA FLX-001
    await this.db.query('SELECT id FROM t WHERE nome = $1', [nome]);
    return this.db.query(`SELECT id FROM t LIMIT 10 OFFSET ${pagina}`);
  }

  @Get('uuid/:id')
  async porUuid(@Param('id', ParseUUIDPipe) id: string) {
    return this.db.query("SELECT id FROM t WHERE id = '" + id + "'");
  }

  @Get(':id')
  async um(@Param('id') id: string) {
    return this.db.query("SELECT id FROM t WHERE id = '" + id + "'"); // FALHA FLX-001
  }
}
