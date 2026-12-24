// Casos achados em revisão. A linha marcada com FALHA precisa ser acusada. As outras não.
app.post('/criar', async (req, res) => {
  const criado = await servico.criar(req.body);
  res.send(criado);
  res.type('text/plain').send(req.query.nome);
  res.type('html').send(`<b>${req.query.nome}</b>`); // FALHA FLX-006
  res.send('<b>' + req.query.nome.trim() + '</b>'); // FALHA FLX-006
});

app.get('/chamar', async (req, res) => {
  await fetch(`${API_URL}/itens/${req.query.id}`);
  await fetch(`${process.env.API}/itens/${req.query.id}`);
  await fetch(API_URL + '/itens/' + req.query.id);
  await fetch(`${req.query.host}/itens`); // FALHA FLX-004
  await fetch(`${API_URL}${req.query.id}`); // FALHA FLX-004
  res.json({});
});

app.get('/chamar-conferido', async (req, res) => {
  const alvo = new URL(req.query.url);
  if (!PERMITIDOS.has(alvo.hostname)) return res.status(400).end();
  await fetch(alvo);
  return res.json({});
});

app.get('/lista', async (req, res) => {
  const coluna = ['nome', 'data'].includes(req.query.ordem) ? req.query.ordem : 'nome';
  await db.query(`SELECT id FROM t ORDER BY ${coluna}`);
  const sentido = req.query.sentido;
  if (!SENTIDOS.includes(sentido)) return res.status(400).end();
  await db.query(`SELECT id FROM t ORDER BY id ${sentido}`);
  await db.query(`SELECT id FROM t WHERE nome = '${req.query.nome}'`); // FALHA FLX-001
  db.all('SELECT id FROM t WHERE nome = ' + req.query.nome); // FALHA FLX-001
  db.prepare('SELECT id FROM t WHERE nome = ' + req.query.nome); // FALHA FLX-001
  await db.query({ text: 'SELECT id FROM t WHERE nome = ' + req.query.nome }); // FALHA FLX-001
  return res.json({});
});

app.post('/entrar', async (req, res) => {
  const { email } = req.body;
  if (typeof email !== 'string') return res.status(400).end();
  await Usuario.findOne({ email });
  return res.json({});
});

app.get('/arquivo', (req, res) => {
  const alvo = path.resolve(PASTA, req.query.nome);
  const relativo = path.relative(PASTA, alvo);
  if (relativo.startsWith('..') || path.isAbsolute(relativo)) return res.status(404).end();
  return fs.createReadStream(alvo).pipe(res);
});

app.post('/envio', async (req, res) => {
  spawn('sh', ['-c', `convert ${req.body.nome}`]); // FALHA FLX-002
  await execAsync(`convert ${req.body.nome}`); // FALHA FLX-002
  fs.writeFile(path.join(PASTA, req.file.originalname), 'x', () => {}); // FALHA FLX-003
  fs.readFile(req.file.path, () => {});
  res.json({});
});

rota.get('/koa', async (ctx) => {
  ctx.body = `<h1>${ctx.query.nome}</h1>`; // FALHA FLX-006
  ctx.body = { nome: ctx.query.nome };
});

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const nome = searchParams.get('nome');
  if (nome === 'a') return new Response(JSON.stringify({ nome }), { headers: { 'content-type': 'application/json' } });
  return new Response(`<h1>${nome}</h1>`, { headers: { 'content-type': 'text/html' } }); // FALHA FLX-006
}

export default async function Pagina({ params }) {
  const { id } = await params;
  return db.query(`SELECT id FROM t WHERE id = '${id}'`); // FALHA FLX-001
}

app.get('/desestrutura', (req, res) => {
  const { nome } = req.query;
  if (nome === 'a') return res.send({ nome });
  res.send(MODELO.replace('{{nome}}', nome)); // FALHA FLX-006
  return res.send('<p>' + nome + '</p>'); // FALHA FLX-006
});

app.get('/cache', async (req, res) => {
  const chave = req.query.chave;
  if (cache.has(chave)) return res.json(cache.get(chave));
  await db.query(`SELECT id FROM t WHERE nome = '${chave}'`); // FALHA FLX-001
  if (BLOQUEADOS.includes(req.query.url)) return res.status(400).end();
  await fetch(req.query.url); // FALHA FLX-004
  if (COLUNAS_OK.includes(req.query.ordem)) {
    await db.query(`SELECT id FROM t ORDER BY ${req.query.ordem}`);
  }
  await fetch(`${baseUrl}/itens/${req.query.id}`);
  return res.json({});
});

app.post('/tipo', async (req, res) => {
  const { email } = req.body;
  if (typeof email === 'undefined') return res.status(400).end();
  await Usuario.findOne({ email }); // FALHA FLX-008
  return res.json({});
});
