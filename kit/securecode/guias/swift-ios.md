# Swift no iOS

Conferido em 31/12/2026, para a linha Swift 6.4, com Xcode 27 e iOS 27. Leia junto `.securecode/regras/mobile.md`.

## Faça
- Em `actor`, confira o estado de novo depois de cada `await`. Outra chamada pode entrar no meio e gastar o mesmo saldo. Marque a operação como em andamento antes de esperar. ([proposta](https://github.com/swiftlang/swift-evolution/blob/main/proposals/0306-actors.md))
- Ligue o modo de linguagem Swift 6 em cada alvo. Corrida de dados vira erro de compilação. ([doc](https://developer.apple.com/documentation/swift/adoptingswift6))
- Em trabalho longo, chame `Task.checkCancellation()`. Cancelar só avisa, não interrompe o código. ([doc](https://docs.swift.org/swift-book/documentation/the-swift-programming-language/concurrency/))
- No SwiftUI, carregue dados com `.task`. Ele cancela quando a tela sai. ([doc](https://developer.apple.com/documentation/swiftui/view/task(name:priority:file:line:_:)))
- Ao adaptar função com retorno por bloco, use `withCheckedThrowingContinuation` e chame `resume` uma única vez em todo caminho. Duas vezes é comportamento indefinido, e nenhuma prende a tarefa para sempre. ([doc](https://developer.apple.com/documentation/swift/checkedcontinuation))
- Confira o código HTTP em `HTTPURLResponse`. Resposta 401 ou 500 não vem como erro do `URLSession`. ([doc](https://developer.apple.com/documentation/foundation/fetching-website-data-into-memory))
- Dado sensível na rede: `URLSessionConfiguration.ephemeral`. A configuração padrão guarda cache e cookie em disco. ([doc](https://developer.apple.com/documentation/foundation/urlsessionconfiguration/ephemeral))
- Grave arquivo sensível com `.completeFileProtection`. O padrão deixa o arquivo legível desde o primeiro desbloqueio até desligar. ([doc](https://developer.apple.com/documentation/uikit/encrypting-your-app-s-files))
- Item que já existe no Keychain: `SecItemUpdate`. Um novo `SecItemAdd` com a mesma chave falha. Confira sempre o `OSStatus`. ([doc](https://developer.apple.com/documentation/security/updating-and-deleting-keychain-items))
- Chame o Keychain fora da thread principal, porque `SecItemAdd` bloqueia. ([doc](https://developer.apple.com/documentation/security/secitemadd(_:_:)))
- Log com `Logger` e `privacy: .private` em dado pessoal. Texto dinâmico já sai oculto, mas número inteiro, decimal e booleano saem visíveis. ([doc](https://developer.apple.com/documentation/os/generating-log-messages-from-your-code))
- Compra: libere só com `.verified`, valide a transação assinada também no servidor e chame `finish()` depois de entregar. ([verificação](https://developer.apple.com/documentation/storekit/verificationresult), [doc](https://developer.apple.com/documentation/storekit/transaction/finish()))
- App com C, C++ ou leitura de arquivo hostil: avalie a capacidade Enhanced Security e teste bem, porque ela fecha o app em acesso inválido à memória. ([doc](https://developer.apple.com/documentation/xcode/enabling-enhanced-security-for-your-app))

## Não faça
- Calar o compilador com `@unchecked Sendable` ou `nonisolated(unsafe)` sem trava que proteja todo acesso. A conferência é desligada. ([doc](https://developer.apple.com/documentation/swift/sendable))
- Proteger regra com `assert`. Ele some na versão de loja. Use `guard` com erro. `precondition` fica, mas derruba o app. ([doc](https://docs.swift.org/swift-book/documentation/the-swift-programming-language/thebasics/))
- Somar ou converter número vindo de fora sem conferir. Passar do limite do `Int` encerra o app. Use `addingReportingOverflow` e `Int(exactly:)`. ([doc](https://docs.swift.org/swift-book/documentation/the-swift-programming-language/thebasics/))
- Usar `!`, `try!` ou `as!` em resposta de API, link ou arquivo. Valor inesperado fecha o app.
- `NSKeyedUnarchiver.unarchiveObject(with:)`, descontinuado. Use `unarchivedObject(ofClass:from:)` com `NSSecureCoding`, que confere a classe antes de criar o objeto. ([doc](https://developer.apple.com/documentation/foundation/nssecurecoding))
- Usar `Insecure.MD5` ou `Insecure.SHA1` do CryptoKit em código novo. ([doc](https://developer.apple.com/documentation/cryptokit/insecure))
- Marcar item do Keychain com `kSecAttrSynchronizable` sem querer. Ele vai para o iCloud, e apagar remove de todos os aparelhos. ([doc](https://developer.apple.com/documentation/security/ksecattrsynchronizable))
- Deixar `isInspectable = true` no `WKWebView` da versão de loja. ([doc](https://developer.apple.com/documentation/webkit/wkwebview/isinspectable))

## Exemplo
```swift
enum ErroConta: Error { case valorInvalido, saldoInsuficiente }

actor Conta {
    private var saldoCentavos: Int

    init(saldoCentavos: Int) { self.saldoCentavos = saldoCentavos }

    // errado: o saldo é conferido antes do await e só baixa depois
    // guard saldoCentavos >= valor else { throw ErroConta.saldoInsuficiente }
    // try await enviar(valor)
    // saldoCentavos -= valor
    func pagar(_ valor: Int, enviar: @Sendable (Int) async throws -> Void) async throws {
        guard valor > 0 else { throw ErroConta.valorInvalido }
        guard saldoCentavos >= valor else { throw ErroConta.saldoInsuficiente }
        saldoCentavos -= valor
        do {
            try await enviar(valor)
        } catch {
            // só devolve se o servidor garante que não cobrou
            saldoCentavos += valor
            throw error
        }
    }
}
```
O saldo de verdade fica no servidor. Aqui o ponto é a ordem em volta do `await`.

## Muda entre versões
- Swift 6.2: dá para isolar o módulo inteiro no `MainActor`, e `@concurrent` marca o que roda em paralelo. Veja a opção do alvo antes de supor em qual thread o código roda. ([notas](https://www.swift.org/blog/swift-6.2-released/))
- App Store: desde 28/04/2026 o envio exige Xcode 26 ou mais novo, com o SDK do iOS 26. ([doc](https://developer.apple.com/support/upcoming-requirements/))
- App Store: desde 01/05/2024, API da lista de motivo obrigatório sem justificativa no manifesto de privacidade é recusada, inclusive em SDK de terceiro. ([doc](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api))

## Manual oficial
- Segurança: https://developer.apple.com/documentation/security
- Linguagem: https://docs.swift.org/swift-book/documentation/the-swift-programming-language/
