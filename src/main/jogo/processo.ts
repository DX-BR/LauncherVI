import { spawn } from 'node:child_process'
import { closeSync, createWriteStream, openSync } from 'node:fs'
import { mkdir, open, readdir, rm, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { ambienteFilho } from '../instalacao/processos'

export interface ComandoProcesso {
  arquivo: string
  args: string[]
  cwd: string
  env?: Record<string, string>
}

/** Programa e argumentos reais: `.ps1` vai pelo Windows PowerShell com `-File`. */
export function linhaDeComando(c: ComandoProcesso): [string, string[]] {
  if (extname(c.arquivo).toLowerCase() === '.ps1') {
    return [
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', c.arquivo, ...c.args]
    ]
  }
  return [c.arquivo, c.args]
}

/** O PowerShell (o do Windows ou o `pwsh` 7): console, então roda escondido e no job do app. */
function ehPowerShell(cmd: string): boolean {
  return /(^|[\\/])(powershell|pwsh)\.exe$/i.test(cmd)
}

export interface ProcessoIniciado {
  pid: number | undefined
  /** Resolve com o código de saída (null se encerrado por sinal). */
  fim: Promise<number | null>
}

/**
 * Inicia o jogo (ou o launcher do projeto) sem janela de terminal, com a saída direto no arquivo
 * de log (sem pipes). Rejeita se o processo nem iniciar.
 *
 * Fechar o LauncherVI não fecha o jogo: os `.exe` vão soltos (`detached`, fora do job do Node, que
 * mata os filhos quando o app fecha). O Windows PowerShell não roda solto (sem console ele sai na
 * hora com 0), então o `.ps1` fica no job; o larp.exe que ele abre com Start-Process sai do job
 * (o libuv cria o job com SILENT_BREAKAWAY_OK) e continua rodando. Só o código de saída se perde.
 */
export async function iniciarSolto(c: ComandoProcesso, log: string): Promise<ProcessoIniciado> {
  const [cmd, argv] = linhaDeComando(c)
  const solto = !ehPowerShell(cmd)
  await writeFile(log, `> ${cmd} ${argv.join(' ')}\n  (em ${c.cwd})\n\n`)
  const fd = openSync(log, 'a')
  return new Promise((resolve, reject) => {
    let fechado = false
    const fechar = (): void => {
      if (fechado) return
      fechado = true
      closeSync(fd)
    }
    const filho = spawn(cmd, argv, {
      cwd: c.cwd,
      detached: solto,
      // Só no PowerShell: num programa com janela o SW_HIDE esconde a janela principal dele.
      windowsHide: !solto,
      stdio: ['ignore', fd, fd],
      // Sem cores na saída (vai para um arquivo, não para um terminal).
      env: ambienteFilho({ NO_COLOR: '1', ...c.env })
    })
    filho.once('error', (e) => {
      fechar()
      reject(e)
    })
    filho.once('spawn', () => {
      fechar() // o filho já tem a própria cópia
      resolve({
        pid: filho.pid,
        fim: new Promise((fim) => filho.once('exit', (codigo) => fim(codigo)))
      })
    })
  })
}

/**
 * Inicia um processo sem terminal, com a saída (stdout e stderr) no arquivo `log` e cada linha, sem
 * as cores ANSI, entregue a `aoLer` (o `\r` de quem reescreve a linha também separa). `.ps1` vai
 * pelo PowerShell escondido; um `.exe` com janela própria (o jogo) vai solto, sem console.
 */
export async function iniciarComSaida(
  c: ComandoProcesso,
  log: string,
  comJanela: boolean,
  aoLer: (linha: string) => void
): Promise<ProcessoIniciado> {
  const [cmd, argv] = linhaDeComando(c)
  const ps = ehPowerShell(cmd)
  await writeFile(log, `> ${cmd} ${argv.join(' ')}\n  (em ${c.cwd})\n\n`)
  const saida = createWriteStream(log, { flags: 'a' })
  return new Promise((resolve, reject) => {
    const filho = spawn(cmd, argv, {
      cwd: c.cwd,
      detached: !ps && comJanela,
      windowsHide: ps || !comJanela,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: ambienteFilho({ NO_COLOR: '1', ...c.env })
    })
    const leitor = (): ((b: Buffer) => void) => {
      let resto = ''
      return (b) => {
        saida.write(b)
        const partes = (resto + b.toString('utf8')).split(/\r\n|\r|\n/)
        resto = partes.pop() ?? ''
        for (const p of partes) {
          const l = semCores(p).trim()
          if (l) aoLer(l)
        }
      }
    }
    filho.stdout.on('data', leitor())
    filho.stderr.on('data', leitor())
    filho.once('error', (e) => {
      saida.end()
      reject(e)
    })
    filho.once('spawn', () =>
      resolve({
        pid: filho.pid,
        fim: new Promise((fim) =>
          // `close`: a saída já foi lida até o fim.
          filho.once('close', (codigo) => saida.end(() => fim(codigo)))
        )
      })
    )
  })
}

/**
 * Arquivo de log novo em `<pastaLocal>\logs\<rotulo>-<carimbo>.log`; dos anteriores com o mesmo
 * rótulo ficam só os `manter - 1` mais novos.
 */
export async function novoArquivoLog(
  pastaLocal: string,
  rotulo: string,
  agora: Date,
  manter: number
): Promise<string> {
  const pasta = join(pastaLocal, 'logs')
  await mkdir(pasta, { recursive: true })
  const antigos = (await readdir(pasta))
    .filter((n) => n.startsWith(`${rotulo}-`) && n.endsWith('.log'))
    .sort() // o carimbo ISO ordena por data
  for (const n of antigos.slice(0, Math.max(0, antigos.length - (manter - 1)))) {
    await rm(join(pasta, n), { force: true }).catch(() => undefined)
  }
  return join(pasta, `${rotulo}-${agora.toISOString().replace(/[:.]/g, '-')}.log`)
}

/** Últimos `bytes` de um arquivo como texto (vazio se não existir). */
export async function lerFim(arquivo: string, bytes = 6000): Promise<string> {
  try {
    const f = await open(arquivo, 'r')
    try {
      const { size } = await f.stat()
      const inicio = Math.max(0, size - bytes)
      const buf = Buffer.alloc(size - inicio)
      await f.read(buf, 0, buf.length, inicio)
      return buf.toString('utf8')
    } finally {
      await f.close()
    }
  } catch {
    return ''
  }
}

/** Tira os códigos de cor ANSI (ESC[...m) que alguns programas escrevem mesmo sem terminal. */
export function semCores(texto: string): string {
  // eslint-disable-next-line no-control-regex
  return texto.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
}

/** Últimas `n` linhas não vazias, sem cores e com cada linha cortada em 300 caracteres. */
export function ultimasLinhas(texto: string, n = 8): string {
  return texto
    .split(/\r?\n/)
    .map((l) => semCores(l).trimEnd())
    .map((l) => (l.length > 300 ? `${l.slice(0, 300)}…` : l))
    .filter(Boolean)
    .slice(-n)
    .join('\n')
}

/** Tira as linhas de log dos núcleos (`2026-12-26T13:48:33.758Z  INFO módulo: ...`) e deixa a resposta. */
export function semLinhasDeLog(texto: string): string {
  return texto
    .split(/\r?\n/)
    .filter(
      (l) => !/^\d{4}-\d\d-\d\dT[\d:.]+Z\s+(?:TRACE|DEBUG|INFO|WARN|ERROR)\s/.test(semCores(l))
    )
    .join('\n')
}

/**
 * Troca o nome do usuário do Windows por `<user>` nos caminhos, em qualquer forma de barra: o log dos
 * núcleos também traz `C:\\Users\\nome`, que a limpeza do `zip-logs` deles não pega.
 */
export function semUsuario(texto: string, usuario: string): string {
  if (!usuario) return texto
  const nome = usuario.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return texto.replace(
    new RegExp(`([\\\\/]Users[\\\\/]+)${nome}(?![^\\\\/"'\\s:;,)\\]])`, 'gi'),
    '$1<user>'
  )
}

/** Escapa um texto para dentro de aspas num .cmd (o `%` vira `%%`). */
function paraCmd(t: string): string {
  return t.replace(/%/g, '%%').replace(/"/g, '')
}

/** Conteúdo do .cmd que abre a configuração do projeto num terminal visível. */
export function scriptTerminal(
  titulo: string,
  pasta: string,
  arquivo: string,
  args: string[]
): string {
  const partes = args.map((a) => (/^-?[A-Za-z0-9_]+$/.test(a) ? a : `"${paraCmd(a)}"`))
  return [
    '@echo off',
    'chcp 65001 >nul',
    `title ${titulo.replace(/[&|<>^%"]/g, '')}`,
    `cd /d "${paraCmd(pasta)}"`,
    `call "${paraCmd(join(pasta, arquivo))}" ${partes.join(' ')}`.trimEnd(),
    ''
  ].join('\r\n')
}

/**
 * Abre um terminal visível rodando `script` (um .cmd) e resolve quando a janela fecha. O
 * `start /wait` garante uma janela nova mesmo com o LauncherVI sem console.
 */
export async function abrirTerminal(script: string, conteudo: string): Promise<void> {
  await mkdir(join(script, '..'), { recursive: true })
  await writeFile(script, conteudo)
  await new Promise<void>((resolve, reject) => {
    const filho = spawn(
      process.env['ComSpec'] ?? 'cmd.exe',
      ['/d', '/c', `start "LauncherVI" /wait cmd.exe /d /c "${script}"`],
      { windowsHide: true, windowsVerbatimArguments: true, stdio: 'ignore' }
    )
    filho.once('error', reject)
    filho.once('exit', () => resolve())
  })
}

export interface ResultadoElevado {
  codigo: number | null
  /** O usuário recusou o pedido de administrador (UAC). */
  recusado: boolean
  mensagem?: string
}

/**
 * Roda um programa como administrador (o Windows mostra o pedido do UAC), sem janela, e espera.
 * Os argumentos vão por variável de ambiente, sem montar texto de comando.
 */
export function executarElevado(
  exe: string,
  args: string[],
  cwd: string
): Promise<ResultadoElevado> {
  const script = [
    '$ErrorActionPreference = "Stop"',
    'try {',
    '  $a = $env:LVI_ARGS -split "`n"',
    '  $p = Start-Process -FilePath $env:LVI_EXE -ArgumentList $a -WorkingDirectory $env:LVI_CWD -Verb RunAs -Wait -PassThru -WindowStyle Hidden',
    '  exit $p.ExitCode',
    '} catch {',
    '  [Console]::Out.Write($_.Exception.Message)',
    // ERROR_CANCELLED (1223) vem num Win32Exception, às vezes dentro de outra exceção.
    '  $e = $_.Exception',
    '  while ($e) { if ($e.NativeErrorCode -eq 1223) { exit 1223 }; $e = $e.InnerException }',
    '  exit 1',
    '}'
  ].join('\n')
  const codificado = Buffer.from(script, 'utf16le').toString('base64')
  return new Promise((resolve, reject) => {
    let texto = ''
    const filho = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', codificado],
      {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: ambienteFilho({ LVI_EXE: exe, LVI_ARGS: args.join('\n'), LVI_CWD: cwd })
      }
    )
    filho.stdout.on('data', (b: Buffer) => (texto += b.toString('utf8')))
    filho.stderr.on('data', (b: Buffer) => (texto += b.toString('utf8')))
    filho.once('error', reject)
    filho.once('exit', (codigo) =>
      resolve({
        codigo,
        recusado: codigo === 1223,
        ...(texto.trim() && { mensagem: texto.trim() })
      })
    )
  })
}
