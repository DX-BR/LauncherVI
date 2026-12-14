import { spawn } from 'node:child_process'
import { ambienteFilho } from '../instalacao/processos'

/** Processo da partida (o que o LauncherVI abriu e o que ele abriu depois). */
export interface ProcessoPartida {
  pid: number
  nome: string
  /** Tem janela principal (pode receber o pedido para fechar). */
  janela: boolean
}

/** O que fazer com os processos da partida: só listar, pedir para fechar ou encerrar à força. */
export type AcaoProcessos = 'listar' | 'fechar' | 'forcar'

export interface AlvoPartida {
  /** PID do que o LauncherVI iniciou (pode já ter saído). */
  raiz: number | undefined
  /** Começo da partida: processos mais antigos não são dela (evita PID reaproveitado). */
  desde: Date
  /** Pasta da instalação: os processos de dentro dela abertos na partida também entram. */
  pasta: string
}

export type ProcessosPartida = (
  acao: AcaoProcessos,
  alvo: AlvoPartida
) => Promise<ProcessoPartida[]>

/**
 * Acha a árvore de processos da partida: a raiz, os descendentes dela (pelo ParentProcessId, que
 * continua valendo depois que o pai sai) e os processos da pasta da instalação, todos criados
 * depois do começo da partida. `fechar` manda WM_CLOSE (CloseMainWindow) para os que têm janela;
 * `forcar` encerra todos. Devolve os processos achados antes da ação.
 */
const SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$estilo = [Globalization.DateTimeStyles]::RoundtripKind
$desde = [datetime]::Parse($env:LVI_DESDE, [Globalization.CultureInfo]::InvariantCulture, $estilo).ToUniversalTime().AddSeconds(-2)
$raiz = [int]$env:LVI_RAIZ
$pasta = $env:LVI_PASTA.TrimEnd('\') + '\'
$todos = @(Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.CreationDate -and $_.CreationDate.ToUniversalTime() -ge $desde })
$ids = New-Object 'System.Collections.Generic.HashSet[int]'
foreach ($x in $todos) {
  if (($raiz -gt 0 -and $x.ProcessId -eq $raiz) -or ($x.ExecutablePath -and $x.ExecutablePath.StartsWith($pasta, [StringComparison]::OrdinalIgnoreCase))) { [void]$ids.Add([int]$x.ProcessId) }
}
do {
  $n = $ids.Count
  foreach ($x in $todos) {
    if (($raiz -gt 0 -and $x.ParentProcessId -eq $raiz) -or $ids.Contains([int]$x.ParentProcessId)) { [void]$ids.Add([int]$x.ProcessId) }
  }
} while ($ids.Count -ne $n)
$saida = @(foreach ($id in $ids) {
  $g = Get-Process -Id $id
  if (-not $g) { continue }
  $janela = $g.MainWindowHandle -ne [IntPtr]::Zero
  [pscustomobject]@{ pid = $id; nome = $g.ProcessName + '.exe'; janela = $janela }
  if ($env:LVI_ACAO -eq 'fechar' -and $janela) { [void]$g.CloseMainWindow() }
  if ($env:LVI_ACAO -eq 'forcar') { Stop-Process -Id $id -Force }
})
[Console]::Out.Write((ConvertTo-Json -InputObject $saida -Compress))
`

/** Lê a saída do script (um objeto sozinho ou uma lista). */
export function lerProcessosPartida(texto: string): ProcessoPartida[] {
  const t = texto.trim()
  if (!t) return []
  const bruto: unknown = JSON.parse(t)
  const lista = Array.isArray(bruto) ? bruto : [bruto]
  return lista.flatMap((x) => {
    const o = x as { pid?: unknown; nome?: unknown; janela?: unknown }
    return typeof o.pid === 'number' && typeof o.nome === 'string'
      ? [{ pid: o.pid, nome: o.nome, janela: o.janela === true }]
      : []
  })
}

/** Processos da partida no Windows (PowerShell); fora do Windows, nenhum. */
export const processosPartida: ProcessosPartida = (acao, alvo) => {
  if (process.platform !== 'win32') return Promise.resolve([])
  const codificado = Buffer.from(SCRIPT, 'utf16le').toString('base64')
  return new Promise((resolve, reject) => {
    let texto = ''
    let erro = ''
    const filho = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', codificado],
      {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: ambienteFilho({
          LVI_ACAO: acao,
          LVI_RAIZ: String(alvo.raiz ?? 0),
          LVI_DESDE: alvo.desde.toISOString(),
          LVI_PASTA: alvo.pasta
        })
      }
    )
    filho.stdout.on('data', (b: Buffer) => (texto += b.toString('utf8')))
    filho.stderr.on('data', (b: Buffer) => (erro += b.toString('utf8')))
    filho.once('error', reject)
    filho.once('close', () => {
      try {
        resolve(lerProcessosPartida(texto))
      } catch {
        reject(new Error(`Não deu para listar os processos do jogo. ${erro.trim()}`.trim()))
      }
    })
  })
}
