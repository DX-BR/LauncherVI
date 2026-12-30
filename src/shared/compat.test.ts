import { describe, expect, it } from 'vitest'
import { validarCatalogo } from '../main/catalog'
import catalogoJson from '../../catalog/projects.json'
import { avaliarCompatibilidade, sugerirProjeto } from './compat'
import type { FabricanteGpu, Projeto } from './catalog'
import type { InfoHardware } from './hardware'

const projetos = validarCatalogo(catalogoJson).projetos
const projeto = (id: string) => projetos.find((p) => p.id === id)!

function pc(
  nome: string,
  fabricante: FabricanteGpu | 'outro',
  vramGb: number | null,
  extra: Partial<InfoHardware> = {}
): InfoHardware {
  const gpu = { nome, fabricante, vramGb, driver: null }
  return {
    gpus: [gpu],
    gpuPrincipal: fabricante === 'outro' ? null : gpu,
    avx2: true,
    cpu: 'CPU',
    ramGb: 32,
    simulado: true,
    ...extra
  }
}

const RTX_3060 = pc('NVIDIA GeForce RTX 3060', 'nvidia', 12)
const RTX_3070 = pc('NVIDIA GeForce RTX 3070', 'nvidia', 7.98)
const GTX_1660 = pc('NVIDIA GeForce GTX 1660 SUPER', 'nvidia', 6)
const RX_7600 = pc('AMD Radeon RX 7600', 'amd', 7.98)
const RX_7800 = pc('AMD Radeon RX 7800 XT', 'amd', 16)
const ARC_A770 = pc('Intel(R) Arc(TM) A770 Graphics', 'intel', 16)

/** Nenhum projeto do catálogo separa os pacotes pela VRAM hoje: este faz o papel de um. */
const porVram: Projeto = {
  ...projeto('larpcity'),
  requisitos: { gpu: ['nvidia', 'amd', 'intel'], vramMinGb: 8 },
  variantes: [
    { id: 'padrao', nome: '10 GB', asset: '^a$', requisitos: { vramMinGb: 10 } },
    { id: '8gb', nome: '8 GB', asset: '^b$', requisitos: { vramMinGb: 8 } }
  ]
}

const avaliar = (id: string, hw: InfoHardware) => avaliarCompatibilidade(projeto(id), hw)

describe('variante recomendada', () => {
  it('LarpCity escolhe pelo fabricante da placa', () => {
    expect(avaliar('larpcity', RTX_3060).varianteRecomendada).toBe('nvidia')
    expect(avaliar('larpcity', RX_7800).varianteRecomendada).toBe('amd')
    expect(avaliar('larpcity', ARC_A770).varianteRecomendada).toBe('arc')
  })

  it('escolhe pela VRAM, com folga para 7,98 GB contar como 8', () => {
    expect(avaliarCompatibilidade(porVram, RTX_3060).varianteRecomendada).toBe('padrao')
    expect(avaliarCompatibilidade(porVram, RTX_3070).varianteRecomendada).toBe('8gb')
    expect(avaliarCompatibilidade(porVram, RX_7600).varianteRecomendada).toBe('8gb')
    expect(avaliarCompatibilidade(porVram, RX_7800).varianteRecomendada).toBe('padrao')
  })

  it('com VRAM abaixo de todas, recomenda a menos exigente e avisa', () => {
    const c = avaliarCompatibilidade(porVram, GTX_1660)
    expect(c.varianteRecomendada).toBe('8gb')
    expect(c.nivel).toBe('aviso')
    expect(c.motivos).toEqual(['Pede 8 GB de VRAM; a sua placa tem 6 GB.'])
  })

  it('VRAM desconhecida não descarta variante: fica a mais completa', () => {
    expect(
      avaliarCompatibilidade(porVram, pc('NVIDIA GeForce RTX 4070', 'nvidia', null))
        .varianteRecomendada
    ).toBe('padrao')
  })
})

describe('compatibilidade', () => {
  it('RTX 3060 12 GB com 32 GB de RAM: tudo o que roda em NVIDIA é compatível', () => {
    for (const p of projetos.filter((p) => p.requisitos.gpu.includes('nvidia')))
      expect(avaliar(p.id, RTX_3060)).toMatchObject({ nivel: 'ok', motivos: [] })
  })

  it('AURA: recomenda o pacote pelo modelo da placa', () => {
    expect(avaliar('aura', GTX_1660).varianteRecomendada).toBe('nvidia')
    expect(avaliar('aura', RTX_3060).varianteRecomendada).toBe('nvidia')
    expect(avaliar('aura', RX_7800).varianteRecomendada).toBe('amd')
    expect(avaliar('aura', pc('Radeon RX 580 Series', 'amd', 8)).varianteRecomendada).toBe('rx580')
    expect(avaliar('aura', pc('AMD Radeon RX 5700 XT', 'amd', 8)).varianteRecomendada).toBe('rx580')
    expect(avaliar('aura', pc('AMD Radeon RX Vega 64', 'amd', 8)).varianteRecomendada).toBe('rx580')
    // Modelo que nenhuma variante cita: fica com a primeira do fabricante.
    expect(avaliar('aura', pc('AMD Radeon(TM) Graphics', 'amd', 2)).varianteRecomendada).toBe('amd')
    expect(avaliar('aura', ARC_A770).nivel).toBe('incompativel')
  })

  it('VODKA em AMD: incompatível, sem bloquear a recomendação dos outros', () => {
    const c = avaliar('vodka', RX_7800)
    expect(c.nivel).toBe('incompativel')
    expect(c.motivos).toEqual(['Feito para placas NVIDIA; a sua é AMD Radeon RX 7800 XT.'])
    expect(c.varianteRecomendada).toBeNull()
    expect(avaliar('larpcity', RX_7800).nivel).toBe('ok')
  })

  it('VODKA em NVIDIA que não é RTX: incompatível', () => {
    expect(avaliar('vodka', GTX_1660).motivos).toEqual([
      'Precisa de uma NVIDIA GeForce RTX; a sua é NVIDIA GeForce GTX 1660 SUPER.'
    ])
  })

  it('Tequila: só NVIDIA RTX desde a v0.7', () => {
    expect(avaliar('tequila', RTX_3070).nivel).toBe('ok')
    for (const placa of [GTX_1660, RX_7800, ARC_A770])
      expect(avaliar('tequila', placa).nivel, placa.gpus[0]?.nome).toBe('incompativel')
  })

  it('VIctory Suspect: GTX 16 e RTX servem; GTX 10 e AMD não', () => {
    expect(avaliar('victorysuspect', GTX_1660).nivel).toBe('ok')
    expect(avaliar('victorysuspect', RTX_3070).nivel).toBe('ok')
    expect(avaliar('victorysuspect', pc('NVIDIA GeForce GTX 1080', 'nvidia', 8)).motivos).toEqual([
      'Precisa de uma NVIDIA GTX 16 ou RTX; a sua é NVIDIA GeForce GTX 1080.'
    ])
    expect(avaliar('victorysuspect', RX_7800).nivel).toBe('incompativel')
  })

  it('Coroq: GTX 10, RX 5000, Arc ou mais nova; as anteriores não servem', () => {
    const nivel = (nome: string, f: FabricanteGpu) => avaliar('coroq', pc(nome, f, 8)).nivel
    for (const placa of [GTX_1660, RTX_3070, RX_7800, ARC_A770])
      expect(avaliar('coroq', placa).nivel, placa.gpus[0]?.nome).toBe('ok')
    for (const [nome, f] of [
      ['NVIDIA GeForce GTX 1050 Ti', 'nvidia'],
      ['NVIDIA GeForce RTX 5090', 'nvidia'],
      ['AMD Radeon RX 5500 XT', 'amd'],
      ['AMD Radeon RX 9070 XT', 'amd'],
      ['AMD Radeon 780M Graphics', 'amd']
    ] as const)
      expect(nivel(nome, f), nome).toBe('ok')
    for (const [nome, f] of [
      ['NVIDIA GeForce GTX 970', 'nvidia'],
      ['NVIDIA GeForce GTX 980M', 'nvidia'],
      ['Radeon RX 580 Series', 'amd'],
      ['AMD Radeon RX 480 Graphics', 'amd'],
      ['AMD Radeon RX Vega 56', 'amd'],
      ['AMD Radeon R9 390 Series', 'amd'],
      ['Intel(R) UHD Graphics 770', 'intel']
    ] as const)
      expect(nivel(nome, f), nome).toBe('incompativel')
  })

  it('PINGA: só as Radeon RX 470 a 590', () => {
    for (const nome of [
      'Radeon RX 580 Series',
      'Radeon (TM) RX 480 Graphics',
      'AMD Radeon RX 590 GME',
      'Radeon RX 580 2048SP',
      'Radeon RX 570X'
    ])
      expect(avaliar('pinga', pc(nome, 'amd', 7.98)).nivel, nome).toBe('ok')
    expect(avaliar('pinga', pc('Radeon RX 570 Series', 'amd', 3.98)).nivel).toBe('ok')
    for (const nome of ['AMD Radeon RX 5700 XT', 'Radeon RX 560 Series', 'AMD Radeon RX 7800 XT'])
      expect(avaliar('pinga', pc(nome, 'amd', 8)).nivel, nome).toBe('incompativel')
    expect(avaliar('pinga', RTX_3060).nivel).toBe('incompativel')
  })

  it('VODKA sem AVX2: incompatível; AVX2 desconhecido não acusa nada', () => {
    expect(avaliar('vodka', { ...RTX_3060, avx2: false }).motivos).toEqual([
      'Precisa de um processador com AVX2.'
    ])
    expect(avaliar('vodka', { ...RTX_3060, avx2: null }).nivel).toBe('ok')
  })

  it('Clancy com 16 GB de RAM: aviso de memória', () => {
    const c = avaliar('clancy', { ...RX_7800, ramGb: 16 })
    expect(c.nivel).toBe('aviso')
    expect(c.motivos[0]).toMatch(/^Recomenda 32 GB de RAM; o PC tem 16 GB/)
    expect(c.faltaRam).toBe(true)
  })

  it('sem placa identificada: desconhecido, recomenda a primeira variante', () => {
    const c = avaliar('larpcity', pc('Microsoft Basic Display Adapter', 'outro', null))
    expect(c).toEqual({
      nivel: 'desconhecido',
      motivos: ['Não deu para identificar a placa de vídeo.'],
      varianteRecomendada: 'nvidia'
    })
  })
})

describe('projeto sugerido na primeira execução', () => {
  const sugerir = (hw: InfoHardware) => sugerirProjeto(projetos, hw)?.id

  // O VODKA original está fora do ar desde 24/12/2026; quando voltar, a sugestão volta para ele.
  it('NVIDIA RTX com AVX2 fica com o Vodka Continued', () => {
    expect(sugerir(RTX_3060)).toBe('vodka-continued')
  })

  it('RTX sem AVX2 cai para o LarpCity (o Vodka Continued é incompatível)', () => {
    expect(sugerir(pc('NVIDIA GeForce RTX 3060', 'nvidia', 12, { avx2: false }))).toBe('larpcity')
  })

  it('GTX, AMD e Intel ficam com o LarpCity', () => {
    expect(sugerir(GTX_1660)).toBe('larpcity')
    expect(sugerir(RX_7800)).toBe('larpcity')
    expect(sugerir(ARC_A770)).toBe('larpcity')
  })

  it('placa não identificada fica com a regra geral', () => {
    expect(sugerir(pc('Microsoft Basic Display Adapter', 'outro', null))).toBe('larpcity')
  })

  it('a regra mais específica ganha da ordem do catálogo e ignora experimentais', () => {
    const base = projeto('larpcity')
    const lista = [
      { ...base, id: 'geral', sugerido: {} },
      { ...base, id: 'amd', sugerido: { gpu: ['amd' as const] } },
      {
        ...base,
        id: 'exp',
        experimental: true,
        sugerido: { gpu: ['amd' as const], gpuModelo: 'RX' }
      },
      { ...base, id: 'sem-regra' }
    ]
    expect(sugerirProjeto(lista, RX_7800)?.id).toBe('amd')
    expect(sugerirProjeto(lista, RTX_3060)?.id).toBe('geral')
    expect(sugerirProjeto([lista[3]!], RTX_3060)?.id).toBe('sem-regra')
  })
})
