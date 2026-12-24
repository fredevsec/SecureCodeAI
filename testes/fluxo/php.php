<?php
// Exemplos de teste. A linha marcada com FALHA precisa ser acusada. As outras não.

function sql($db, $pdo) {
    $nome = $_GET['nome'];
    $sql = "SELECT id FROM t WHERE nome = '" . $nome . "'";
    mysqli_query($db, $sql); // FALHA FLX-001
    $pdo->query("SELECT id FROM t WHERE nome = '$nome'"); // FALHA FLX-001
    $st = $pdo->prepare('SELECT id FROM t WHERE nome = ?');
    $st->execute([$nome]);
    $pdo->query('SELECT id FROM t LIMIT ' . (int) $_GET['limite']);
    $pdo->query('SELECT id FROM t ORDER BY ' . COLUNAS[$_GET['ordem']]);
}

function laravel(Request $request) {
    DB::select('SELECT 1 FROM t WHERE nome = ' . $request->input('nome')); // FALHA FLX-001
    DB::select('SELECT 1 FROM t WHERE nome = ?', [$request->input('nome')]);
    return response()->json([]);
}

function comando() {
    exec('convert ' . $_POST['arquivo']); // FALHA FLX-002
    exec('convert ' . escapeshellarg($_POST['arquivo']));
}

function arquivo() {
    include 'paginas/' . $_GET['p']; // FALHA FLX-003
    readfile('dados/' . $_GET['nome']); // FALHA FLX-003
    readfile('dados/' . basename($_GET['nome']));
    $alvo = realpath('dados/' . $_GET['nome']);
    if (!str_starts_with($alvo, PASTA)) {
        exit;
    }
    readfile($alvo);
}

function busca() {
    $c = curl_init($_GET['url']); // FALHA FLX-004
    $d = curl_init('https://api.exemplo.com/cep/' . $_GET['cep']);
}

function codigo() {
    eval($_POST['formula']); // FALHA FLX-005
}

function pagina() {
    echo '<h1>' . $_GET['nome'] . '</h1>'; // FALHA FLX-006
    echo '<h1>' . htmlspecialchars($_GET['nome'], ENT_QUOTES, 'UTF-8') . '</h1>';
    echo json_encode($_GET);
}

function ir() {
    header('Location: ' . $_GET['proximo']); // FALHA FLX-007
    header('Location: /pedidos/' . $_GET['id']);
}

function objeto() {
    $a = unserialize($_COOKIE['c']); // FALHA FLX-009
    $b = json_decode($_COOKIE['c'], true);
}
