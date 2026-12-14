import { execFile } from 'node:child_process'
import { readdir, statfs } from 'node:fs/promises'
import { homedir } from 'node:os'
import { extname, join } from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import {
  CORRECAO_ADMIN,
  CORRECAO_REINICIO,
  comGpuAlta,
  lerPagingFiles,
  lerPlanoEnergia,
  overlaysAbertos,
  temGpuAlta,
  unidadesPaginacao,
  type DiscoLido,
  type IdCorrecao,
  type LeituraPc,
  type ResultadoCorrecao,
  type UsoDisco
} from '@shared/checagem'
import type { InfoHardware } from '@shared/hardware'
import { executarElevado, type ResultadoElevado } from '../jogo/processo'
import script from './checar.ps1?raw'

const GIB = 1024 ** 3
const CHAVE_GPU = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences'

const numero = z.number().nullish()

export const coletaPcSchema = z.object({
  pagingFiles: z.array(z.string().nullable()).nullish(),
  commitKb: numero,
  hwSchMode: numero,
  appCapture: numero,
  historico: numero,
  gameDvr: numero,
  gpuPreferencias: z.record(z.string(), z.unknown()).nullish(),
  energia: z.string().nullish(),
  nucleos: numero,
  threads: numero,
  processos: z.array(z.string().nullable()).nullish(),
  videos: z
    .array(
      z.object({
        nome: z.string().nullish(),
        versao: z.string().nullish(),
        data: z.string().nullish()
      })
    )
    .nullish(),
  ramMts: numero,
  ramConfiguradaMts: numero,
  discos: z.array(z.object({ pasta: z.string(), tipo: z.string().nullish() })).nullish()
})
export type ColetaPc = z.infer<typeof coletaPcSchema>

/** Pasta a conferir (disco e espaço livre) e para que ela serve. */
export interface PastaUsada {
  caminho: string
  uso: UsoDisco
}

export interface ContextoLeitura {
  hw: InfoHardware
  pastas: PastaUsada[]
  /** Exes dos projetos instalados e do jogo (absolutos). */
  exes: string[]
  /** Espaço livre (GB) por unidade ("C:"). */
  livre: Record<string, number | null>
  unidadeSistema: string
  reiniciar: IdCorrecao[]
  agora: Date
}

const unidadeDe = (caminho: string): string | null =>
  /^[a-z]:/i.test(caminho) ? caminho.slice(0, 2).toUpperCase() : null

/** Valores de `UserGpuPreferences` por exe, com o caminho em minúsculas. */
export function preferenciasGpu(coleta: ColetaPc): Map<string, string> {
  const mapa = new Map<string, string>()
  for (const [exe, valor] of Object.entries(coleta.gpuPreferencias ?? {}))
    if (typeof valor === 'string') mapa.set(exe.toLowerCase(), valor)
  return mapa
}

/** Junta a coleta do PowerShell com o resto (hardware, pastas, espaço livre) numa leitura. */
export function interpretarColetaPc(coleta: ColetaPc, ctx: ContextoLeitura): LeituraPc {
  const arquivos = lerPagingFiles((coleta.pagingFiles ?? []).filter((l): l is string => !!l))
  const livresPaginacao = unidadesPaginacao(arquivos, ctx.unidadeSistema)
    .map((u) => ctx.livre[u])
    .filter((n): n is number => typeof n === 'number')

  const prefs = preferenciasGpu(coleta)
  const semPreferencia = ctx.exes.filter((e) => !temGpuAlta(prefs.get(e.toLowerCase())))

  const principal = ctx.hw.gpuPrincipal?.nome.trim().toLowerCase()
  const videos = coleta.videos ?? []
  const video = videos.find((v) => v.nome?.trim().toLowerCase() === principal) ?? videos[0]

  const discos = new Map<string, DiscoLido>()
  for (const p of ctx.pastas) {
    const unidade = unidadeDe(p.caminho)
    if (!unidade) continue
    const tipoLido = coleta.discos?.find((d) => unidadeDe(d.pasta) === unidade)?.tipo
    const disco = discos.get(unidade) ?? {
      unidade,
      usos: [],
      tipo: tipoLido === 'SSD' ? 'ssd' : tipoLido === 'HDD' ? 'hd' : null,
      livreGb: ctx.livre[unidade] ?? null
    }
    if (!disco.usos.includes(p.uso)) disco.usos.push(p.uso)
    discos.set(unidade, disco)
  }

  return {
    feitaEm: ctx.agora.toISOString(),
    ramGb: ctx.hw.ramGb,
    paginacao: {
      arquivos,
      limiteGb: coleta.commitKb ? Math.round((coleta.commitKb / 1024 ** 2) * 10) / 10 : null,
      livreGb: livresPaginacao.length ? Math.max(...livresPaginacao) : null
    },
    hags: coleta.hwSchMode ?? null,
    placas: ctx.hw.gpus.length,
    exes: { total: ctx.exes.length, semPreferencia },
    gameBarGravando: coleta.gameDvr !== 0 && (coleta.appCapture === 1 || coleta.historico === 1),
    energia: lerPlanoEnergia(coleta.energia ?? ''),
    nucleos: coleta.nucleos ?? null,
    threads: coleta.threads ?? null,
    overlays: overlaysAbertos((coleta.processos ?? []).filter((p): p is string => !!p)),
    driver: video?.nome
      ? { nome: video.nome.trim(), versao: video.versao ?? null, data: video.data ?? null }
      : null,
    discos: [...discos.values()].sort((a, b) => a.unidade.localeCompare(b.unidade)),
    ram: { mts: coleta.ramMts ?? null, configuradaMts: coleta.ramConfiguradaMts ?? null },
    reiniciar: [...ctx.reiniciar]
  }
}

/** Exes de uma instalação, até 3 níveis de pasta (núcleos como bin\larp.exe e engine\aura.exe). */
export async function exesDaPasta(pasta: string, niveis = 3): Promise<string[]> {
  const achados: string[] = []
  const visitar = async (dir: string, nivel: number): Promise<void> => {
    const itens = await readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const it of itens) {
      const caminho = join(dir, it.name)
      if (it.isFile() && extname(it.name).toLowerCase() === '.exe') achados.push(caminho)
      else if (it.isDirectory() && nivel < niveis) await visitar(caminho, nivel + 1)
    }
  }
  await visitar(pasta, 1)
  return achados
}

async function livreGb(unidade: string): Promise<number | null> {
  try {
    const s = await statfs(`${unidade}\\`)
    return Math.round(((s.bavail * s.bsize) / GIB) * 10) / 10
  } catch {
    return null
  }
}

const execFileP = promisify(execFile)

/** Roda um programa sem janela; rejeita com a saída quando ele falha. */
export type Rodar = (arquivo: string, args: string[]) => Promise<string>

const rodarPadrao: Rodar = async (arquivo, args) =>
  (await execFileP(arquivo, args, { timeout: 30_000, windowsHide: true })).stdout

/** Comando `reg add` que grava um valor (o caminho do exe pode ter espaços e acentos: vai em argv). */
export function regAdd(chave: string, nome: string, tipo: 'REG_SZ' | 'REG_DWORD', valor: string) {
  return ['add', chave, '/v', nome, '/t', tipo, '/d', valor, '/f']
}

/** Script (PowerShell, como administrador) das correções que pedem administrador. */
export function scriptAdmin(ids: IdCorrecao[]): string {
  const linhas = ['$ErrorActionPreference = "Stop"', 'try {']
  if (ids.includes('paginacao'))
    linhas.push(
      // "?:\pagefile.sys" = "Gerenciar automaticamente o tamanho do arquivo de paginação de todas as unidades".
      '  New-ItemProperty -Force -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management" -Name PagingFiles -PropertyType MultiString -Value @("?:\\pagefile.sys") | Out-Null'
    )
  if (ids.includes('hags'))
    linhas.push(
      '  New-ItemProperty -Force -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name HwSchMode -PropertyType DWord -Value 2 | Out-Null'
    )
  linhas.push('  exit 0', '} catch { exit 2 }')
  return linhas.join('\n')
}

export interface OpcoesChecagem {
  hardware(): Promise<InfoHardware>
  pastas(): Promise<PastaUsada[]>
  exes(): Promise<string[]>
  /** Roda o checar.ps1 (com as pastas em LVI_PASTAS) e devolve o JSON. */
  coletar?(pastas: string[]): Promise<unknown>
  livre?(unidade: string): Promise<number | null>
  rodar?: Rodar
  elevado?: (exe: string, args: string[], cwd: string) => Promise<ResultadoElevado>
  registrar?(linha: string): void
  agora?(): Date
}

async function coletarPadrao(pastas: string[]): Promise<unknown> {
  const codificado = Buffer.from(script, 'utf16le').toString('base64')
  const { stdout } = await execFileP(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', codificado],
    {
      timeout: 60_000,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
      encoding: 'utf8',
      env: { ...process.env, LVI_PASTAS: pastas.join('\n') }
    }
  )
  return JSON.parse(stdout)
}

/** Lê o estado do PC e aplica as correções seguras. Uma leitura por vez; a última fica guardada. */
export class ChecagemPc {
  private leitura: Promise<LeituraPc> | null = null
  /** Valores de UserGpuPreferences da última coleta (para não apagar outras opções). */
  private prefs = new Map<string, string>()
  private readonly reiniciar = new Set<IdCorrecao>()

  constructor(private readonly op: OpcoesChecagem) {}

  /** Última leitura (ou a que está em andamento); `forcar` lê de novo. */
  ler(forcar = false): Promise<LeituraPc> {
    if (!this.leitura || forcar) {
      const nova = this.lerAgora()
      this.leitura = nova
      // Se falhar, a próxima chamada tenta de novo.
      nova.catch(() => {
        if (this.leitura === nova) this.leitura = null
      })
    }
    return this.leitura
  }

  private async lerAgora(): Promise<LeituraPc> {
    const [hw, pastas, exes] = await Promise.all([
      this.op.hardware(),
      this.op.pastas(),
      this.op.exes()
    ])
    const unidadeSistema = (process.env['SystemDrive'] ?? 'C:').toUpperCase()
    const unidades = [
      ...new Set([unidadeSistema, ...pastas.map((p) => unidadeDe(p.caminho)).filter(Boolean)])
    ] as string[]
    // O PowerShell ainda não sabe em que disco cada unidade está: uma pasta por unidade basta.
    const porUnidade = unidades.map(
      (u) => pastas.find((p) => unidadeDe(p.caminho) === u)?.caminho ?? `${u}\\`
    )
    const [bruto, livres] = await Promise.all([
      (this.op.coletar ?? coletarPadrao)(porUnidade),
      Promise.all(unidades.map(async (u) => [u, await (this.op.livre ?? livreGb)(u)] as const))
    ])
    const coleta = coletaPcSchema.parse(bruto)
    this.prefs = preferenciasGpu(coleta)
    return interpretarColetaPc(coleta, {
      hw,
      pastas,
      exes,
      livre: Object.fromEntries(livres),
      unidadeSistema,
      reiniciar: [...this.reiniciar],
      agora: this.op.agora?.() ?? new Date()
    })
  }

  /** Aplica as correções pedidas (as de administrador num só pedido do UAC) e lê de novo. */
  async corrigir(ids: IdCorrecao[]): Promise<ResultadoCorrecao> {
    const rodar = this.op.rodar ?? rodarPadrao
    const falhas: string[] = []
    const feitas: string[] = []
    const registrar = (l: string): void => this.op.registrar?.(`[checagem] ${l}`)

    for (const id of ids.filter((i) => !CORRECAO_ADMIN[i])) {
      try {
        if (id === 'energia') {
          await rodar('powercfg.exe', ['/setactive', 'SCHEME_MIN']).catch(() => {
            throw new Error(
              'este PC não tem o plano Alto desempenho (notebooks com Modern Standby só têm o Equilibrado). Use o modo de energia "Melhor desempenho" em Configurações > Sistema > Energia.'
            )
          })
          feitas.push('plano Alto desempenho ativado')
        } else if (id === 'gameBar') {
          const dvr = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR'
          await rodar('reg.exe', regAdd(dvr, 'AppCaptureEnabled', 'REG_DWORD', '0'))
          await rodar('reg.exe', regAdd(dvr, 'HistoricalCaptureEnabled', 'REG_DWORD', '0'))
          await rodar(
            'reg.exe',
            regAdd('HKCU\\System\\GameConfigStore', 'GameDVR_Enabled', 'REG_DWORD', '0')
          )
          feitas.push('gravação da Game Bar desligada')
        } else if (id === 'gpuExe') {
          const exes = (await this.ler()).exes.semPreferencia
          for (const exe of exes) {
            const valor = comGpuAlta(this.prefs.get(exe.toLowerCase()))
            await rodar('reg.exe', regAdd(CHAVE_GPU, exe, 'REG_SZ', valor))
            registrar(`GpuPreference: ${exe} = ${valor}`)
          }
          feitas.push(`${exes.length} programas marcados para a placa de alto desempenho`)
        }
        registrar(`corrigido: ${id}`)
      } catch (e) {
        const motivo = e instanceof Error ? e.message : String(e)
        registrar(`falhou ${id}: ${motivo}`)
        falhas.push(motivo)
      }
    }

    const admin = ids.filter((i) => CORRECAO_ADMIN[i])
    if (admin.length) {
      const codificado = Buffer.from(scriptAdmin(admin), 'utf16le').toString('base64')
      const r = await (this.op.elevado ?? executarElevado)(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-EncodedCommand',
          codificado
        ],
        homedir()
      )
      registrar(
        `admin ${admin.join(', ')}: saída ${r.codigo ?? '?'}${r.recusado ? ' (recusado)' : ''}`
      )
      if (r.recusado) falhas.push('o pedido de administrador foi recusado; nada foi alterado')
      else if (r.codigo !== 0)
        falhas.push(`a correção como administrador terminou com a saída ${r.codigo ?? '?'}`)
      else {
        for (const id of admin) if (CORRECAO_REINICIO[id]) this.reiniciar.add(id)
        feitas.push(
          `${admin.map((i) => (i === 'hags' ? 'HAGS ligado' : 'paginação gerenciada pelo Windows')).join(' e ')}; reinicie o Windows para valer`
        )
      }
    }

    const leitura = await this.ler(true)
    const frase = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1)
    const mensagem = [
      ...(feitas.length ? [`${frase(feitas.join('; '))}.`] : []),
      ...(falhas.length ? [`Não deu certo: ${falhas.join('; ')}.`] : [])
    ].join(' ')
    return { ok: falhas.length === 0, mensagem, leitura }
  }
}
