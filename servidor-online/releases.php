<?php
// Intermediário da API de releases do GitHub para o LauncherVI.
//
// GET releases.php?repo=<dono>/<repo>: a mesma resposta de
//   https://api.github.com/repos/<dono>/<repo>/releases?per_page=100
//
// Sem token, a API deixa 60 consultas por hora por IP, e várias casas podem dividir o mesmo IP.
// Aqui o servidor consulta uma vez por todos (com o token do config.php: 5.000 por hora), guarda a
// resposta por FRESCA segundos e devolve igual. GitHub fora ou no limite: a última guardada.
//
// Só leitura e só os repositórios do catálogo (REPOS): qualquer outro pedido é recusado.
// Cabeçalhos da resposta: X-LauncherVI-Releases: 1 (para o launcher saber que veio daqui e não de
// uma página de erro da hospedagem) e X-Buscado-Em (quando o servidor consultou o GitHub).

declare(strict_types=1);

// Os repositórios do GitHub do catalog/projects.json (sem os de `fonte`, que não estão lá), em minúsculas. Um teste do launcher confere a lista.
const REPOS = [
    'larpcity/larp',
    'delusionalwizard/delusion',
    'ricerboy/dropitlikeitshot',
    'skuza-oss/vodka',
    'ka1qux/clancy-larp',
    'dasidk/bandaid',
    'larpcity/larpcity-neo',
    'stiven0101/stivenlvdk',
    'vglalala/vodka-rdna',
    'nogueiraaaabb/aura',
    'larp-more-better/larp-more-better',
    'fablinoo/kelvaroq',
    'recompdev/tequila',
    'motherforge/mothercore',
];
const FRESCA = 120;      // segundos em que a resposta guardada vale sem perguntar ao GitHub
const FRESCA_404 = 120;  // repositório não encontrado: confere de novo depois disso
const TEMPO_LIMITE = 20; // segundos esperando o GitHub
const TAMANHO_MAXIMO = 8 * 1024 * 1024;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-LauncherVI-Releases: 1');

function responder(int $status, string $corpo, ?int $buscadoEm = null): void
{
    http_response_code($status);
    if ($buscadoEm !== null) header('X-Buscado-Em: ' . gmdate('Y-m-d\TH:i:s\Z', $buscadoEm));
    echo $corpo;
    exit;
}

function erro(int $status, string $mensagem): void
{
    responder($status, json_encode(['erro' => $mensagem], JSON_UNESCAPED_UNICODE));
}

function carregarConfig(): array
{
    $caminhos = [getenv('CONTADOR_CONFIG') ?: '', __DIR__ . '/config.php'];
    foreach ($caminhos as $c) {
        if ($c !== '' && is_file($c)) {
            $config = require $c;
            if (is_array($config)) return $config;
        }
    }
    return [];
}

/** Pasta das respostas guardadas, com um .htaccess que bloqueia o acesso pela web. */
function pastaCache(): string
{
    $pasta = getenv('RELEASES_CACHE') ?: __DIR__ . '/releases-cache';
    if (!is_dir($pasta)) mkdir($pasta, 0755, true);
    $htaccess = $pasta . '/.htaccess';
    if (!is_file($htaccess)) file_put_contents($htaccess, "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Deny from all\n</IfModule>\n");
    return $pasta;
}

/** @return array{status:int, etag:string, corpo:string}|null  null = sem resposta do GitHub */
function consultarGitHub(string $repo, string $token, string $etag): ?array
{
    $cabecalhos = [
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
        'User-Agent: LauncherVI-servidor',
    ];
    if ($token !== '') $cabecalhos[] = 'Authorization: Bearer ' . $token;
    if ($etag !== '') $cabecalhos[] = 'If-None-Match: ' . $etag; // 304 não gasta a cota
    $url = 'https://api.github.com/repos/' . $repo . '/releases?per_page=100';

    if (function_exists('curl_init')) {
        $respostaEtag = '';
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $cabecalhos,
            CURLOPT_TIMEOUT => TEMPO_LIMITE,
            CURLOPT_HEADERFUNCTION => function ($ch, string $linha) use (&$respostaEtag): int {
                if (stripos($linha, 'etag:') === 0) $respostaEtag = trim(substr($linha, 5));
                return strlen($linha);
            },
        ]);
        $corpo = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if (!is_string($corpo) || $status === 0) return null;
        return ['status' => $status, 'etag' => $respostaEtag, 'corpo' => $corpo];
    }

    $contexto = stream_context_create(['http' => [
        'header' => implode("\r\n", $cabecalhos),
        'timeout' => TEMPO_LIMITE,
        'ignore_errors' => true,
    ]]);
    $corpo = @file_get_contents($url, false, $contexto);
    $linhas = $http_response_header ?? [];
    if ($corpo === false || !$linhas || !preg_match('/^HTTP\/\S+ (\d{3})/', $linhas[0], $m)) return null;
    $respostaEtag = '';
    foreach ($linhas as $l) if (stripos($l, 'etag:') === 0) $respostaEtag = trim(substr($l, 5));
    return ['status' => (int) $m[1], 'etag' => $respostaEtag, 'corpo' => $corpo];
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') erro(405, 'método não aceito');
$repo = strtolower(trim((string) ($_GET['repo'] ?? '')));
if (!in_array($repo, REPOS, true)) erro(400, 'repositório não permitido');

try {
    $config = carregarConfig();
    $arquivo = pastaCache() . '/' . str_replace('/', '__', $repo) . '.json';

    // Um pedido por vez para cada repositório: 100 launchers abrindo juntos = 1 consulta ao GitHub.
    $trava = fopen($arquivo . '.lock', 'c');
    if ($trava === false) throw new RuntimeException('sem trava');
    flock($trava, LOCK_EX);

    $guardado = is_file($arquivo) ? json_decode((string) file_get_contents($arquivo), true) : null;
    if (!is_array($guardado) || !isset($guardado['em'], $guardado['status'], $guardado['corpo'])) $guardado = null;

    if ($guardado) {
        $validade = $guardado['status'] === 404 ? FRESCA_404 : FRESCA;
        if (time() - (int) $guardado['em'] < $validade) {
            responder((int) $guardado['status'], (string) $guardado['corpo'], (int) $guardado['em']);
        }
    }

    $etag = $guardado && $guardado['status'] === 200 ? (string) ($guardado['etag'] ?? '') : '';
    $r = consultarGitHub($repo, (string) ($config['github_token'] ?? ''), $etag);

    $novo = null;
    if ($r && $r['status'] === 304 && $guardado) {
        $novo = $guardado;
        $novo['em'] = time();
    } elseif ($r && $r['status'] === 200 && strlen($r['corpo']) <= TAMANHO_MAXIMO
        && is_array(json_decode($r['corpo'], true))) {
        $novo = ['em' => time(), 'status' => 200, 'etag' => $r['etag'], 'corpo' => $r['corpo']];
    } elseif ($r && in_array($r['status'], [404, 410, 451], true)) {
        $novo = ['em' => time(), 'status' => 404, 'etag' => '', 'corpo' => '{"message":"Not Found"}'];
    } else {
        // Limite, GitHub fora ou resposta estranha: a última guardada, se houver.
        if ($r) error_log('releases: GitHub respondeu HTTP ' . $r['status'] . ' para ' . $repo);
        if ($guardado) responder((int) $guardado['status'], (string) $guardado['corpo'], (int) $guardado['em']);
        erro(502, 'GitHub sem resposta');
    }

    $temp = $arquivo . '.' . bin2hex(random_bytes(6)) . '.tmp';
    file_put_contents($temp, json_encode($novo, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    rename($temp, $arquivo);
    responder((int) $novo['status'], (string) $novo['corpo'], (int) $novo['em']);
} catch (Throwable $e) {
    error_log('releases: ' . $e->getMessage());
    erro(500, 'falha no servidor');
}
