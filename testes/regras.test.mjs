import test from 'node:test';
import assert from 'node:assert/strict';
import { analisar, ehArquivoSecreto, formatar } from '../kit/securecode/guard/motor.mjs';
import { REGRAS } from '../kit/securecode/guard/regras.mjs';
import { FALSO } from './apoio.mjs';

// [regra, arquivo, inseguro, seguro]
const CASOS = [
  ['SEG-001', 'a.txt', FALSO.pem, '-----BEGIN PUBLIC KEY-----'],
  ['SEG-002', 'a.md', `chave ${FALSO.aws}`, 'chave AKIA curta'],
  ['SEG-002', 'a.js', `const x = '${FALSO.github}'`, 'const x = process.env.GH'],
  ['SEG-003', 'a.js', "const senha = 'abc12345xyz'", "const senha = process.env.SENHA"],
  ['SEG-003', 'a.yml', 'password: "abc12345xyz"', 'password: "${DB_PASSWORD}"'],
  ['SEG-003', 'a.kt', 'val apiKey: String = "abc12345xyz"', 'val rotulo = "Senha obrigatória 123"'],
  ['SEG-003', 'a.go', 'token := "abc12345xyz"', 'token := os.Getenv("TOKEN2")'],
  ['SEG-004', 'a.js', "const u = 'postgres://app:s3nh4x@db.interno/x'", "const u = `postgres://${u}:${p}@db/x`"],
  ['SEG-005', 'a.json', `"k": "${'AI' + 'za' + 'a'.repeat(35)}"`, '"k": "x"'],
  ['INJ-001', 'a.js', 'db.query(`SELECT * FROM u WHERE id = ${id}`)', 'sql`SELECT * FROM u WHERE id = ${id}`'],
  ['INJ-001', 'a.js', 'db.query(`\n  SELECT *\n  FROM u\n  WHERE id = ${id}`)', "db.query('SELECT * FROM u WHERE id = ?', [id])"],
  ['INJ-001', 'a.ts', 'prisma.$queryRawUnsafe(`DELETE FROM u WHERE id=${id}`)', 'prisma.$queryRaw`DELETE FROM u WHERE id=${id}`'],
  ['INJ-001', 'a.java', `st.executeQuery("SELECT * FROM u WHERE n = '" + nome + "'")`, 'c.prepareStatement("SELECT * FROM u WHERE n = ?")'],
  ['INJ-001', 'a.py', 'c.execute(f"SELECT * FROM u WHERE id = {i}")', 'c.execute("SELECT * FROM u WHERE id = %s", (i,))'],
  ['INJ-001', 'a.py', 'c.execute("SELECT * FROM u WHERE id = %s" % i)', 'x = f"Olá {nome}"'],
  ['INJ-001', 'a.py', 'c.execute("DELETE FROM u WHERE id = {}".format(i))', 'x = "a {}".format(i)'],
  ['INJ-001', 'a.php', '$db->query("SELECT * FROM u WHERE id = $id");', '$db->prepare("SELECT * FROM u WHERE id = ?");'],
  ['INJ-001', 'a.kt', 'db.rawQuery("SELECT * FROM u WHERE id = $id", null)', 'db.rawQuery("SELECT * FROM u WHERE id = ?", arrayOf(id))'],
  ['INJ-001', 'a.dart', "db.rawQuery('SELECT * FROM u WHERE id = $id')", "db.rawQuery('SELECT * FROM u WHERE id = ?', [id])"],
  ['INJ-001', 'a.swift', 'db.exec("SELECT * FROM u WHERE id = \\(id)")', 'db.exec("SELECT * FROM u WHERE id = ?", id)'],
  ['INJ-001', 'a.cs', 'Run($"SELECT * FROM u WHERE id = {id}")', 'Run("SELECT * FROM u WHERE id = @id")'],
  ['INJ-001', 'a.rb', 'q("SELECT * FROM u WHERE id = #{id}")', 'q("SELECT * FROM u WHERE id = ?", id)'],
  ['INJ-001', 'a.go', 'fmt.Sprintf("SELECT * FROM u WHERE id = %s", id)', 'db.Query("SELECT * FROM u WHERE id = $1", id)'],
  ['INJ-001', 'a.js', "q(`SELECT * FROM u WHERE id IN (${ids.map(() => '?').join(',')}) AND n = ${n}`)", "q(`SELECT * FROM u WHERE id IN (${ids.map(() => '?').join(',')})`, ids)"],
  ['INJ-001', 'a.js', "q(`SELECT * FROM u WHERE id IN (${ids.map((i) => i).join(',')})`)", "q(`SELECT * FROM u WHERE id IN (${Array(n).fill('?').join(', ')})`, ids)"],
  ['INJ-001', 'a.js', "q(`SELECT ${c} FROM t WHERE id IN (${ids.map(() => '?').join(',')})`)", 'q(`SELECT ${COLUNAS} FROM t WHERE id = ?`, [id])'],
  ['SEG-003', 'a.tf', '    export DB_PASSWORD=Abc12345xyz', '  password = random_password.db1.result'],
  ['INJ-003', 'a.py', '    x = eval(self)', '    def eval(self):'],
  ['SEG-003', 'a.tf', 'secret = "abc12345xyz"', 'secret = aws_secretsmanager_secret.db1.arn'],
  ['SEG-004', '.env.example', 'U=postgresql://app:s3nh4x@db.interno/x', 'U=postgresql://user:password@host:5432/x'],
  ['INJ-002', 'a.js', 'exec(`ls ${dir}`)', "execFile('ls', [dir])"],
  ['INJ-002', 'a.js', "spawn(c, a, { shell: true })", 'const m = re.exec(texto)'],
  ['INJ-002', 'a.py', 'subprocess.run(c, shell=True)', 'subprocess.run(["ls", d])'],
  ['INJ-002', 'a.php', 'shell_exec("ls " . $d);', 'phpinfo2();'],
  ['INJ-002', 'a.java', 'rt.exec("ls " + d)', 'new ProcessBuilder("ls", d)'],
  ['INJ-002', 'a.go', 'exec.Command("sh", "-c", c)', 'exec.Command("ls", d)'],
  ['INJ-003', 'a.js', 'eval(x)', 'modelo.eval(x)'],
  ['INJ-003', 'a.js', 'new Function(x)', 'new Funcionario(x)'],
  ['INJ-003', 'a.py', 'exec(x)', 'ast.literal_eval(x)'],
  ['INJ-003', 'a.php', 'eval($x);', 'avaliar($x);'],
  ['INJ-004', 'a.py', 'pickle.loads(x)', 'json.loads(x)'],
  ['INJ-004', 'a.py', 'yaml.load(x)', 'yaml.safe_load(x)'],
  ['INJ-004', 'a.php', 'unserialize($x)', "unserialize($x, ['allowed_classes' => false])"],
  ['INJ-004', 'a.java', 'new ObjectInputStream(x)', 'new ObjectMapper()'],
  ['INJ-004', 'a.cs', 'new BinaryFormatter()', 'JsonSerializer.Deserialize<T>(x)'],
  ['INJ-004', 'a.rb', 'Marshal.load(x)', 'JSON.parse(x)'],
  ['INJ-005', 'a.js', 'parse(x, { noent: true })', 'parse(x, { noent: false })'],
  ['INJ-005', 'a.py', 'XMLParser(resolve_entities=True)', 'XMLParser(resolve_entities=False)'],
  ['WEB-001', 'a.js', 'el.innerHTML = nome', 'el.textContent = nome'],
  ['WEB-001', 'a.js', 'el.innerHTML += `<b>${nome}</b>`', "el.innerHTML = '';"],
  ['WEB-001', 'a.js', 'el.innerHTML = "<b>" + nome', 'el.innerHTML = DOMPurify.sanitize(nome)'],
  ['WEB-001', 'a.tsx', '<p dangerouslySetInnerHTML={{ __html: x }} />', '<p>{x}</p>'],
  ['WEB-001', 'a.vue', '<p v-html="x" />', '<p>{{ x }}</p>'],
  ['WEB-001', 'a.ts', 's.bypassSecurityTrustHtml(x)', 's.sanitize(x)'],
  ['WEB-001', 'a.html', '{{ nome | safe }}', '{{ nome }}'],
  ['WEB-001', 'v.blade.php', '{!! $nome !!}', '{{ $nome }}'],
  ['WEB-001', 'v.blade.php', '<input value={!! $nome !!}>', '<input value="{{ $nome }}">'],
  ['WEB-001', 'form.tsx', '<p aria-invalid={!!erro} dangerouslySetInnerHTML={{ __html: x }} />', '<input aria-invalid={!!erro} />'],
  ['WEB-002', 'a.js', 'fetch(req.query.url)', 'fetch(URL_FIXA)'],
  ['WEB-002', 'a.py', 'requests.get(request.args["u"])', 'requests.get(URL)'],
  ['WEB-002', 'a.php', "file_get_contents($_GET['u'])", "file_get_contents($fixo)"],
  ['WEB-003', 'a.js', 'res.sendFile(path.join(d, req.params.nome))', 'res.sendFile(arquivo.caminho)'],
  ['WEB-003', 'a.py', 'open("d/" + request.args["n"])', 'open(caminho)'],
  ['WEB-003', 'a.php', "include($_GET['p']);", "include('p.php');"],
  ['WEB-004', 'a.js', 'res.redirect(req.query.next)', "res.redirect('/inicio')"],
  ['WEB-004', 'a.py', 'redirect(request.args.get("n"))', 'redirect("/inicio")'],
  ['WEB-005', 'a.js', "cors({ origin: true, credentials: true })", "cors({ origin: LISTA, credentials: true })"],
  ['WEB-005', 'a.py', 'x(allow_origins=["*"], allow_credentials=True)', 'x(allow_origins=LISTA, allow_credentials=True)'],
  ['WEB-006', 'a.js', "res.cookie('s', v, { httpOnly: false })", "res.cookie('s', v, { httpOnly: true, secure: true })"],
  ['WEB-006', 'a.py', 'SESSION_COOKIE_SECURE = False', 'SESSION_COOKIE_SECURE = True'],
  ['WEB-007', 'a.js', "localStorage.setItem('accessToken', t)", "localStorage.setItem('tema', t)"],
  ['WEB-008', 'a.js', "w.postMessage(d, '*')", "w.postMessage(d, 'https://example.com')"],
  ['WEB-009', 'a.js', 'User.create(req.body)', 'User.create({ nome: req.body.nome })'],
  ['WEB-009', 'a.py', 'User(**request.json)', 'User(nome=dados.nome)'],
  ['WEB-010', 'a.java', 'http.csrf().disable()', 'http.csrf(withDefaults())'],
  ['AUT-001', 'a.js', "jwt.verify(t, k, { algorithms: ['none'] })", "jwt.verify(t, k, { algorithms: ['ES256'] })"],
  ['AUT-001', 'a.py', 'jwt.decode(t, options={"verify_signature": False})', 'jwt.decode(t, k, algorithms=["ES256"])'],
  ['CRI-001', 'a.js', "createHash('md5')", "createHash('sha256')"],
  ['CRI-001', 'a.py', 'hashlib.sha1(x)', 'hashlib.sha256(x)'],
  ['CRI-001', 'a.kt', 'MessageDigest.getInstance("MD5")', 'MessageDigest.getInstance("SHA-256")'],
  ['CRI-001', 'a.php', '$h = md5($s);', '$h = password_hash($s, PASSWORD_ARGON2ID);'],
  ['CRI-001', 'a.swift', 'Insecure.MD5.hash(data: d)', 'SHA256.hash(data: d)'],
  ['CRI-001', 'a.dart', 'md5.convert(b)', 'sha256.convert(b)'],
  ['CRI-001', 'a.go', 'md5.Sum(b)', 'sha256.Sum256(b)'],
  ['CRI-001', 'a.cs', 'MD5.Create()', 'SHA256.Create()'],
  ['CRI-002', 'a.kt', 'Cipher.getInstance("AES/ECB/PKCS5Padding")', 'Cipher.getInstance("AES/GCM/NoPadding")'],
  ['CRI-002', 'a.js', 'createCipher(a, b)', 'createCipheriv(a, b, c)'],
  ['CRI-003', 'a.js', 'const token = Math.random().toString(36)', 'const token = randomBytes(32)'],
  ['CRI-003', 'a.py', 'otp = random.randint(0, 999999)', 'otp = secrets.randbelow(1000000)'],
  ['TLS-001', 'a.js', 'new Agent({ rejectUnauthorized: false })', 'new Agent({ ca })'],
  ['TLS-001', 'a.py', 'requests.get(u, verify=False)', 'requests.get(u, verify=CA)'],
  ['TLS-001', 'a.go', 'tls.Config{InsecureSkipVerify: true}', 'tls.Config{RootCAs: p}'],
  ['TLS-001', 'a.dart', 'c.badCertificateCallback = (a, b, d) => true;', 'c.badCertificateCallback = null;'],
  ['TLS-001', 'a.kt', 'override fun checkServerTrusted(c: Array<X509Certificate>, a: String) {}', 'tm.checkServerTrusted(c, a)'],
  ['TLS-001', 'a.swift', 'h(.useCredential, URLCredential(trust: t))', 'h(.performDefaultHandling, nil)'],
  ['CFG-001', 'a.py', 'app.run(debug=True)', 'app.run()'],
  ['LOG-001', 'a.js', 'console.log("x", senha)', 'console.log("Token inválido")'],
  ['AND-001', 'AndroidManifest.xml', '<application android:usesCleartextTraffic="true">', '<application android:usesCleartextTraffic="false">'],
  ['AND-002', 'AndroidManifest.xml', '<application android:allowBackup="true">', '<application android:allowBackup="false">'],
  ['AND-002', 'build.gradle.kts', 'release {\n isDebuggable = true\n}', 'release {\n isMinifyEnabled = true\n}'],
  ['AND-003', 'a.kt', 'w.addJavascriptInterface(p, "P")', 'w.loadUrl(URL)'],
  ['AND-003', 'a.kt', 'fun onReceivedSslError(v: V, h: H) {\n h.proceed()\n}', 'fun onReceivedSslError(v: V, h: H) {\n h.cancel()\n}'],
  ['AND-004', 'AndroidManifest.xml', '<service android:exported="true"/>', '<service android:exported="false"/>'],
  ['AND-005', 'rede.xml', '<certificates src="user"/>', '<certificates src="system"/>'],
  ['IOS-001', 'Info.plist', '<key>NSAllowsArbitraryLoads</key>\n<true/>', '<key>NSAllowsArbitraryLoads</key>\n<false/>'],
  ['IOS-002', 'a.swift', 'kSecAttrAccessibleAlways', 'kSecAttrAccessibleWhenUnlockedThisDeviceOnly'],
  ['MOB-001', 'a.tsx', "AsyncStorage.setItem('token', t)", "SecureStore.setItemAsync('token', t)"],
  ['MOB-001', 'a.kt', 'p.edit().putString("auth_token", t)', 'p.edit().putString("tema", t)'],
  ['MOB-001', 'a.swift', 'UserDefaults.standard.set(t, forKey: "token")', 'UserDefaults.standard.set(t, forKey: "tema")'],
  ['MOB-001', 'a.dart', "prefs.setString('refresh_token', t)", "prefs.setString('tema', t)"],
  ['MOB-002', 'a.tsx', "<WebView originWhitelist={['*']} />", "<WebView originWhitelist={['https://example.com']} />"],
  ['MOB-003', 'a.dart', 'c.setJavaScriptMode(JavaScriptMode.unrestricted)', 'c.setJavaScriptMode(JavaScriptMode.disabled)'],
  ['INF-001', 'a.yml', 'permissions: write-all', 'permissions:\n  contents: read'],
  ['INF-002', 'a.yml', '- uses: actions/checkout@v4', `- uses: actions/checkout@${'a1'.repeat(20)}`],
  ['INF-003', 'a.tf', 'cidr_blocks = ["0.0.0.0/0"]', 'cidr_blocks = ["10.0.0.0/8"]'],
];

for (const [id, arquivo, inseguro, seguro] of CASOS) {
  test(`${id} ${arquivo}: ${inseguro.slice(0, 40).replace(/\s+/g, ' ').replace(/[A-Z0-9]{12,}/, '...')}`, () => {
    assert.ok(analisar(arquivo, inseguro).some((a) => a.id === id), 'deveria acusar o caso inseguro');
    assert.deepEqual(analisar(arquivo, seguro).filter((a) => a.id === id), [], 'não deveria acusar o caso seguro');
  });
}

// Casos trazidos pela revisão independente.
const SEGUROS = [
  ['a.yml', '# DATABASE_URL=postgres://user:password@host:5432/db'], ['a.py', '# x = "postgres://user:password@host:5432/db"'], ['a.ipynb', '{"cells":[\n    "# eval(x)\\n",\n    "ok()"\n]}'], ['a.rb', 'x = `ls`; puts "#{a}"'], ['a.js', 'foo() /*\n * eval(x)\n */'], ['a.js', '/*\n texto\n * eval(x)\n */'], ['a.js', 'q(`SELECT * FROM t LIMIT ${LIMITE}`)'],
  ['a.js', "const c = { token: 'color-blue-500' }"], ['a.js', "const c = { token: 'cache:v2:user' }"], ['a.js', 'const TOKEN = "auth/v1/token"'], ['a.js', 'const c = { apiKey: "OPENAI_API_KEY_2" }'], ['package.json', '"csrf-token": "^1.2.3-beta"'],
  ['a.js', 'el.innerHTML = `<b>fixo</b>`;'], ['a.js', '$("#a").html("<b>fixo</b>")'], ['a.js', 'q(`SELECT * FROM ${TABELA} WHERE id = $1`, [id])'], ['a.js', 'class A { eval(x) { return 1 } }'], ['a.js', "delete localStorage['token']"], ['a.js', "const t = localStorage['token']"],
  ['a.md', `chave ${['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('')}`], ['a.js', '/**\n * nunca use eval(x)\n */'], ['a.js', "spawn('sh', ['-c', 'ls -la'])"], ['a.rb', 'system("ls", dir)'], ['a.java', 'String.format("Pedido %s de %s", a, b)'],
  ['a.js', "localStorage.setItem('shopping-cart', c)"], ['a.js', "localStorage.setItem('sidebar-pinned', c)"], ['a.kt', 'putString("shipping_address", a)'],
  ['a.swift', 'UserDefaults.standard.set(d, forKey: "lastRefreshDate")'], ['a.dart', "p.setString('last_refresh', d)"],
  ['a.php', '$db->select("SELECT * FROM users WHERE id = ?", [$id]);'], ['a.php', "$s = $pdo->prepare('SELECT * FROM u WHERE id = ?'); $s->execute([$id]);"], ['a.php', '$pdo->exec($sql);'],
  ['a.php', "'password' => 'required|min:8|confirmed',"], ['a.js', 'prisma.user.create({ data: userSchema.parse(req.body) })'],
  ['a.py', `q("SELECT * FROM u WHERE nome LIKE '%admin%'")`], ['a.js', 'const t = `Select a plan from ${nome}`'], ['a.js', 'const t = `Delete from ${pasta}?`'],
  ['a.tsx', '<div dangerouslySetInnerHTML={{\n  __html: DOMPurify.sanitize(html),\n}} />'], ['a.py', 'yaml.load(\n  f, Loader=yaml.SafeLoader\n)'],
  ['app/src/debug/AndroidManifest.xml', '<application android:usesCleartextTraffic="true">'], ['a.js', 'socket.join(req.params.sala)'], ['a.ts', "redirect(request.nextUrl.origin + '/login')"],
  ['compose.yml', 'DATABASE_URL: postgres://postgres:postgres@db:5432/app'], ['a.test.js', "const u = { password: 'Passw0rd123' }"],
  ['a.yml', 'password: ${DB_PASSWORD_1}'], ['a.yml', 'secretName: app-secret-v1x'], ['a.properties', 'senha=exemplo12345'],
];
for (const [arquivo, codigo] of SEGUROS) {
  test(`seguro ${arquivo}: ${codigo.slice(0, 50).replace(/\s+/g, ' ')}`, () => assert.deepEqual(analisar(arquivo, codigo).filter((a) => a.nivel === 'bloqueia').map((a) => a.id), []));
}
const LONGA = 'coluna_qualquer, '.repeat(40);
const SENHA = ['Pr0duct10n', 'Pwd99'].join('');
const INSEGUROS = [
  ['WEB-001', 'a.js', 'a.innerHTML = b /** DOMPurify.sanitize( */'], ['INJ-003', 'a.ipynb', '[\n  "# nota\\neval(x)\\n"\n]'],
  ['INJ-003', 'a.ipynb', '{"cells":[\n    "x = 1\\n",\n    "eval(x)"\n]}'], ['INJ-002', 'a.rb', 'x = `ls #{d}`'], ['INJ-001', 'a.js', 'q(`SELECT * FROM t WHERE id = ${ID}`)'], ['INJ-004', 'a.php', 'unserialize($x); // allowed_classes => false'], ['WEB-001', 'a.js', 'a.innerHTML = b // DOMPurify.sanitize(\u2028'],
  ['INJ-003', 'a.js', "const g = 'src/**/*.js'\n* eval(x)"], ['INJ-003', 'a.js', '/*\n * a\n */\neval(x)'], ['INJ-003', 'a.js', '/*\n * a */ eval(x)'], ['SEG-003', 'a.js', 'auth.token = "loja-prod-42"'],
  ['INJ-001', 'a.js', `q(\`SELECT ${LONGA} id FROM u JOIN p ON 1=1 ${'AND a = 1 '.repeat(60)} WHERE id = \${id}\`)`], ['INJ-001', 'a.js', 'q(`WITH t AS (SELECT * FROM u WHERE id = ${id}) SELECT 1`)'], ['INJ-001', 'a.js', 'q(`-- lista\nSELECT * FROM u WHERE id = ${id}`)'],
  ['INJ-001', 'a.java', 'String.format("SELECT * FROM u WHERE id = %s", id)'], ['INJ-001', 'a.cs', 'string.Format("SELECT * FROM u WHERE id = {0}", id)'], ['INJ-001', 'a.php', 'sprintf("SELECT * FROM u WHERE id = %s", $id)'], ['INJ-001', 'a.js', 'q(`SELECT * FROM ${TABELA} WHERE id = ${id}`)'],
  ['INJ-003', 'a.js', 'window.eval(x)'], ['INJ-003', 'a.js', 'eval (x)'], ['INJ-003', 'a.py', 'eval (x)'], ['INJ-003', 'a.js', 'const y = 2\n  * eval(x)'], ['INJ-003', 'a.js', '// x\u2028eval(x)'], ['INJ-003', 'a.js', '/* a */\n* eval(x)'], ['INJ-003', 'a.htm', '<script>\neval(x)'], ['INJ-003', 'a.js', 'if (eval(x)) { y() }'],
  ['INJ-002', 'a.js', "spawn('sh', ['-c', x])"], ['INJ-002', 'a.js', 'await execAsync(`ls ${x}`)'], ['INJ-002', 'a.js', 'childProcess.exec(`ls ${x}`)'], ['INJ-002', 'a.rb', 'system("ls #{x}")'], ['INJ-002', 'a.java', 'new ProcessBuilder("sh", "-c", x)'],
  ['SEG-003', 'a.py', `PASSWORD: str = "${SENHA}"`], ['SEG-003', 'Dockerfile', `ENV DB_PASSWORD ${SENHA}`], ['SEG-003', 'Dockerfile.dev', `ENV DB_PASSWORD=${SENHA}`], ['SEG-003', 'a.js', `const password = "${SENHA}"; // exemplo`], ['SEG-003', 'a.js', `const password = "${SENHA}"; console.log(process.env.A)`], ['SEG-003', 'a.js', 'const senha = "color-blue-500"'], ['SEG-003', 'a.js', 'const userToken = "color-blue-500"'], ['SEG-003', 'a.js', 'const token = "super-secret-1"'],
  ['WEB-001', 'a.js', '$("#a").html(x)'], ['WEB-001', 'a.js', "el['innerHTML'] = x"], ['WEB-001', 'a.js', 'el.innerHTML = x; // DOMPurify.sanitize('], ['WEB-007', 'a.js', 'localStorage.token = t'], ['WEB-007', 'a.js', "localStorage['token'] = t"], ['INJ-004', 'a.py', 'yaml.load(x) # SafeLoader'], ['INJ-004', 'a.ipynb', '"source": ["pickle.loads(x)"]'],
  ['SEG-002', 'a.md', ['GOCSPX', 'a1B2c3D4e5'.repeat(3)].join('-')], ['SEG-002', 'a.md', ['hf', 'a1B2c3D4e5'.repeat(4)].join('_')], ['SEG-002', 'a.md', ['sk', 'svcacct', 'a1B2c3D4e5'.repeat(3)].join('-')],
  ['SEG-003', 'settings.py', "SECRET_KEY = 'django-insecure-k3j4$(h5'"], ['SEG-003', 'a.py', "app.secret_key = 'a1b2c3d4e5'"], ['SEG-003', 'a.js', "const s = process.env.JWT_SECRET || 'supersecret'"],
  ['SEG-003', 'a.py', 's = os.environ.get("SECRET_KEY", "supersecret")'], ['SEG-003', 'a.js', "jwt.sign({ id }, 'minhachave123')"], ['SEG-003', 'a.yml', 'db:\n  password: Pr0duct10nPwd99'],
  ['SEG-003', 'a.properties', 'spring.datasource.password=Pr0duct10nPwd99'], ['SEG-003', 'Dockerfile', 'ENV DB_PASSWORD=Pr0duct10nPwd99'],
  ['INJ-001', 'a.py', 'q(f"""\n  SELECT *\n  FROM u\n  WHERE id = {i}\n""")'], ['INJ-001', 'a.kt', 'q("""\n SELECT * FROM u\n WHERE id = $id\n""")'],
  ['INJ-001', 'a.java', 'String s = "SELECT * FROM u " +\n  "WHERE id = " + id;'], ['INJ-001', 'a.php', '$db->query("SELECT * FROM u WHERE id = " . $id);'],
  ['INJ-002', 'a.js', "require('child_process').exec('ping ' + req.query.host)"], ['CRI-003', 'a.js', 'function generateToken() { return Math.random().toString(36) }'],
  ['WEB-007', 'a.js', 'localStorage.setItem(TOKEN_KEY, t)'],
];
for (const [id, arquivo, codigo] of INSEGUROS) {
  test(`inseguro ${id} ${arquivo}: ${codigo.slice(0, 50).replace(/\s+/g, ' ')}`, () => assert.ok(analisar(arquivo, codigo).some((a) => a.id === id && a.nivel === 'bloqueia')));
}

test('toda regra tem caso de teste e campos completos', () => {
  const testadas = new Set(CASOS.map((c) => c[0]));
  assert.deepEqual(REGRAS.map((r) => r.id).filter((id) => !testadas.has(id)), []);
  assert.equal(new Set(REGRAS.map((r) => r.id)).size, REGRAS.length);
  for (const r of REGRAS) assert.ok(r.titulo && r.correcao && r.ref && ['bloqueia', 'avisa'].includes(r.nivel), r.id);
});

test('o achado não mostra o valor do segredo', () => {
  assert.ok(!JSON.stringify(analisar('a.js', `const x = '${FALSO.github}'`)).includes(FALSO.github));
});

test('dispensa exige a regra certa e um motivo', () => {
  const com = (c) => analisar('a.js', `${c}\neval(x)`).length;
  assert.equal(com('// securecode-ignorar INJ-003: expressão fixa do próprio sistema'), 0);
  assert.equal(com('// securecode-ignorar INJ-003'), 1);
  assert.equal(com('// securecode-ignorar INJ-003: ok'), 1);
  assert.equal(com('// securecode-ignorar WEB-001: expressão fixa do próprio sistema'), 1);
});

test('comentário não conta, segredo em comentário conta', () => {
  assert.equal(analisar('a.js', '// nunca use eval(x)').length, 0);
  assert.equal(analisar('a.js', `// ${FALSO.aws}`).length, 1);
  assert.equal(analisar('a.js', '/* x */ eval(x)').length, 1);
  assert.equal(analisar('a.js', '// nota\reval(x)\r').length, 1);
  assert.equal(analisar('a.js', "// cookie da sessao\nres.cookie('s', v, { secure: false })").length, 1);
  assert.equal(analisar('a.js', "// cookie da sessao\n// outro cookie\n\nres.cookie('s', v, { secure: false })").length, 1);
  assert.deepEqual(analisar('a.js', 'a\rb\rc\neval(x)', new Set([2])).map((a) => a.linha), [2]);
});

test('filtro de linhas novas e CRLF', () => {
  const t = 'eval(a)\r\nok()\r\neval(b)\r\n';
  assert.deepEqual(analisar('a.js', t).map((a) => a.linha), [1, 3]);
  assert.deepEqual(analisar('a.js', t, new Set([3])).map((a) => a.linha), [3]);
});

test('na varredura o pedido é marcado e o achado continua, e segredo nem pedido aceita', () => {
  const texto = '// securecode-ignorar INJ-003: expressão fixa do próprio sistema\neval(x)';
  assert.deepEqual(analisar('a.js', texto, null, false).map((a) => [a.id, a.pedido]), [['INJ-003', true]]);
  const segredo = analisar('a.js', `// securecode-ignorar SEG-002: chave usada só no teste\nconst x = '${FALSO.aws}'`);
  assert.equal(segredo.length, 1);
  assert.ok(!('trecho' in segredo[0]), 'impressão digital de segredo ajudaria a adivinhar o valor');
});

test('nome de arquivo não cria linha falsa no log', () => {
  assert.equal(formatar(analisar('a\n::warning::x.js', 'eval(x)')).split('\n').some((l) => l.startsWith('::')), false);
});

test('arquivos de segredo', () => {
  for (const a of ['.env', 'x/.env.local', 'c.pem', 'a\\b.jks', 'id_rsa', '.ENV']) assert.ok(ehArquivoSecreto(a), a);
  for (const a of ['.env.example', '.env.exemplo', 'env.js', 'a.md', '.npmrc']) assert.ok(!ehArquivoSecreto(a), a);
});

test('texto hostil não trava a análise', () => {
  const n = 200000;
  const pesados = ['`SELECT '.repeat(n / 8), '"SELECT FROM '.repeat(n / 13), 'token'.repeat(n / 5), 'a://'.repeat(n / 4), ' '.repeat(n), '('.repeat(n), 'cookie '.repeat(n / 7), 'log.x('.repeat(n / 6), 'origin: true '.repeat(n / 13), 'postMessage('.repeat(n / 12), '{{'.repeat(n / 2), 'onReceivedSslError '.repeat(n / 19), `token:${' '.repeat(n)}`, '\n'.repeat(n), '"SELECT x FROM '.repeat(n / 15), 'password: a1'.repeat(n / 12), '// cookie\n'.repeat(n / 10), '// `SELECT x FROM\n'.repeat(n / 17), '`SELECT x FROM ${a.map('.repeat(n / 23), `\`SELECT ${'${a} '.repeat(n / 5)}`, '`SELECT ${a} '.repeat(n / 13),
    `${'password="a1bcdefgh";'.repeat(n / 21)}//exemplo`, `${'el.innerHTML=x;'.repeat(n / 15)}DOMPurify.sanitize(`, '* eval(x)\n'.repeat(n / 10), `// ${'eval(x) '.repeat(n / 8)}`, `eval(x);${'// securecode-ignorar INJ-003: motivo longo aqui eval(x)'.repeat(n / 56)}`, `\`${'SELECT FROM '.repeat(n / 12)}`, `\`${'WITH a AS ('.repeat(n / 11)}`, 'token="a-b'.repeat(n / 10), '$(a).html('.repeat(n / 10), 'el.innerHTML=`a'.repeat(n / 15), '/* '.repeat(n / 3), `a.innerHTML = b${'/**'.repeat(n / 3)}`, `yaml.load(f)${' #'.repeat(n / 2)}\u2028`, `a.innerHTML = b${' //'.repeat(n / 3)}\u2028`, `a.innerHTML = b${'/*'.repeat(n / 2)}`];
  for (const ext of ['js', 'py', 'php', 'kt', 'dart', 'yml', 'rb']) {
    for (const t of pesados) {
      const ini = performance.now();
      analisar(`a.${ext}`, t);
      const ms = performance.now() - ini;
      assert.ok(ms < 5000, `${ext} ${t.slice(0, 12)}: ${Math.round(ms)} ms`);
    }
  }
});
