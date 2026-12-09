import { describe, expect, it } from 'vitest'
import { coletaSchema, hardwareSimulado, interpretarColeta } from './detectar'

const GIB = 1024 ** 3

// Saída real do detectar.ps1 num PC com RTX 3060 que já teve uma RX 7600 (09/12/2026):
// a AMD continua no registro, mas não está mais instalada.
const COLETA_REAL = {
  registro: [
    {
      descricao: 'NVIDIA GeForce RTX 3060',
      dispositivo: 'pci\\ven_10de&dev_2504',
      qwMemoria: 12884901888,
      memoria: 4293918720
    },
    {
      descricao: 'AMD Radeon RX 7600',
      dispositivo: 'PCI\\VEN_1002&DEV_7480&REV_CF',
      qwMemoria: 8573157376,
      memoria: 4293918720
    }
  ],
  presentes: [
    {
      nome: 'NVIDIA GeForce RTX 3060',
      pnp: 'PCI\\VEN_10DE&DEV_2504&SUBSYS_153610DE&REV_A1\\4&1FC990D7&0&0019',
      adapterRam: 4293918720,
      driver: '32.0.16.2140'
    }
  ],
  avx2: true,
  cpu: 'AMD Ryzen 5 5600 6-Core Processor              '
}

const interpretar = (c: unknown, ram = 32 * GIB) => interpretarColeta(coletaSchema.parse(c), ram)

describe('interpretarColeta', () => {
  it('ignora a placa que só sobrou no registro e pega a VRAM real (não os 4 GB do WMI)', () => {
    const hw = interpretar(COLETA_REAL)
    expect(hw.gpus).toHaveLength(1)
    expect(hw.gpuPrincipal).toEqual({
      nome: 'NVIDIA GeForce RTX 3060',
      fabricante: 'nvidia',
      vramGb: 12,
      driver: '32.0.16.2140'
    })
    expect(hw.avx2).toBe(true)
    expect(hw.cpu).toBe('AMD Ryzen 5 5600 6-Core Processor')
    expect(hw.ramGb).toBe(32)
  })

  it('casa o registro pelo fabricante e modelo, mesmo com REV no ID', () => {
    const hw = interpretar({
      registro: [COLETA_REAL.registro[1]],
      presentes: [
        {
          nome: 'AMD Radeon RX 7600',
          pnp: 'PCI\\VEN_1002&DEV_7480&SUBSYS_24171849&REV_CF\\6&1A2B',
          adapterRam: 4293918720
        }
      ]
    })
    expect(hw.gpuPrincipal).toMatchObject({ fabricante: 'amd', vramGb: 8 })
  })

  it('em notebook com Intel integrada + NVIDIA, a principal é a de mais VRAM', () => {
    const hw = interpretar({
      registro: [
        {
          descricao: 'Intel(R) UHD Graphics',
          dispositivo: 'PCI\\VEN_8086&DEV_9A49',
          qwMemoria: 128 * 1024 ** 2
        },
        {
          descricao: 'NVIDIA GeForce RTX 4060 Laptop GPU',
          dispositivo: 'pci\\ven_10de&dev_28a0',
          qwMemoria: 8 * GIB
        }
      ],
      presentes: [
        { nome: 'Intel(R) UHD Graphics', pnp: 'PCI\\VEN_8086&DEV_9A49&SUBSYS_1' },
        { nome: 'NVIDIA GeForce RTX 4060 Laptop GPU', pnp: 'PCI\\VEN_10DE&DEV_28A0&SUBSYS_2' }
      ]
    })
    expect(hw.gpus.map((g) => g.fabricante)).toEqual(['intel', 'nvidia'])
    expect(hw.gpuPrincipal?.nome).toBe('NVIDIA GeForce RTX 4060 Laptop GPU')
  })

  it('lê VRAM gravada como REG_BINARY (lista de bytes)', () => {
    const hw = interpretar({
      registro: [{ dispositivo: 'PCI\\VEN_10DE&DEV_2204', qwMemoria: [0, 0, 0, 0, 6, 0, 0, 0] }],
      presentes: [{ nome: 'NVIDIA GeForce RTX 3090', pnp: 'PCI\\VEN_10DE&DEV_2204&X' }]
    })
    expect(hw.gpuPrincipal?.vramGb).toBe(24)
  })

  it('placa genérica da Microsoft não vira GPU principal', () => {
    const hw = interpretar({
      registro: [],
      presentes: [{ nome: 'Microsoft Basic Display Adapter', pnp: 'ROOT\\BasicDisplay\\0000' }],
      avx2: null
    })
    expect(hw.gpus[0]?.fabricante).toBe('outro')
    expect(hw.gpuPrincipal).toBeNull()
    expect(hw.avx2).toBeNull()
  })
})

describe('hardwareSimulado', () => {
  it('monta o hardware a partir do JSON da variável de ambiente', () => {
    const hw = hardwareSimulado('{"gpu":"AMD Radeon RX 7600","fabricante":"amd","vramGb":8}')
    expect(hw).toMatchObject({
      simulado: true,
      avx2: true,
      ramGb: 16,
      gpuPrincipal: { nome: 'AMD Radeon RX 7600', fabricante: 'amd', vramGb: 8 }
    })
  })

  it('recusa JSON fora do formato', () => {
    expect(() => hardwareSimulado('{"gpu":"x","fabricante":"apple","vramGb":8}')).toThrow()
  })
})
