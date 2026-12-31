# Kotlin no Android

Conferido em 31/12/2026, para a linha Kotlin 2.5, com Android 17 (API 37) e Android Gradle Plugin 9.5. Leia junto `.securecode/regras/mobile.md`.

## Faça
- Relance `CancellationException` sempre que capturar `Exception` ou `Throwable` em corrotina. Prefira capturar o tipo exato, como `IOException`. Engolir o cancelamento deixa a tarefa viva. ([doc](https://kotlinlang.org/docs/coroutines-cancellation.html))
- Trate a falha dentro do `launch` de `viewModelScope` e `lifecycleScope`. Exceção solta ali fecha o app. ([doc](https://developer.android.com/kotlin/coroutines/coroutines-best-practices))
- Colete `Flow` com `collectAsStateWithLifecycle` no Compose ou `repeatOnLifecycle` em View. Só com `launch`, a coleta continua com a tela escondida. ([doc](https://developer.android.com/kotlin/flow/stateflow-and-sharedflow))
- Declare como anulável (`String?`) o que vem de Java sem anotação. O compilador não avisa, e o nulo só quebra em execução. ([doc](https://kotlinlang.org/docs/java-interop.html))
- Receptor registrado no código: passe `RECEIVER_NOT_EXPORTED`, salvo se outro app precisa chamar. Só para aviso do sistema, a marca é dispensada. ([doc](https://developer.android.com/about/versions/14/behavior-changes-14))
- Ligue `android:intentMatchingFlags="enforceIntentFilter"` no `<application>`. Desde o Android 16 isso recusa `Intent` de outro app que não casa com o filtro declarado, e vem desligado. ([doc](https://developer.android.com/about/versions/16/behavior-changes-16))
- Precisa repassar uma `Intent` recebida dentro de outra? Passe por `IntentSanitizer`, com componente, dado e tipo permitidos, e `sanitizeByThrowing`. ([doc](https://developer.android.com/privacy-and-security/risks/intent-redirection))
- Arquivo recebido de outro app: grave com nome gerado por você. O nome vindo do `ContentProvider` pode sobrescrever arquivo interno. ([doc](https://developer.android.com/privacy-and-security/risks/untrustworthy-contentprovider-provided-filename))
- Ponte com WebView: `WebViewCompat.addWebMessageListener` com a lista exata de origens. ([doc](https://developer.android.com/develop/ui/views/layout/webapps/native-api-access-jsbridge))
- SQL direto: valor em `?` com a lista de argumentos, nunca com `$variavel` no texto. ([doc](https://developer.android.com/privacy-and-security/risks/sql-injection))
- Botão de pagar, autorizar ou apagar: `filterTouchesWhenObscured="true"`, contra outra janela por cima. ([doc](https://developer.android.com/privacy-and-security/risks/tapjacking))
- Código por SMS: SMS Retriever ou SMS User Consent. Com alvo na API 37, a leitura comum de SMS com código atrasa três horas. ([doc](https://developer.android.com/about/versions/17/behavior-changes-17))
- Ao compartilhar arquivo ou abrir a câmera, conceda a URI com `FLAG_GRANT_READ_URI_PERMISSION`. A câmera pede também a de escrita. O Android 18 deixa de conceder sozinho. ([doc](https://developer.android.com/about/versions/17/behavior-changes-all))
- `Uri` de outro app: aceite só `content://` e recuse provedor do seu próprio app. `file://` faz o app ler o próprio arquivo interno. ([doc](https://developer.android.com/privacy-and-security/risks/content-resolver))

## Não faça
- `runCatching` em volta de função `suspend` sem relançar o cancelamento. Ele captura todo `Throwable`. ([doc](https://kotlinlang.org/api/core/kotlin-stdlib/kotlin/run-catching.html))
- Registrar no log uma `data class` com token ou dado pessoal. O `toString()` gerado mostra todas as propriedades do construtor. ([doc](https://kotlinlang.org/docs/data-classes.html))
- Usar `addJavascriptInterface` com página que pode ter conteúdo de fora. O objeto aparece em todo `iframe`, e o app não sabe quem chamou. ([doc](https://developer.android.com/privacy-and-security/risks/insecure-webview-native-bridges))
- Decidir permissão por `getCallingActivity() != null` ou esperar exceção de `checkCallingPermission()`. Ela devolve um inteiro, que precisa ser comparado. ([doc](https://developer.android.com/privacy-and-security/risks/intent-redirection))
- `fallbackToDestructiveMigration()` no Room com dado que só existe no aparelho. Sem migração escrita, apaga tudo. ([doc](https://developer.android.com/training/data-storage/room/migrating-db-versions))
- Baixar e carregar DEX, JAR ou `.so`. Se for inevitável, o arquivo precisa estar como só leitura antes da carga. ([doc](https://developer.android.com/about/versions/17/behavior-changes-17))
- Fixar o provedor em `Cipher.getInstance(..., "BC")`. Indique provedor só para o Android Keystore. ([doc](https://developer.android.com/privacy-and-security/cryptography))

## Exemplo
```kotlin
// errado: usa o nome enviado pelo outro app e engole o cancelamento
// runCatching { copiar(uri, File(context.filesDir, nomeRecebido)) }
suspend fun importar(context: Context, uri: Uri, limite: Long): File? =
    withContext(Dispatchers.IO) {
        // só content://, e nunca um provedor do próprio app
        val autoridade = uri.authority?.substringAfterLast('@')
        if (uri.scheme != "content" || autoridade == null) return@withContext null
        val provedor = context.packageManager.resolveContentProvider(autoridade, 0)
        if (provedor?.packageName == context.packageName) return@withContext null
        val destino = File.createTempFile("importado", null, context.cacheDir)
        try {
            val entrada = context.contentResolver.openInputStream(uri)
                ?: throw IOException("arquivo indisponível")
            entrada.use { origem ->
                destino.outputStream().use { saida ->
                    val bloco = ByteArray(8192)
                    var total = 0L
                    while (true) {
                        ensureActive()
                        val lidos = origem.read(bloco)
                        if (lidos < 0) break
                        total += lidos
                        if (total > limite) throw IOException("arquivo grande demais")
                        saida.write(bloco, 0, lidos)
                    }
                }
            }
            destino
        } catch (e: CancellationException) {
            destino.delete()
            throw e
        } catch (e: IOException) {
            destino.delete()
            null
        } catch (e: SecurityException) {
            destino.delete()
            null
        }
    }
```

## Muda entre versões
- Google Play: desde 31/08/2026, app novo e atualização de celular pedem alvo na API 36 ou mais nova. ([doc](https://developer.android.com/google/play/requirements/target-sdk))
- Alvo na API 37: rede local pede `ACCESS_LOCAL_NETWORK`, e a transparência de certificado vem ligada. ([doc](https://developer.android.com/about/versions/17/behavior-changes-17))
- Alvo na API 37: `setContentCaptureEnabled(false)` não faz mais efeito. Use `FLAG_SECURE`. ([doc](https://developer.android.com/about/versions/17/behavior-changes-17))
- AGP 9.0: o Kotlin já vem embutido. Tire o plugin `kotlin-android`. ([doc](https://developer.android.com/build/migrate-to-built-in-kotlin))
- AGP 9.3: o R8 é ligado no bloco `optimization`. Antes, com `isMinifyEnabled`. ([doc](https://developer.android.com/topic/performance/app-optimization/enable-app-optimization))

## Manual oficial
- Riscos no Android: https://developer.android.com/privacy-and-security/risks
- Kotlin: https://kotlinlang.org/docs/home.html
