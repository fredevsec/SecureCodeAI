// Exemplos de teste. A linha marcada com FALHA precisa ser acusada. As outras não.
const { exec, spawn, execFile } = require('child_process');
const COLUNAS = { nome: 'nome', data: 'criado_em' };

app.get('/sql', async (req, res) => {
  const nome = req.query.nome;
  const sql = `SELECT id FROM t WHERE nome = '${nome}'`;
  await db.query(sql); // FALHA FLX-001
  await db.query('SELECT id FROM t WHERE nome = $1', [nome]);
  await db.query({ text: 'SELECT id FROM t WHERE nome = $1', values: [nome] });
  await prisma.$queryRawUnsafe('SELECT 1 FROM t ORDER BY ' + req.query.ordem); // FALHA FLX-001
  await prisma.$queryRaw`SELECT 1 FROM t WHERE nome = ${nome}`;
  await db.query('SELECT id FROM t ORDER BY ' + COLUNAS[req.query.ordem]);
  await db.query('SELECT id FROM t LIMIT ' + Number(req.query.limite));
  const { rows } = await db.query('SELECT 1');
  res.json(rows);
});

app.post('/comando', (req, res) => {
  const { arquivo } = req.body;
  exec('convert ' + arquivo); // FALHA FLX-002
  spawn('convert', [arquivo], { shell: true }); // FALHA FLX-002
  execFile('convert', ['--', arquivo]);
  child_process.exec(`convert ${arquivo}`); // FALHA FLX-002
  andar.trabalhadores.spawn(arquivo, 'mesa');
  const partes = /a(b)/.exec(arquivo);
  res.json({ partes });
});

app.get('/arquivo', (req, res) => {
  const alvo = path.join(PASTA, req.query.nome);
  fs.readFile(alvo, () => {}); // FALHA FLX-003
  fs.readFile(path.join(PASTA, path.basename(req.query.nome)), () => {});
  res.sendFile(req.params.nome, { root: PASTA });
});

app.get('/arquivo-conferido', (req, res) => {
  const alvo = path.resolve(PASTA, req.query.nome);
  if (!alvo.startsWith(PASTA + path.sep)) return res.status(404).end();
  return fs.createReadStream(alvo).pipe(res);
});

app.get('/busca', async (req, res) => {
  await fetch(req.query.url); // FALHA FLX-004
  await axios.get('https://' + req.query.host + '/x'); // FALHA FLX-004
  http.request({ host: req.query.host, port: 80 }); // FALHA FLX-004
  http.request({ host: SERVICO, port: 80, path: req.url, method: req.query.m });
  await fetch(`https://api.exemplo.com/cep/${req.query.cep}`);
  await fetch('https://api.exemplo.com/cep/' + req.query.cep);
  await fetch('https://api.exemplo.com/', { method: 'POST', body: req.body.texto });
  res.json({});
});

app.post('/codigo', (req, res) => {
  const f = new Function('x', req.body.formula); // FALHA FLX-005
  const pagina = ejs.render(req.body.modelo, {}); // FALHA FLX-005
  const certa = ejs.render(MODELO, { nome: req.body.nome });
  res.json({ f, pagina, certa });
});

app.get('/pagina', (req, res) => {
  res.send('<h1>' + req.query.nome + '</h1>'); // FALHA FLX-006
  res.status(400).send(`Erro em ${req.query.nome}`); // FALHA FLX-006
  res.send('<h1>' + escapeHtml(req.query.nome) + '</h1>');
  res.send({ nome: req.query.nome });
  res.json(req.query.nome);
});

app.get('/ir', (req, res) => {
  if (req.query.ok) return res.redirect(req.query.proximo); // FALHA FLX-007
  if (req.query.next.startsWith('/')) return res.redirect(req.query.next); // FALHA FLX-007
  return res.redirect('/pedidos/' + req.params.id);
});

app.get('/ir-pasta', (req, res) => {
  const destino = req.query.proximo;
  if (!destino.startsWith('/painel')) return res.redirect('/');
  return res.redirect(destino);
});

app.get('/ir-conferido', (req, res) => {
  const destino = req.query.proximo;
  if (new URL(destino, BASE).origin !== BASE) return res.redirect('/');
  return res.redirect(destino);
});

app.post('/entrar', async (req, res) => {
  await Usuario.findOne({ email: req.body.email }); // FALHA FLX-008
  await Usuario.findOne({ email: String(req.body.email) });
  const dados = Esquema.parse(req.body);
  await Usuario.findOne({ email: dados.email });
  const lista = ITENS.find((i) => i.id === req.body.id);
  res.json(lista);
});

app.get('/pedido/:id', async (req, res) => {
  const pedido = await Pedido.findById(req.params.id); // FALHA AUZ-001
  res.json(pedido);
});

app.get('/meu/:id', async (req, res) => {
  const pedido = await Pedido.findById(req.params.id);
  if (pedido.dono !== req.user.id) return res.status(404).end();
  return res.json(pedido);
});
