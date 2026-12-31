# Django

Conferido em 31/12/2026, para a linha 6.1 (6.1.4) e a LTS 5.2 (5.2.20).

## Faça
- Use 6.1.4, 6.0.11 ou 5.2.20, ou mais nova. Os avisos de dezembro de 2026 incluem injeção de SQL em `range` e `in`. ([avisos](https://docs.djangoproject.com/en/6.1/releases/security/))
- Exija login em tudo com `LoginRequiredMiddleware`, depois de `AuthenticationMiddleware`. Rota pública leva `@login_not_required`. ([doc](https://docs.djangoproject.com/en/6.1/ref/middleware/))
- Filtre pelo dono na consulta. `has_perm(perm, obj)` devolve sempre `False` no backend padrão, que não tem permissão por objeto. ([doc](https://docs.djangoproject.com/en/6.1/topics/auth/customizing/))
- `ModelForm` com lista explícita em `fields`. ([doc](https://docs.djangoproject.com/en/6.1/topics/forms/modelforms/))
- Chame `full_clean()` antes de `save()` quando não há formulário. `save()` não roda os validadores do modelo. ([doc](https://docs.djangoproject.com/en/6.1/ref/models/instances/))
- Saldo e estoque: `filter(id=x, saldo__gte=v).update(saldo=F("saldo") - v)` e confira se devolveu 1. ([doc](https://docs.djangoproject.com/en/6.1/ref/models/querysets/))
- Leu para decidir? `select_for_update()` dentro de `transaction.atomic()`. ([doc](https://docs.djangoproject.com/en/6.1/ref/models/querysets/))
- `get_or_create` só evita duplicata com restrição de unicidade no banco. ([doc](https://docs.djangoproject.com/en/6.1/ref/models/querysets/))
- E-mail, fila e cache depois da gravação: `transaction.on_commit(partial(...))`. ([doc](https://docs.djangoproject.com/en/6.1/topics/db/transactions/))
- CSP nativa: `ContentSecurityPolicyMiddleware`, `SECURE_CSP` com `CSP.NONCE` e o context processor `csp`. ([doc](https://docs.djangoproject.com/en/6.1/ref/csp/))
- Rode `manage.py check --deploy` com a configuração de produção. `SESSION_COOKIE_SECURE` é `False` e `SECURE_HSTS_SECONDS` é 0 por padrão. ([doc](https://docs.djangoproject.com/en/6.1/howto/deployment/checklist/))
- Limite tentativas de login por fora: o Django não faz isso. ([doc](https://docs.djangoproject.com/en/6.1/topics/security/))
- Limite o corpo também no proxy. Em ASGI, a requisição inteira pode ir para o disco antes de `DATA_UPLOAD_MAX_MEMORY_SIZE` agir. ([doc](https://docs.djangoproject.com/en/6.1/ref/settings/))
- HTML em Python: `format_html("<b>{}</b>", nome)`. Dado para script: filtro `json_script`. ([doc](https://docs.djangoproject.com/en/6.1/ref/utils/))

## Não faça
- `fields = "__all__"` ou `exclude`: campo novo no modelo fica editável sem ninguém notar. ([doc](https://docs.djangoproject.com/en/6.1/topics/forms/modelforms/))
- `mark_safe`, `|safe` ou `autoescape off` com dado de fora. Atributo sem aspas, como `class={{ x }}`, também fura o escape. ([doc](https://docs.djangoproject.com/en/6.1/topics/security/))
- Montar SQL de `raw()`, `extra()` ou `RawSQL` com f-string, ou pôr aspas em volta de `%s`. Use `params`. ([doc](https://docs.djangoproject.com/en/6.1/topics/db/sql/))
- Passar dicionário do usuário em `**extra` de `Func`: vai direto para o SQL. ([doc](https://docs.djangoproject.com/en/6.1/ref/models/expressions/))
- Contar com `save()` ou sinais em `update()`, `bulk_create()` e `bulk_update()`: não são chamados. Auditoria e validação ali não rodam. ([doc](https://docs.djangoproject.com/en/6.1/ref/models/querysets/))
- Capturar erro de banco dentro do `atomic()`: envolva o bloco por fora. ([doc](https://docs.djangoproject.com/en/6.1/topics/db/transactions/))
- Transação em código `async`: não funciona. Ponha em função síncrona, chamada com `sync_to_async`. ([doc](https://docs.djangoproject.com/en/6.1/topics/async/))
- `SECURE_PROXY_SSL_HEADER` sem proxy que apague o cabeçalho vindo do cliente: ele passa a mentir que é HTTPS. ([doc](https://docs.djangoproject.com/en/6.1/ref/settings/))
- Ler `request.META["HTTP_HOST"]`: pula `ALLOWED_HOSTS`. Use `request.get_host()`. ([doc](https://docs.djangoproject.com/en/6.1/topics/security/))
- Ir para produção com o backend de tarefas padrão: ele executa na hora, dentro da requisição. ([doc](https://docs.djangoproject.com/en/6.1/topics/tasks/))

## Exemplo
```python
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.db.models import F
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_POST

# errado: conta de qualquer um, e dois saques ao mesmo tempo passam
# conta = Conta.objects.get(id=conta_id)
# conta.saldo -= valor
# conta.save()
@login_required
@require_POST
def sacar(request, conta_id):
    form = SaqueForm(request.POST)  # valor com min_value=1
    if not form.is_valid():
        return JsonResponse({"erro": "dados inválidos"}, status=400)
    valor = form.cleaned_data["valor"]
    conta = get_object_or_404(Conta, id=conta_id, dono=request.user)
    with transaction.atomic():
        mudou = Conta.objects.filter(id=conta.id, saldo__gte=valor).update(
            saldo=F("saldo") - valor
        )
        if mudou:
            Saque.objects.create(conta=conta, valor=valor)
    if not mudou:
        return JsonResponse({"erro": "saldo insuficiente"}, status=409)
    return JsonResponse({"ok": True})
```

## Muda entre versões
- 6.0: chegam a CSP nativa e as tarefas em segundo plano. Exige Python 3.12. ([notas](https://docs.djangoproject.com/en/6.1/releases/6.0/))
- 6.1: cookie assinado no formato antigo é recusado. `SIGNED_COOKIE_LEGACY_SALT_FALLBACK` aceita os dois durante a troca. ([notas](https://docs.djangoproject.com/en/6.1/releases/6.1/))
- 6.1: `MAILERS` substitui as configurações `EMAIL_*`, agora obsoletas. ([notas](https://docs.djangoproject.com/en/6.1/releases/6.1/))

## Manual oficial
- Segurança: https://docs.djangoproject.com/en/6.1/topics/security/
- Versões com suporte: https://www.djangoproject.com/download/
