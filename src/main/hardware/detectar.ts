import { execFile } from 'node:child_process'
import { totalmem } from 'node:os'
import { promisify } from 'node:util'
import { z } from 'zod'
import { FABRICANTES_GPU, type FabricanteGpu } from '@shared/catalog'
import type { Gpu, InfoHardware } from '@shared/hardware'
import script from './detectar.ps1?raw'

const GIB = 1024 ** 3

// REG_QWORD vem como número; alguns drivers gravam REG_BINARY, que vira lista de bytes.
const numeroOuBytes = z
  .union([z.number(), z.array(z.number())])
  .nullish()
  .transform((v) => {
    if (v == null) return null
    if (typeof v === 'number') return v
    return v.reduce((total, byte, i) => total + byte * 2 ** (8 * i), 0)
  })

export const coletaSchema = z.object({
  registro: z.array(
    z.object({
      descricao: z.string().nullish(),
      dispositivo: z.string().nullish(),
      qwMemoria: numeroOuBytes,
      memoria: numeroOuBytes
    })
  ),
  presentes: z.array(
    z.object({
      nome: z.string().nullish(),
      pnp: z.string().nullish(),
      adapterRam: z.number().nullish(),
      driver: z.string().nullish()
    })
  ),
  avx2: z.boolean().nullish(),
  cpu: z.string().nullish()
})
export type Coleta = z.infer<typeof coletaSchema>

const FABRICANTE_POR_VEN: Record<string, FabricanteGpu> = {
  '10de': 'nvidia',
  '1002': 'amd',
  '1022': 'amd',
  '8086': 'intel'
}

/** "PCI\VEN_10DE&DEV_2504&SUBSYS_..." → "10de:2504". */
function idPci(texto: string | null | undefined): string | null {
  const m = /ven_([0-9a-f]{4}).*?dev_([0-9a-f]{4})/i.exec(texto ?? '')
  return m ? `${m[1]!.toLowerCase()}:${m[2]!.toLowerCase()}` : null
}

const emGb = (bytes: number | null | undefined): number | null =>
  bytes && bytes > 0 ? Math.round((bytes / GIB) * 10) / 10 : null

/**
 * Junta o que veio do WMI (placas presentes) com o registro (VRAM real).
 * O registro guarda também placas que já foram removidas, por isso só vale o que o WMI lista;
 * e o WMI corta a VRAM em 4 GB, por isso a VRAM vem do registro.
 */
export function interpretarColeta(coleta: Coleta, ramBytes: number): InfoHardware {
  const gpus: Gpu[] = coleta.presentes.map((p) => {
    const id = idPci(p.pnp)
    const reg = id ? coleta.registro.find((r) => idPci(r.dispositivo) === id) : undefined
    const vram = reg?.qwMemoria ?? reg?.memoria ?? p.adapterRam ?? null
    return {
      nome: (p.nome ?? reg?.descricao ?? 'Placa de vídeo desconhecida').trim(),
      fabricante: (id && FABRICANTE_POR_VEN[id.slice(0, 4)]) || 'outro',
      vramGb: emGb(vram),
      driver: p.driver ?? null
    }
  })

  const conhecidas = gpus.filter((g) => g.fabricante !== 'outro')
  const gpuPrincipal = [...conhecidas].sort((a, b) => (b.vramGb ?? 0) - (a.vramGb ?? 0))[0] ?? null

  return {
    gpus,
    gpuPrincipal,
    avx2: coleta.avx2 ?? null,
    cpu: coleta.cpu?.trim() || null,
    ramGb: Math.round(ramBytes / GIB),
    simulado: false
  }
}

// Ex.: LAUNCHERVI_SIMULAR_HW='{"gpu":"AMD Radeon RX 7600","fabricante":"amd","vramGb":8,"avx2":true,"ramGb":16}'
const simulacaoSchema = z.object({
  gpu: z.string(),
  fabricante: z.enum([...FABRICANTES_GPU, 'outro']),
  vramGb: z.number().nullable(),
  avx2: z.boolean().nullable().default(true),
  ramGb: z.number().default(16),
  cpu: z.string().default('CPU simulada')
})

export function hardwareSimulado(json: string): InfoHardware {
  const s = simulacaoSchema.parse(JSON.parse(json))
  const gpu: Gpu = { nome: s.gpu, fabricante: s.fabricante, vramGb: s.vramGb, driver: null }
  return {
    gpus: [gpu],
    gpuPrincipal: s.fabricante === 'outro' ? null : gpu,
    avx2: s.avx2,
    cpu: s.cpu,
    ramGb: s.ramGb,
    simulado: true
  }
}

const execFileP = promisify(execFile)

/** Detecta o hardware (Windows). Em caso de falha, devolve o que der com GPU desconhecida. */
export async function detectarHardware(): Promise<InfoHardware> {
  const simulado = process.env['LAUNCHERVI_SIMULAR_HW']
  if (simulado) return hardwareSimulado(simulado)

  const vazio: InfoHardware = {
    gpus: [],
    gpuPrincipal: null,
    avx2: null,
    cpu: null,
    ramGb: Math.round(totalmem() / GIB),
    simulado: false
  }
  if (process.platform !== 'win32') return vazio

  try {
    const codificado = Buffer.from(script, 'utf16le').toString('base64')
    const { stdout } = await execFileP(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        codificado
      ],
      { timeout: 30_000, windowsHide: true, maxBuffer: 1024 * 1024 }
    )
    return interpretarColeta(coletaSchema.parse(JSON.parse(stdout)), totalmem())
  } catch (e) {
    console.error('Falha ao detectar o hardware:', e)
    return vazio
  }
}
