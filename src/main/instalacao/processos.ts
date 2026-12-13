import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { extname, join } from 'node:path'

export interface OpcoesExecucao {
  cwd: string
  /** Nome curto para o arquivo de log (ex.: "larpgpufixer"). */
  rotulo: string
  timeoutMs: number
  env?: Record<string, string>
}

export interface ResultadoExecucao {
  /** Código de saída; null quando o processo foi encerrado por tempo esgotado. */
  codigo: number | null
  /** Arquivo com tudo o que o processo escreveu. */
  log: string
  /** Últimas linhas da saída, para mostrar em mensagens. */
  final: string
}

/**
 * Ambiente dos processos que o LauncherVI abre: o dele, sem o `PSModulePath`, mais `extra`. Aberto a
 * partir do PowerShell 7, o LauncherVI herda o `PSModulePath` de lá, e o Windows PowerShell 5.1 (dos
 * scripts dos projetos) carrega os módulos do 7 e perde cmdlets como o `Get-FileHash`. Sem a
 * variável, cada PowerShell monta o caminho padrão dele.
 */
export function ambienteFilho(
  extra: Record<string, string> = {},
  base: NodeJS.ProcessEnv = process.env
): NodeJS.ProcessEnv {
  const env = { ...base }
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'psmodulepath') delete env[k]
  return { ...env, ...extra }
}

/** Roda um programa ou script, sem janela, sem entrada, com a saída num log. */
export type Executor = (
  arquivo: string,
  args: string[],
  op: OpcoesExecucao
) => Promise<ResultadoExecucao>

/**
 * Monta `& 'script.ps1' args` para o `-Command`. Com `-File` uma lista como `D3D12,SDL3` chega ao
 * script como um texto só; aqui ela vira array. Nomes de parâmetro e palavras simples vão como
 * estão; o resto (caminhos) vai entre aspas simples.
 */
export function comandoPowerShell(script: string, args: string[]): string {
  const aspas = (t: string): string => `'${t.replace(/'/g, "''")}'`
  const simples = /^-?[A-Za-z0-9_]+(?:,[A-Za-z0-9_]+)*$/
  const partes = ['&', aspas(script), ...args.map((a) => (simples.test(a) ? a : aspas(a)))]
  // Erro que encerra o script (throw) vira saída 1; senão vale o `exit` do próprio script.
  return `try { ${partes.join(' ')}; if ($LASTEXITCODE) { exit $LASTEXITCODE } } catch { $_ | Out-String | Write-Host; exit 1 }`
}

/** Executor real: `.ps1` vai pelo Windows PowerShell; o resto roda direto. */
export function criarExecutor(pastaLogs: string): Executor {
  return async (arquivo, args, op) => {
    await mkdir(pastaLogs, { recursive: true })
    const carimbo = new Date().toISOString().replace(/[:.]/g, '-')
    const log = join(pastaLogs, `${op.rotulo}-${carimbo}.log`)
    const saida = createWriteStream(log)
    const [cmd, argv] =
      extname(arquivo).toLowerCase() === '.ps1'
        ? [
            'powershell.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-ExecutionPolicy',
              'Bypass',
              '-Command',
              comandoPowerShell(arquivo, args)
            ]
          ]
        : [arquivo, args]
    saida.write(`> ${cmd} ${argv.join(' ')}\n  (em ${op.cwd})\n\n`)

    return new Promise<ResultadoExecucao>((resolve, reject) => {
      let final = ''
      const guardar = (b: Buffer): void => {
        saida.write(b)
        final = (final + b.toString('utf8')).slice(-4000)
      }
      const filho = spawn(cmd, argv, {
        cwd: op.cwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: ambienteFilho(op.env)
      })
      const tempo = setTimeout(() => {
        saida.write(
          `\n[LauncherVI] tempo esgotado (${op.timeoutMs / 1000} s); processo encerrado.\n`
        )
        filho.kill()
      }, op.timeoutMs)
      filho.stdout.on('data', guardar)
      filho.stderr.on('data', guardar)
      filho.on('error', (e) => {
        clearTimeout(tempo)
        saida.end()
        reject(e)
      })
      filho.on('close', (codigo, sinal) => {
        clearTimeout(tempo)
        saida.end(`\n[LauncherVI] saída: ${codigo ?? sinal}\n`)
        const linhas = final.trim().split(/\r?\n/).slice(-6).join('\n')
        resolve({ codigo: sinal ? null : codigo, log, final: linhas })
      })
    })
  }
}

/** Nome do processo do jogo, aberto pelos launchers dos projetos (de qualquer pasta). */
export const PROCESSO_JOGO = 'game_scarlett_master'

/**
 * Se o processo do jogo está aberto (de qualquer pasta). Usa o tasklist, que vê também processos
 * abertos como administrador. Na dúvida (erro), responde que não.
 */
export async function jogoAberto(): Promise<boolean> {
  if (process.platform !== 'win32') return false
  return new Promise((resolve) => {
    let texto = ''
    const filho = spawn(
      'tasklist.exe',
      ['/FI', `IMAGENAME eq ${PROCESSO_JOGO}.exe`, '/FO', 'CSV', '/NH'],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
    )
    filho.stdout.on('data', (b: Buffer) => (texto += b.toString('utf8')))
    filho.on('error', () => resolve(false))
    filho.on('close', () => resolve(texto.toLowerCase().includes(`"${PROCESSO_JOGO}.exe"`)))
  })
}

/**
 * Nomes dos processos rodando a partir de dentro de `pasta` (ex.: o jogo aberto). Com
 * `comJogo`, entra também o processo do jogo onde quer que ele esteja (o Clancy pode usar outra
 * cópia, e o caminho de um processo como administrador não é visível).
 */
export async function processosNaPasta(pasta: string, comJogo = false): Promise<string[]> {
  if (process.platform !== 'win32') return []
  const script =
    "$p = $env:LVI_PASTA.TrimEnd('\\') + '\\'; " +
    'Get-Process | Where-Object { ($_.Path -and $_.Path.StartsWith($p, [StringComparison]::OrdinalIgnoreCase)) -or ($env:LVI_JOGO -and $_.ProcessName -eq $env:LVI_JOGO) } | ' +
    "ForEach-Object { $_.ProcessName + '.exe' } | Sort-Object -Unique"
  const codificado = Buffer.from(script, 'utf16le').toString('base64')
  return new Promise((resolve) => {
    let texto = ''
    const filho = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', codificado],
      {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
        env: ambienteFilho({ LVI_PASTA: pasta, LVI_JOGO: comJogo ? PROCESSO_JOGO : '' })
      }
    )
    filho.stdout.on('data', (b: Buffer) => (texto += b.toString('utf8')))
    // Se não der para saber, não bloqueia: o Windows recusa apagar arquivos em uso de qualquer jeito.
    filho.on('error', () => resolve([]))
    filho.on('close', () =>
      resolve(
        texto
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
      )
    )
  })
}
