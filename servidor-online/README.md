# Contador de online do LauncherVI

Mostra no launcher quantas pessoas estão com ele aberto agora e quantas estão jogando (e, passando o mouse, quantas em
cada projeto).

Cada launcher aberto manda um aviso com um código anônimo (sorteado no PC; não leva nome, PC nem nada da pessoa), o
projeto que está rodando e se o jogo está aberto: ao abrir, quando o jogo abre ou fecha e a cada 30 s. Ao fechar, manda
"saí" e sai da conta na hora; quem some sem avisar sai em 90 s. O IP só é usado, com hash e sal, para limitar 30
avisos por minuto; nada além da conta fica guardado. Dá para desligar nas Configurações do launcher.

## Subir na hospedagem

Tudo fica numa pasta dentro da pública (ex.: `public_html/LauncherVI/`):

1. Envie `online.php` e `.htaccess` (ele bloqueia o acesso pela web a tudo, menos ao `online.php`).
2. Copie `config.exemplo.php` para `config.php` na mesma pasta e troque o `sal` por um texto aleatório longo.
3. Abra `https://seu-dominio/LauncherVI/online.php` no navegador: deve aparecer `{"online":0,"jogando":0,"projetos":{}}`.

Com SQLite, a pasta `contador/` e o banco são criados sozinhos no primeiro acesso, já com um `.htaccess` que bloqueia a
pasta. As tabelas também são criadas sozinhas. Precisa de PHP 7.4+ com PDO (SQLite ou MySQL).

## Testar no PC

```sh
CONTADOR_CONFIG=caminho/do/config.php php -S 127.0.0.1:8080 -t servidor-online
curl -X POST -d '{"id":"0123456789abcdef0123456789abcdef","projeto":"larpcity","jogando":true}' http://127.0.0.1:8080/online.php
```
