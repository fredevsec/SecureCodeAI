# Nginx

Conferido em 31/12/2026, para Nginx 1.30.9 (estável) e 1.31.11 (principal).

## Faça
- Use 1.30.9 ou mais nova na linha estável, ou 1.31.11 na principal. As anteriores têm falha de memória conhecida, e a linha 1.28 não recebeu essas correções. ([avisos](https://nginx.org/en/security_advisories.html))
- Repita todos os `add_header` no bloco que declara algum. Um só no `location` descarta os herdados, inclusive CSP e HSTS. Desde a 1.29.3, `add_header_inherit merge;` resolve. ([doc](https://nginx.org/en/docs/http/ngx_http_headers_module.html#add_header))
- Ponha `always` em cabeçalho de segurança. Sem isso, ele some nas respostas 4xx e 5xx. ([doc](https://nginx.org/en/docs/http/ngx_http_headers_module.html#add_header))
- Trate `proxy_set_header` do mesmo jeito: um no `location` descarta todos os de cima, até o `Host`. ([doc](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header))
- Termine com `/` o `location` e o caminho do `alias`. Em `location /i` com `alias /dados/img/;`, o pedido `/i../segredo` sai da pasta. ([gixy](https://github.com/yandex/gixy/blob/master/docs/en/plugins/aliastraversal.md))
- Crie um servidor padrão que recusa: `listen 443 ssl default_server;` com `ssl_reject_handshake on;`. Sem ele, nome desconhecido cai no primeiro bloco. ([doc](https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_reject_handshake))
- Na borda, envie `X-Forwarded-For $remote_addr`. `$proxy_add_x_forwarded_for` só acrescenta ao que o cliente mandou. ([doc](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#variables))
- Atrás de CDN ou balanceador, liste as faixas exatas em `set_real_ip_from`. Só então o IP do cabeçalho vale para bloqueio e limite. ([doc](https://nginx.org/en/docs/http/ngx_http_realip_module.html))
- Com `proxy_pass https://`, ligue `proxy_ssl_verify on`, `proxy_ssl_server_name on` e informe `proxy_ssl_trusted_certificate`. A conferência vem desligada. ([doc](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_ssl_verify))
- Limite login por `$binary_remote_addr` e responda 429 com `limit_req_status`. O padrão é 503. ([doc](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html))
- Sirva arquivo privado com `internal` e `X-Accel-Redirect`, depois que a aplicação autorizar. Acesso direto dá 404. ([doc](https://nginx.org/en/docs/http/ngx_http_core_module.html#internal))
- Rode `nginx -t` antes de recarregar.

## Não faça
- `proxy_pass` com destino montado de `$http_*` ou `$arg_*`, nem `root` com `$http_host`. O cliente passa a escolher o servidor ou a pasta. ([doc](https://nginx.org/en/security_threat_model.html))
- `return 301 https://$host$uri`. `$uri` vem decodificada e deixa passar quebra de linha. Use `$request_uri`. ([gixy](https://github.com/yandex/gixy/blob/master/docs/en/plugins/httpsplitting.md))
- `proxy_set_header Host $http_host`. Use `$host` e nomes exatos em `server_name`. ([gixy](https://github.com/yandex/gixy/blob/master/docs/en/plugins/hostspoofing.md))
- `proxy_cache_key "$uri"` em sistema com várias empresas. Uma pode receber a resposta da outra. ([doc](https://nginx.org/en/security_threat_model.html))
- `satisfy any` junto de `allow` e senha, se os dois são obrigatórios. Basta um para entrar. ([doc](https://nginx.org/en/docs/http/ngx_http_core_module.html#satisfy))
- `merge_slashes off`. `//admin/` deixa de casar com `location /admin/`. ([doc](https://nginx.org/en/docs/http/ngx_http_core_module.html#merge_slashes))
- `ssl_early_data on` em rota que muda dado. O pedido pode ser repetido por terceiro. ([doc](https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_early_data))
- Contar com `server_tokens off` como defesa. Só esconde a versão. ([doc](https://nginx.org/en/security_threat_model.html))

## Exemplo
```nginx
limit_req_zone $binary_remote_addr zone=login:10m rate=5r/m;

server {
    listen 443 ssl default_server;
    ssl_reject_handshake on;
}

server {
    listen 443 ssl;
    server_name app.example.com;
    ssl_certificate     /etc/nginx/tls/app.crt;
    ssl_certificate_key /etc/nginx/tls/app.key;
    client_max_body_size 2m;

    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options nosniff always;

    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;

    # errado: location /img { alias /srv/app/img/; }
    location /img/ {
        alias /srv/app/img/;
    }

    # errado: location = /login deixa /login/ e /LOGIN sem limite
    location ~* ^/login/?$ {
        limit_req zone=login burst=5 nodelay;
        limit_req_status 429;
        proxy_pass http://127.0.0.1:3000;
    }

    location / {
        # errado: add_header X-Pagina app; aqui apagaria os dois cabeçalhos acima
        proxy_pass http://127.0.0.1:3000;
    }
}
```

## Muda entre versões
- 1.29.7: o proxy passou a usar HTTP/1.1 com conexão mantida por padrão. Antes, exigia `proxy_http_version 1.1`. ([mudanças](https://nginx.org/en/CHANGES))
- 1.29.3: chegou `add_header_inherit`. Em versão mais velha, a diretiva impede o início. ([doc](https://nginx.org/en/docs/http/ngx_http_headers_module.html#add_header_inherit))
- 1.27.3: TLS 1.0 e 1.1 saíram do padrão. Remova `ssl_protocols` antigo que ainda os liga. ([mudanças](https://nginx.org/en/CHANGES))
- 1.25.1: a diretiva `ssl on` deixou de existir. Use `listen 443 ssl`. ([mudanças](https://nginx.org/en/CHANGES))

## Manual oficial
- [Avisos de segurança](https://nginx.org/en/security_advisories.html)
- [Modelo de ameaças](https://nginx.org/en/security_threat_model.html)
- [Como o servidor é escolhido](https://nginx.org/en/docs/http/request_processing.html)
