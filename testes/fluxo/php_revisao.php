<?php
// Casos achados em revisão. A linha marcada com FALHA precisa ser acusada. As outras não.
function lista($db, $repo) {
    $ordem = in_array($_GET['ordem'], COLUNAS, true) ? $_GET['ordem'] : 'nome';
    $db->query("SELECT id FROM t ORDER BY $ordem");
    $lado = $_GET['lado'];
    if (!in_array($lado, ['ASC', 'DESC'], true)) {
        exit;
    }
    $db->query("SELECT id FROM t ORDER BY id $lado");
    $nome = $db->real_escape_string($_GET['nome']);
    $db->query("SELECT id FROM t WHERE nome = '$nome'");
    echo $repo->contar($_GET['nome']);
    printf('<b>%s</b>', $_GET['nome']); // FALHA FLX-006
    echo sprintf('<b>%s</b>', trim($_GET['nome'])); // FALHA FLX-006
}

function arquivo() {
    $alvo = realpath(PASTA . $_GET['nome']);
    if (strpos($alvo, PASTA) !== 0) {
        exit;
    }
    readfile($alvo);
}

function laravel(Request $request) {
    DB::select("SELECT 1 FROM t WHERE nome = '" . $request->nome . "'"); // FALHA FLX-001
    DB::select("SELECT 1 FROM t WHERE nome = '" . request('nome') . "'"); // FALHA FLX-001
    return Storage::download($request->input('arquivo')); // FALHA FLX-003
}

function sessao(Request $request) {
    DB::select('SELECT 1 FROM t WHERE dono = ' . $request->user()->id);
    if (in_array($_GET['nome'], BLOQUEADOS, true)) {
        exit;
    }
    DB::select("SELECT 1 FROM t WHERE nome = '" . $_GET['nome'] . "'"); // FALHA FLX-001
    echo str_replace('{nome}', $_GET['nome'], MODELO); // FALHA FLX-006
}
