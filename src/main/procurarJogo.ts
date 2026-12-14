// Primeira execução guiada (PLANO_RECURSOS etapa 11): procura o executável do jogo nos discos.
// Busca em largura (as pastas rasas primeiro), com limite de profundidade, de tempo e de achados.
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { EXE_JOGO } from './pastaJogo'

export interface OpcoesBusca {
  /** Pastas onde começar; padrão: a raiz de cada disco de C: a Z:. */
  raizes?: string[]
  /** Níveis abaixo da raiz (C:\ = 0; C:\XboxGames\GTA VI\Content = 3). */
  profundidadeMax?: number
  tempoMaxMs?: number
  maxAchados?: number
  /** Pastas lidas ao mesmo tempo. */
  paralelo?: number
  agora?: () => number
}

export interface ResultadoBusca {
  /** Pastas com o executável, na ordem em que foram achadas (as mais rasas primeiro). */
  achadas: string[]
  pastasLidas: number
  /** O tempo acabou antes de ler tudo até a profundidade máxima. */
  tempoEsgotado: boolean
}

export const PROFUNDIDADE_BUSCA = 5
export const TEMPO_BUSCA_MS = 25_000
const MAX_ACHADOS = 10

/** Pastas do sistema e de ferramentas onde o jogo nunca está (o nome é comparado sem maiúsculas). */
const IGNORAR = new Set([
  'windows',
  'windows.old',
  '$recycle.bin',
  '$windows.~bt',
  '$windows.~ws',
  '$winreagent',
  'system volume information',
  'recovery',
  'perflogs',
  'programdata',
  'msocache',
  'config.msi',
  'intel',
  'amd',
  'nvidia',
  'drivers',
  'node_modules',
  '.git',
  'appdata',
  'windowsapps',
  'microsoft',
  'common files',
  'windows defender',
  'windows nt',
  'windowspowershell',
  'reference assemblies',
  'dotnet',
  'microsoft visual studio',
  'microsoft sdks',
  'windows kits',
  'python',
  'cache',
  'shadercache',
  'logs',
  'temp'
])

/** Raízes dos discos que existem (C: a Z:); um disco de rede parado não segura a busca. */
export async function discos(): Promise<string[]> {
  const letras = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
  const achados = await Promise.all(
    letras.map(async (l) => {
      const raiz = `${l}:\\`
      const ok = await Promise.race([
        stat(raiz).then(
          (s) => s.isDirectory(),
          () => false
        ),
        new Promise<boolean>((r) => setTimeout(() => r(false), 2000))
      ])
      return ok ? raiz : null
    })
  )
  return achados.filter((r): r is string => r !== null)
}

export async function procurarJogo(opcoes: OpcoesBusca = {}): Promise<ResultadoBusca> {
  const agora = opcoes.agora ?? Date.now
  const limite = agora() + (opcoes.tempoMaxMs ?? TEMPO_BUSCA_MS)
  const profundidadeMax = opcoes.profundidadeMax ?? PROFUNDIDADE_BUSCA
  const maxAchados = opcoes.maxAchados ?? MAX_ACHADOS
  const paralelo = opcoes.paralelo ?? 16
  const raizes = opcoes.raizes ?? (await discos())

  const achadas: string[] = []
  let pastasLidas = 0
  let tempoEsgotado = false
  let nivel = raizes.map((pasta) => ({ pasta, profundidade: 0 }))

  // Lê uma pasta; demorando mais que o tempo que sobra (disco de rede), desiste dela.
  const ler = async (pasta: string) => {
    const resta = limite - agora()
    if (resta <= 0) return null
    let timer: NodeJS.Timeout | undefined
    try {
      return await Promise.race([
        readdir(pasta, { withFileTypes: true }),
        new Promise<null>((r) => (timer = setTimeout(() => r(null), resta)))
      ])
    } catch {
      return null // sem permissão, pasta sumiu...
    } finally {
      clearTimeout(timer)
    }
  }

  while (nivel.length && achadas.length < maxAchados) {
    const proximo: typeof nivel = []
    const achadasNivel: string[] = []
    let i = 0
    const trabalhador = async (): Promise<void> => {
      while (i < nivel.length) {
        if (agora() >= limite) {
          tempoEsgotado = true
          return
        }
        const { pasta, profundidade } = nivel[i++]!
        const itens = await ler(pasta)
        if (!itens) continue
        pastasLidas++
        for (const item of itens) {
          if (item.isFile() && item.name.toLowerCase() === EXE_JOGO) achadasNivel.push(pasta)
          else if (
            item.isDirectory() &&
            profundidade < profundidadeMax &&
            !IGNORAR.has(item.name.toLowerCase()) &&
            !item.name.startsWith('.')
          )
            proximo.push({ pasta: join(pasta, item.name), profundidade: profundidade + 1 })
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(paralelo, nivel.length) }, trabalhador))
    achadas.push(...achadasNivel.sort((a, b) => a.localeCompare(b)))
    if (tempoEsgotado) break
    nivel = proximo
  }
  return { achadas: achadas.slice(0, maxAchados), pastasLidas, tempoEsgotado }
}
