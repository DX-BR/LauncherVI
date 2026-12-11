<?php
// Copie para config.php, na mesma pasta do online.php, e preencha. Não commite o config.php.
// O .htaccess da pasta bloqueia o acesso a ele pela web.
return [
    // SQLite (mais simples): a pasta "contador" e o banco são criados sozinhos no primeiro acesso,
    // já com um .htaccess que bloqueia o acesso pela web.
    'dsn' => 'sqlite:' . __DIR__ . '/contador/online.sqlite',
    'usuario' => null,
    'senha' => null,

    // MySQL (se preferir):
    // 'dsn' => 'mysql:host=localhost;dbname=NOME_DO_BANCO;charset=utf8mb4',
    // 'usuario' => 'USUARIO_DO_BANCO',
    // 'senha' => 'SENHA_DO_BANCO',

    // Texto aleatório longo, usado só no hash do IP para o limite de avisos.
    'sal' => 'TROQUE_POR_UM_TEXTO_ALEATORIO_LONGO',

    // releases.php: token do GitHub (fine-grained, "Public repositories (read-only)", sem nenhuma
    // permissão a mais). Com ele, 5.000 consultas por hora; vazio, 60 por hora para o servidor todo.
    'github_token' => '',
];
