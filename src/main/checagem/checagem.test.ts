import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InfoHardware } from '@shared/hardware'
import {
  ChecagemPc,
  coletaPcSchema,
  exesDaPasta,
  interpretarColetaPc,
  regAdd,
  scriptAdmin,
  type ContextoLeitura
} from './checagem'

// Saída real do checar.ps1 neste PC (RTX 3060, Ryzen 5 5600) em 14/12/2026, resumida.
const COLETA_REAL = {
  pagingFiles: ['c:\\pagefile.sys 0 0', 'd:\\pagefile.sys 0 0'],
  existingPageFiles: ['\\??\\C:\\pagefile.sys', '\\??\\D:\\pagefile.sys'],
  automatica: false,
  commitKb: 39498440,
  hwSchMode: 2,
  appCapture: null,
  historico: null,
  gameDvr: 1,
  gpuPreferencias: {
    'C:\\Program Files\\HnG\\hng.exe': 'AppStatus=0;',
    'C:\\Users\\X\\AppData\\Local\\LauncherVI\\apps\\delusion\\v1.7.2-8gb\\bin\\larp.exe':
      'GpuPreference=2;',
    'D:\\GTA6\\game_scarlett_master.exe': 'GpuPreference=2;'
  },
  energia: 'GUID do Esquema de Energia: 381b4222-f694-41f0-9685-ff5bb260df2e  (Equilibrado)',
  nucleos: 6,
  threads: 12,
  processos: ['explorer', 'RTSS', 'svchost'],
  videos: [{ nome: 'NVIDIA GeForce RTX 3060', versao: '32.0.16.2140', data: '2026-11-20' }],
  ramMts: 3200,
  ramConfiguradaMts: 3200,
  discos: [
    { pasta: 'D:\\GTA6', tipo: 'SSD' },
    { pasta: 'C:\\', tipo: 'SSD' }
  ]
}

const gpu = {
  nome: 'NVIDIA GeForce RTX 3060',
  fabricante: 'nvidia' as const,
  vramGb: 12,
  driver: null
}
const HW: InfoHardware = {
  gpus: [gpu],
  gpuPrincipal: gpu,
  avx2: true,
  cpu: 'Ryzen',
  ramGb: 32,
  simulado: false
}

const ctx = (extra: Partial<ContextoLeitura> = {}): ContextoLeitura => ({
  hw: HW,
  pastas: [
    { caminho: 'D:\\GTA6', uso: 'jogo' },
    { caminho: 'C:\\Users\\X\\AppData\\Local\\LauncherVI\\apps', uso: 'projetos' },
    { caminho: 'D:\\Jogos\\larp', uso: 'projetos' }
  ],
  exes: [
    'C:\\Users\\X\\AppData\\Local\\LauncherVI\\apps\\delusion\\v1.7.2-8gb\\bin\\LARP.exe',
    'D:\\GTA6\\game_scarlett_master.exe',
    'D:\\Jogos\\larp\\bin\\larp.exe'
  ],
  livre: { 'C:': 80, 'D:': 12.5 },
  unidadeSistema: 'C:',
  reiniciar: [],
  agora: new Date('2026-12-14T12:00:00Z'),
  ...extra
})

describe('interpretarColetaPc', () => {
  it('monta a leitura a partir da coleta real', () => {
    const l = interpretarColetaPc(coletaPcSchema.parse(COLETA_REAL), ctx())
    expect(l.paginacao.arquivos).toHaveLength(2)
    expect(l.paginacao.limiteGb).toBe(37.7)
    // Paginação gerenciada em C: e D:: vale o disco com mais espaço.
    expect(l.paginacao.livreGb).toBe(80)
    expect(l.hags).toBe(2)
    expect(l.energia.nome).toBe('Equilibrado')
    expect(l.overlays).toEqual(['RivaTuner Statistics Server'])
    expect(l.gameBarGravando).toBe(false)
    expect(l.driver).toEqual({
      nome: 'NVIDIA GeForce RTX 3060',
      versao: '32.0.16.2140',
      data: '2026-11-20'
    })
    // Caminho com outra caixa conta como marcado.
    expect(l.exes).toEqual({ total: 3, semPreferencia: ['D:\\Jogos\\larp\\bin\\larp.exe'] })
    expect(l.discos).toEqual([
      { unidade: 'C:', usos: ['projetos'], tipo: 'ssd', livreGb: 80 },
      { unidade: 'D:', usos: ['jogo', 'projetos'], tipo: 'ssd', livreGb: 12.5 }
    ])
  })

  it('aceita chaves ausentes (null) e listas com null do PowerShell', () => {
    const l = interpretarColetaPc(
      coletaPcSchema.parse({
        pagingFiles: [null],
        hwSchMode: null,
        gpuPreferencias: {},
        processos: [null],
        videos: [],
        discos: [{ pasta: 'E:\\x', tipo: 'HDD' }]
      }),
      ctx({ pastas: [{ caminho: 'E:\\x', uso: 'jogo' }], exes: [] })
    )
    expect(l.paginacao.arquivos).toEqual([])
    expect(l.hags).toBeNull()
    expect(l.driver).toBeNull()
    expect(l.discos[0]).toMatchObject({ unidade: 'E:', tipo: 'hd', livreGb: null })
  })

  it('Game Bar: grava se a captura estiver ligada e o GameDVR não estiver desligado', () => {
    const gb = (c: object) =>
      interpretarColetaPc(coletaPcSchema.parse({ ...COLETA_REAL, ...c }), ctx()).gameBarGravando
    expect(gb({ appCapture: 1 })).toBe(true)
    expect(gb({ historico: 1 })).toBe(true)
    expect(gb({ appCapture: 1, gameDvr: 0 })).toBe(false)
  })
})

describe('exesDaPasta', () => {
  let pasta = ''
  afterEach(async () => {
    if (pasta) await rm(pasta, { recursive: true, force: true })
  })
  it('acha os exes até 3 níveis', async () => {
    pasta = await mkdtemp(join(tmpdir(), 'lvi-exes-'))
    await mkdir(join(pasta, 'bin', 'a', 'b'), { recursive: true })
    await writeFile(join(pasta, 'Launcher.exe'), '')
    await writeFile(join(pasta, 'bin', 'larp.exe'), '')
    await writeFile(join(pasta, 'bin', 'leia.txt'), '')
    await writeFile(join(pasta, 'bin', 'a', 'x.EXE'), '')
    await writeFile(join(pasta, 'bin', 'a', 'b', 'fundo.exe'), '')
    const exes = (await exesDaPasta(pasta)).map((e) => e.slice(pasta.length + 1)).sort()
    expect(exes).toEqual(['Launcher.exe', join('bin', 'a', 'x.EXE'), join('bin', 'larp.exe')])
  })
})

describe('correções', () => {
  it('reg add leva o caminho com espaço e acento como um argumento', () => {
    expect(regAdd('HKCU\\K', 'C:\\Jogos João\\a.exe', 'REG_SZ', 'GpuPreference=2;')).toEqual([
      'add',
      'HKCU\\K',
      '/v',
      'C:\\Jogos João\\a.exe',
      '/t',
      'REG_SZ',
      '/d',
      'GpuPreference=2;',
      '/f'
    ])
  })

  it('o script de administrador só leva o que foi pedido', () => {
    expect(scriptAdmin(['hags'])).toContain('HwSchMode')
    expect(scriptAdmin(['hags'])).not.toContain('PagingFiles')
    expect(scriptAdmin(['paginacao', 'hags'])).toContain('?:\\pagefile.sys')
  })

  const criar = (extra: Partial<ConstructorParameters<typeof ChecagemPc>[0]> = {}) => {
    const rodar = vi.fn(async () => '')
    const elevado = vi.fn(async () => ({ codigo: 0, recusado: false }))
    const coletar = vi.fn(async () => COLETA_REAL)
    const ch = new ChecagemPc({
      hardware: async () => ({ ...HW, gpus: [gpu, { ...gpu, nome: 'Intel UHD' }] }),
      pastas: async () => ctx().pastas,
      exes: async () => ctx().exes,
      coletar,
      livre: async () => 100,
      rodar,
      elevado,
      ...extra
    })
    return { ch, rodar, elevado, coletar }
  }

  it('marca só os exes sem preferência, mantendo as outras opções', async () => {
    const { ch, rodar, elevado } = criar({
      coletar: async () => ({
        ...COLETA_REAL,
        gpuPreferencias: {
          ...COLETA_REAL.gpuPreferencias,
          'd:\\jogos\\larp\\bin\\larp.exe': 'AppStatus=0;'
        }
      })
    })
    const r = await ch.corrigir(['gpuExe'])
    expect(r.ok).toBe(true)
    expect(rodar).toHaveBeenCalledTimes(1)
    expect(rodar).toHaveBeenCalledWith(
      'reg.exe',
      regAdd(
        'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences',
        'D:\\Jogos\\larp\\bin\\larp.exe',
        'REG_SZ',
        'AppStatus=0;GpuPreference=2;'
      )
    )
    expect(elevado).not.toHaveBeenCalled()
  })

  it('as de administrador vão num só pedido e ficam esperando reiniciar', async () => {
    const { ch, elevado } = criar()
    const r = await ch.corrigir(['paginacao', 'hags'])
    expect(elevado).toHaveBeenCalledTimes(1)
    expect(r.ok).toBe(true)
    expect(r.mensagem).toContain('reinicie o Windows')
    expect(r.leitura.reiniciar).toEqual(['paginacao', 'hags'])
  })

  it('UAC recusado: nada muda e avisa', async () => {
    const { ch } = criar({ elevado: async () => ({ codigo: 1223, recusado: true }) })
    const r = await ch.corrigir(['hags'])
    expect(r.ok).toBe(false)
    expect(r.mensagem).toContain('recusado')
    expect(r.leitura.reiniciar).toEqual([])
  })

  it('plano Alto desempenho ausente vira explicação', async () => {
    const { ch } = criar({
      rodar: async () => {
        throw new Error('Esquema inválido')
      }
    })
    const r = await ch.corrigir(['energia'])
    expect(r.ok).toBe(false)
    expect(r.mensagem).toContain('Melhor desempenho')
  })

  it('guarda a leitura e só lê de novo quando pedido', async () => {
    const { ch, coletar } = criar()
    await ch.ler()
    await ch.ler()
    expect(coletar).toHaveBeenCalledTimes(1)
    await ch.ler(true)
    expect(coletar).toHaveBeenCalledTimes(2)
  })
})
