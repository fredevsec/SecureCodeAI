# Flutter

Conferido em 31/12/2026, para a linha Flutter 3.50, com Dart 3.14 e flutter_secure_storage 11. Leia junto `.securecode/regras/mobile.md`.

## Faça
- Depois de cada `await`, confira `if (!context.mounted) return;` antes de usar o `context`. Em `State`, confira `mounted`. ([doc](https://dart.dev/tools/linter-rules/use_build_context_synchronously))
- Ligue a regra `unawaited_futures` no `analysis_options.yaml`. `Future` sem `await` dentro de função `async` escapa do seu `try`. ([doc](https://dart.dev/tools/linter-rules/unawaited_futures))
- Capture erro nos dois lugares: `FlutterError.onError` para o que o Flutter chama e `PlatformDispatcher.instance.onError` para o resto. ([doc](https://docs.flutter.dev/testing/errors))
- Crie o `Future` do `FutureBuilder` no `initState`. Criado no `build`, a chamada se repete a cada redesenho, inclusive a que cobra ou grava. ([doc](https://api.flutter.dev/flutter/widgets/FutureBuilder-class.html))
- Converta o JSON em classe com tipos na entrada. `jsonDecode` devolve `dynamic`, e o erro só aparece em execução. ([doc](https://docs.flutter.dev/data-and-backend/serialization/json))
- Token e chave: `Random.secure()`. O `Random()` comum não serve. ([doc](https://api.dart.dev/dart-math/Random/Random.secure.html))
- No iOS, passe `IOSOptions(accessibility: KeychainAccessibility.unlocked_this_device)` ao `flutter_secure_storage`. O padrão é `unlocked`, que pode ir para outro aparelho pela cópia de segurança. ([doc](https://pub.dev/documentation/flutter_secure_storage/latest/flutter_secure_storage/IOSOptions-class.html), [Apple](https://developer.apple.com/documentation/security/restricting-keychain-item-accessibility))
- No Android, trate a falta do valor guardado como sessão encerrada. `resetOnError` vem ligado e apaga o dado que não consegue decifrar. ([doc](https://pub.dev/packages/flutter_secure_storage/changelog))
- `sqflite`: valor em `whereArgs` ou na lista de argumentos, nunca com `$nome` no SQL. ([doc](https://pub.dev/packages/sqflite))
- `webview_flutter`: em `onNavigationRequest`, compare esquema e host com a lista permitida e devolva `NavigationDecision.prevent` no resto. ([doc](https://pub.dev/packages/webview_flutter))
- Trate a mensagem de `addJavaScriptChannel` como entrada hostil. Ela chega como texto, sem a origem. ([doc](https://pub.dev/documentation/webview_flutter/latest/webview_flutter/WebViewController/addJavaScriptChannel.html))
- Compile com `--obfuscate --split-debug-info=<pasta>` e guarde os símbolos fora do pacote. Sem eles, não dá para ler o erro da versão de loja. ([doc](https://docs.flutter.dev/deployment/obfuscate))
- Leia o aviso de falha que o `pub get` mostra. Só use `ignored_advisories` com motivo escrito. ([doc](https://dart.dev/tools/pub/security-advisories))

## Não faça
- Passar segredo por `--dart-define`. O valor é lido na compilação e fica dentro do app. ([doc](https://dart.dev/libraries/core/environment-declarations))
- Validar com `assert`. Em produção ele é ignorado. Use `if` com exceção. ([doc](https://dart.dev/language/error-handling))
- Achar que `debugPrint` some na versão de loja. Ele continua escrevendo. Ponha dentro de `if (kDebugMode)`. ([doc](https://api.flutter.dev/flutter/foundation/debugPrint.html))
- Usar o `redirect` do `go_router` como controle de acesso. Ele só escolhe a tela. Quem nega o dado é a API. ([doc](https://pub.dev/documentation/go_router/latest/topics/Redirection-topic.html))
- Chamar `proceed()` em `onSslAuthError`. Chame `cancel()`. ([doc](https://pub.dev/documentation/webview_flutter/latest/webview_flutter/SslAuthError-class.html))
- Guardar identificador de 64 bits ou centavos muito altos em `int` no Flutter para web. Acima de 53 bits perde precisão. Receba como texto ou `BigInt`. ([doc](https://dart.dev/resources/language/number-representation))
- Contar com `compute` para aliviar a tela na web. Lá ele roda na thread principal. ([doc](https://docs.flutter.dev/perf/isolates))
- Subir `android/key.properties` ou o arquivo de chaves para o repositório. ([doc](https://docs.flutter.dev/deployment/android))

## Exemplo
```dart
// errado: Future criado no build e context usado depois do await
// onPressed: () async { await api.pagar(id); Navigator.of(context).pop(); }
class _PagarState extends State<Pagar> {
  bool _enviando = false;

  Future<void> _pagar() async {
    if (_enviando) return;
    setState(() => _enviando = true);
    try {
      await widget.api.pagar(widget.pedidoId, chave: widget.chaveUnica);
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on ApiException {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Pagamento não confirmado. Confira o pedido.')),
      );
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  @override
  Widget build(BuildContext context) => FilledButton(
        onPressed: _enviando ? null : _pagar,
        child: const Text('Pagar'),
      );
}
```

## Muda entre versões
- 3.50: no Android, a versão de loja ignora rota inicial e ponto de entrada vindos de `Intent` de outro app. Antes, outro app podia abrir rota interna. ([doc](https://docs.flutter.dev/release/breaking-changes/stricter-android-entrypoint-intent-verification))
- 3.50: a versão de loja ignora opções do motor enviadas por `Intent`. ([doc](https://docs.flutter.dev/release/breaking-changes/restrict-android-engine-flags-release-mode))
- 3.50: Material e Cupertino viram os pacotes `material_ui` e `cupertino_ui`, e os de dentro do SDK ficam obsoletos. ([doc](https://docs.flutter.dev/release/breaking-changes/material-ui-and-cupertino-ui))
- `flutter_secure_storage` 11: quem vem de antes da 10 passa primeiro pela 10. Pular direto deixa o dado antigo ilegível. ([doc](https://pub.dev/packages/flutter_secure_storage/changelog))

## Manual oficial
- Segurança: https://docs.flutter.dev/security
- Mudanças que quebram: https://docs.flutter.dev/release/breaking-changes
