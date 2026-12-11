<?php
// Contador de jogadores online do LauncherVI.
//
// POST (JSON): {"id": "<32 hex>", "projeto": "<id>" | null, "jogando": bool, "sair": bool}
//   grava (ou apaga, com "sair") a presença do launcher e responde a conta.
// GET: só a conta.
// Resposta: {"online": N, "jogando": M, "projetos": {"<id>": jogando nele}}
//
// A configuração é o config.php ao lado deste arquivo (fora do repositório; veja
// config.exemplo.php e README.md). O .htaccess da pasta bloqueia o acesso a ele e ao banco.

declare(strict_types=1);

const VALIDADE = 90;          // segundos sem aviso até sair da conta
const AVISOS_POR_MINUTO = 30; // por IP

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function responder(int $status, array $corpo): void
{
    http_response_code($status);
    echo json_encode($corpo, JSON_UNESCAPED_UNICODE);
    exit;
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
    responder(500, ['erro' => 'sem configuração']);
}

/** Cria a pasta do banco SQLite com um .htaccess que bloqueia o acesso pela web. */
function prepararPastaSqlite(string $dsn): void
{
    if (strpos($dsn, 'sqlite:') !== 0) return;
    $pasta = dirname(substr($dsn, 7));
    if (!is_dir($pasta)) mkdir($pasta, 0755, true);
    $htaccess = $pasta . '/.htaccess';
    if (!is_file($htaccess)) file_put_contents($htaccess, "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Deny from all\n</IfModule>\n");
}

function conectar(array $config): PDO
{
    prepararPastaSqlite((string) $config['dsn']);
    $pdo = new PDO($config['dsn'], $config['usuario'] ?? null, $config['senha'] ?? null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $sqlite = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
    if ($sqlite) {
        $pdo->exec('PRAGMA busy_timeout = 3000');
        $pdo->exec('PRAGMA journal_mode = WAL');
        $pdo->exec('PRAGMA synchronous = NORMAL');
    }
    $pdo->exec('CREATE TABLE IF NOT EXISTS presenca (
        id CHAR(32) NOT NULL PRIMARY KEY,
        projeto VARCHAR(40) NULL,
        jogando SMALLINT NOT NULL,
        visto INTEGER NOT NULL' . ($sqlite ? '' : ', INDEX idx_visto (visto)') . '
    )');
    $pdo->exec('CREATE TABLE IF NOT EXISTS limite (
        ip CHAR(64) NOT NULL PRIMARY KEY,
        janela INTEGER NOT NULL,
        n INTEGER NOT NULL
    )');
    if ($sqlite) $pdo->exec('CREATE INDEX IF NOT EXISTS idx_visto ON presenca (visto)');
    return $pdo;
}

/** Conta o aviso no limite do IP (guardado só como hash com sal); false se passou do limite. */
function dentroDoLimite(PDO $pdo, string $sal): bool
{
    $ip = hash('sha256', $sal . ($_SERVER['REMOTE_ADDR'] ?? ''));
    $janela = intdiv(time(), 60);
    $st = $pdo->prepare('SELECT janela, n FROM limite WHERE ip = ?');
    $st->execute([$ip]);
    $linha = $st->fetch();
    $n = ($linha && (int) $linha['janela'] === $janela) ? (int) $linha['n'] + 1 : 1;
    $pdo->prepare('REPLACE INTO limite (ip, janela, n) VALUES (?, ?, ?)')->execute([$ip, $janela, $n]);
    return $n <= AVISOS_POR_MINUTO;
}

function conta(PDO $pdo): array
{
    $desde = time() - VALIDADE;
    $st = $pdo->prepare('SELECT COUNT(*) AS online, COALESCE(SUM(jogando), 0) AS jogando FROM presenca WHERE visto >= ?');
    $st->execute([$desde]);
    $total = $st->fetch();
    $st = $pdo->prepare('SELECT projeto, COUNT(*) AS n FROM presenca
        WHERE visto >= ? AND jogando = 1 AND projeto IS NOT NULL GROUP BY projeto');
    $st->execute([$desde]);
    $projetos = new stdClass();
    foreach ($st->fetchAll() as $l) $projetos->{$l['projeto']} = (int) $l['n'];
    return ['online' => (int) $total['online'], 'jogando' => (int) $total['jogando'], 'projetos' => $projetos];
}

$config = carregarConfig();
try {
    $pdo = conectar($config);
    $metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($metodo === 'POST') {
        $bruto = file_get_contents('php://input', false, null, 0, 1024);
        $dados = json_decode($bruto === false ? '' : $bruto, true);
        if (!is_array($dados)) responder(400, ['erro' => 'JSON inválido']);

        $id = $dados['id'] ?? null;
        if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/', $id)) responder(400, ['erro' => 'id inválido']);
        $projeto = $dados['projeto'] ?? null;
        if ($projeto !== null && (!is_string($projeto) || !preg_match('/^[a-z0-9-]{1,40}$/', $projeto))) {
            responder(400, ['erro' => 'projeto inválido']);
        }
        $jogando = ($dados['jogando'] ?? false) === true && $projeto !== null;

        if (!dentroDoLimite($pdo, (string) ($config['sal'] ?? ''))) responder(429, ['erro' => 'avisos demais']);

        if (($dados['sair'] ?? false) === true) {
            $pdo->prepare('DELETE FROM presenca WHERE id = ?')->execute([$id]);
        } else {
            $pdo->prepare('REPLACE INTO presenca (id, projeto, jogando, visto) VALUES (?, ?, ?, ?)')
                ->execute([$id, $projeto, $jogando ? 1 : 0, time()]);
        }

        // Limpeza de vez em quando: presenças vencidas e limites de minutos passados.
        if (random_int(1, 20) === 1) {
            $pdo->prepare('DELETE FROM presenca WHERE visto < ?')->execute([time() - VALIDADE]);
            $pdo->prepare('DELETE FROM limite WHERE janela < ?')->execute([intdiv(time(), 60)]);
        }
    } elseif ($metodo !== 'GET') {
        responder(405, ['erro' => 'método não aceito']);
    }

    responder(200, conta($pdo));
} catch (Throwable $e) {
    error_log('contador: ' . $e->getMessage());
    responder(500, ['erro' => 'falha no servidor']);
}
