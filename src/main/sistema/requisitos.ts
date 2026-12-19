import { execFile } from 'node:child_process'
import { access } from 'node:fs/promises'
import { delimiter, join } from 'node:path'

/** O que o projeto precisa ter no Windows além do pacote dele. */
export type RequisitoSistema = 'pwsh' | 'vcredist'

export interface ProblemaSistema {
  requisito: RequisitoSistema
  /** O que falta e como resolver, em uma frase (já com o link). */
  mensagem: string
}

export interface ResultadoSistema {
  /** Caminho do `pwsh.exe` (PowerShell 7) quando pedido e encontrado. */
  pwsh: string | null
  problemas: ProblemaSistema[]
}

export const LINK_POWERSHELL = 'https://aka.ms/powershell-release?tag=stable'
export const LINK_VCREDIST = 'https://aka.ms/vs/17/release/vc_redist.x64.exe'

/** Pontos de troca para os testes. */
export interface OpcoesSistema {
  ambiente?: NodeJS.ProcessEnv
  existe?: (caminho: string) => Promise<boolean>
  /** Roda um programa e devolve a saída (rejeita se falhar ou passar de `tempoMs`). */
  rodar?: (arquivo: string, args: string[]) => Promise<string>
}

const existePadrao = (caminho: string): Promise<boolean> =>
  access(caminho).then(
    () => true,
    () => false
  )

const rodarPadrao = (arquivo: string, args: string[]): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile(arquivo, args, { timeout: 15_000, windowsHide: true }, (erro, saida) =>
      erro ? reject(erro) : resolve(saida)
    )
  })

/** Onde o `pwsh.exe` costuma estar: instalador, winget/Store (alias) e a pasta PATH. */
function candidatosPwsh(env: NodeJS.ProcessEnv): string[] {
  const programas = [env['ProgramW6432'], env['ProgramFiles']].filter((p): p is string => !!p)
  const lista = [
    ...programas.map((p) => join(p, 'PowerShell', '7', 'pwsh.exe')),
    ...(env['LOCALAPPDATA']
      ? [join(env['LOCALAPPDATA'], 'Microsoft', 'WindowsApps', 'pwsh.exe')]
      : []),
    ...(env['PATH'] ?? env['Path'] ?? '')
      .split(delimiter)
      .filter(Boolean)
      .map((pasta) => join(pasta, 'pwsh.exe'))
  ]
  return [...new Set(lista.map((c) => c.toLowerCase()))].map((min) =>
    lista.find((c) => c.toLowerCase() === min)!
  )
}

/** Caminho do PowerShell 7 ou superior (`pwsh.exe`); null se não houver. */
export async function localizarPwsh(op: OpcoesSistema = {}): Promise<string | null> {
  const existe = op.existe ?? existePadrao
  const rodar = op.rodar ?? rodarPadrao
  for (const candidato of candidatosPwsh(op.ambiente ?? process.env)) {
    if (!(await existe(candidato))) continue
    try {
      const saida = await rodar(candidato, [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '$PSVersionTable.PSVersion.Major'
      ])
      if (Number(saida.trim()) >= 7) return candidato
    } catch {
      // alias quebrado da Store ou versão que não responde: tenta o próximo
    }
  }
  return null
}

/**
 * Visual C++ 2015-2022 (x64): a chave de registro do instalador e, sem ela, as DLLs do runtime
 * em System32 (o redistribuível costuma deixar as duas).
 */
export async function temVcRedistX64(op: OpcoesSistema = {}): Promise<boolean> {
  const rodar = op.rodar ?? rodarPadrao
  try {
    const saida = await rodar('reg.exe', [
      'query',
      'HKLM\\SOFTWARE\\Microsoft\\VisualStudio\\14.0\\VC\\Runtimes\\x64',
      '/v',
      'Installed',
      '/reg:64'
    ])
    if (/Installed\s+REG_DWORD\s+0x1\b/i.test(saida)) return true
  } catch {
    // sem a chave: confere as DLLs
  }
  const existe = op.existe ?? existePadrao
  const raiz = (op.ambiente ?? process.env)['SystemRoot'] ?? 'C:\\Windows'
  const dlls = ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll']
  const achadas = await Promise.all(dlls.map((d) => existe(join(raiz, 'System32', d))))
  return achadas.every(Boolean)
}

/** Confere o que o projeto pede (`requisitosSistema` do adaptador). */
export async function verificarSistema(
  requisitos: readonly RequisitoSistema[] = [],
  op: OpcoesSistema = {}
): Promise<ResultadoSistema> {
  const problemas: ProblemaSistema[] = []
  let pwsh: string | null = null
  if (requisitos.includes('pwsh')) {
    pwsh = await localizarPwsh(op)
    if (!pwsh) {
      problemas.push({
        requisito: 'pwsh',
        mensagem: `Falta o PowerShell 7 (pwsh). Instale pelo link ${LINK_POWERSHELL} ou com "winget install Microsoft.PowerShell" e tente de novo. O "Windows PowerShell" que vem no Windows não serve.`
      })
    }
  }
  if (requisitos.includes('vcredist') && !(await temVcRedistX64(op))) {
    problemas.push({
      requisito: 'vcredist',
      mensagem: `Falta o Visual C++ 2015-2022 (x64). Instale o redistribuível pelo link ${LINK_VCREDIST} e tente de novo.`
    })
  }
  return { pwsh, problemas }
}

/** Texto do erro mostrado ao usuário quando falta algo. */
export function textoProblemas(projeto: string, problemas: ProblemaSistema[]): string {
  return `${projeto} não pode ser aberto ainda. ${problemas.map((p) => p.mensagem).join(' ')}`
}
