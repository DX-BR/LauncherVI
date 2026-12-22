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

## Intermediário das releases (`releases.php`)

A API do GitHub deixa só 60 consultas por hora por IP sem token, e várias casas podem dividir o mesmo IP. Quando a
API bloqueia o launcher, ele pede a lista de versões ao `releases.php`, que consulta o GitHub uma vez por todos (com o
token do servidor: 5.000 por hora), guarda a resposta por 2 minutos e devolve igual à da API. GitHub fora ou no
limite: devolve a última guardada.

- Só aceita os repositórios do catálogo (`REPOS` no começo do arquivo; um teste do launcher confere a lista). Projeto
  novo no catálogo: acrescente o repositório lá também.
- Só leitura de releases: não é um proxy aberto do GitHub.
- As respostas ficam em `releases-cache/`, criada sozinha com um `.htaccess` que bloqueia o acesso pela web.

Para subir: envie `releases.php` junto do `online.php` e preencha o `github_token` do `config.php` com um token
fine-grained criado em GitHub → Settings → Developer settings → Fine-grained tokens, com "Public repositories
(read-only)" e nenhuma permissão a mais. Sem token também funciona, com 60 consultas por hora para o servidor todo
(ainda bem melhor que cada casa sozinha, graças ao cache). Teste: `https://seu-dominio/LauncherVI/releases.php?repo=recompdev/tequila`
deve mostrar a lista de releases em JSON.

## Testar no PC

```sh
CONTADOR_CONFIG=caminho/do/config.php php -S 127.0.0.1:8080 -t servidor-online
curl -X POST -d '{"id":"0123456789abcdef0123456789abcdef","projeto":"larpcity","jogando":true}' http://127.0.0.1:8080/online.php
curl -i "http://127.0.0.1:8080/releases.php?repo=recompdev/tequila"
```
