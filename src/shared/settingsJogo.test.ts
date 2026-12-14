import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  anotarComReferencia,
  gravarSettingsJogo,
  lerSettingsJogo,
  mudancasPreset,
  presetRecomendado,
  valorAceito,
  type OpcaoJogo,
  type SecaoJogo
} from './settingsJogo'

const amostra = (nome: string): string =>
  readFileSync(resolve('src/main/jogo/amostras-settings', nome), 'utf8')
const referencia = lerSettingsJogo(
  readFileSync(resolve('src/main/jogo/settingsReferencia.ini'), 'utf8')
)
const opcoes = (s: SecaoJogo[]): OpcaoJogo[] => s.flatMap((x) => x.opcoes)
const opcao = (s: SecaoJogo[], chave: string): OpcaoJogo => {
  const o = opcoes(s).find((x) => x.chave === chave)
  if (!o) throw new Error(chave)
  return o
}

describe('lerSettingsJogo', () => {
  const larp = lerSettingsJogo(amostra('larpcity.ini'))

  it('lê as seções e as anotações do LarpCity', () => {
    expect(larp.map((s) => s.nome)).toEqual(['picture', 'untested', 'layer'])
    expect(larp[0]?.descricao).toBe("Settings whose effect was read in the title's code.")
    expect(opcoes(larp)).toHaveLength(105)
    expect(opcoes(larp).every((o) => o.anotacao === 'arquivo')).toBe(true)

    const lang = opcao(larp, 'language')
    expect(lang).toMatchObject({
      secao: 'picture',
      valor: 'default',
      rotulo: 'Language',
      variavel: 'LARP_LANGUAGE',
      reinicio: false
    })
    expect(lang.valores?.lista).toContain('pt-BR')
    expect(lang.descricao).toMatch(/^Display language/)
    expect(opcao(larp, 'resolution').reinicio).toBe(true)
  })

  it('entende faixa, valor livre, default (x) e números com ponto', () => {
    expect(opcao(larp, 'gamma').valores).toEqual({
      lista: ['default'],
      faixas: [{ min: 0, max: 30 }],
      livre: null
    })
    expect(opcao(larp, 'lens_flares_screen_res_div_exponent').valores?.faixas).toEqual([
      { min: 0, max: 4 }
    ])
    expect(opcao(larp, 'pipeline_cache_dir').valores?.livre).toBe("a folder's path")
    const keep = opcao(larp, 'keep_graphics_pipelines')
    expect(keep.padrao).toBe('off')
    expect(keep.valores?.lista).toEqual(['default', 'off', 'on'])
    const exp = opcao(larp, 'exposure').valores?.lista
    expect(exp?.[1]).toBe('-2.0')
    expect(exp?.at(-1)).toBe('+2.0')
    expect(opcao(larp, 'scaling_mode').valores?.lista).toContain('29/30')
    expect(opcao(larp, 'texture_distance_high_mat').rotulo).toBe('Texture distance, high mat.')
    expect(opcao(larp, 'texture_detail').valores?.lista).toContain('2 levels down')
  })

  it.each(['bandaid.ini', 'delusion.ini', 'stivenlvdk.ini'])(
    'lê o settings.ini real do %s',
    (nome) => {
      const s = lerSettingsJogo(amostra(nome))
      expect(s[0]?.nome).toBe('picture')
      expect(opcoes(s).length).toBeGreaterThan(100)
      // O StivenLVDK tem `hdr` e `display_mode` sem comentário: ficam sem anotação.
      const sem = opcoes(s).filter((o) => !o.anotacao)
      expect(sem.map((o) => o.chave)).toEqual(
        nome === 'stivenlvdk.ini' ? ['hdr', 'display_mode'] : []
      )
    }
  )

  it('lê arquivo sem anotação (chaves antes da primeira seção) e completa pela referência', () => {
    const aura = lerSettingsJogo(amostra('aura.ini'))
    expect(aura.map((s) => s.nome)).toEqual([null, 'picture', 'untested'])
    expect(opcoes(aura).every((o) => o.anotacao === null)).toBe(true)
    expect(opcao(aura, 'upscaler').valor).toBe('fsr')

    const anotada = anotarComReferencia(aura, referencia)
    expect(opcao(anotada, 'upscaler')).toMatchObject({
      secao: null,
      anotacao: 'referencia',
      rotulo: 'Upscaler'
    })
    // Nome antigo (Bandaid/Delusion) vem da parte [older] da referência.
    expect(opcao(anotada, 'max_tex_upgrades_per_frame').anotacao).toBe('referencia')
    expect(opcao(anotada, 'lod_scale').rotulo).toBe('Object detail distance')
    // Valor fora da lista (frame_generator = xess) é lido como está.
    const fg = opcao(anotada, 'frame_generator')
    expect(fg.valor).toBe('xess')
    expect(valorAceito(fg, fg.valor)).toBe(false)
  })

  it('deixa sem anotação as chaves que a referência não conhece (DILIH)', () => {
    const dilih = anotarComReferencia(lerSettingsJogo(amostra('dilih.ini')), referencia)
    expect(opcao(dilih, 'prepare_shaders').anotacao).toBeNull()
    expect(opcao(dilih, 'prepare_shaders').valores).toBeNull()
    expect(opcao(dilih, 'upscaler').anotacao).toBe('referencia')
  })
})

describe('valorAceito', () => {
  const larp = lerSettingsJogo(amostra('larpcity.ini'))
  it('confere lista, faixa e texto livre', () => {
    expect(valorAceito(opcao(larp, 'upscaler'), 'dlss')).toBe(true)
    expect(valorAceito(opcao(larp, 'upscaler'), 'DLSS')).toBe(true)
    expect(valorAceito(opcao(larp, 'upscaler'), 'xess')).toBe(false)
    expect(valorAceito(opcao(larp, 'gamma'), '15')).toBe(true)
    expect(valorAceito(opcao(larp, 'gamma'), '31')).toBe(false)
    expect(valorAceito(opcao(larp, 'gamma'), 'default')).toBe(true)
    expect(valorAceito(opcao(larp, 'pipeline_cache_dir'), 'D:\\Pipelines')).toBe(true)
    expect(valorAceito(opcao(larp, 'pipeline_cache_dir'), 'D:\\a;b')).toBe(false)
  })
  it('sem anotação aceita qualquer valor que não estrague a linha', () => {
    expect(valorAceito({ valores: null }, 'qualquer coisa')).toBe(true)
    expect(valorAceito({ valores: null }, 'a\nb')).toBe(false)
    expect(valorAceito({ valores: null }, 'x # y')).toBe(false)
  })
})

describe('gravarSettingsJogo', () => {
  it('troca só a linha da chave, preservando o resto do arquivo real', () => {
    const texto = amostra('larpcity.ini')
    const novo = gravarSettingsJogo(texto, [
      { secao: 'picture', chave: 'upscaler', valor: 'dlss' },
      { secao: 'untested', chave: 'water_quality', valor: 'low' }
    ])
    // O checkout pode trazer o .ini com CRLF (core.autocrlf no CI).
    const a = texto.split(/\r?\n/)
    const b = novo.split(/\r?\n/)
    expect(b).toHaveLength(a.length)
    const diferentes = a.flatMap((l, i) => (l === b[i] ? [] : [[l, b[i]]]))
    expect(diferentes).toEqual([
      ['upscaler = default', 'upscaler = dlss'],
      ['water_quality = default', 'water_quality = low']
    ])
    expect(opcao(lerSettingsJogo(novo), 'upscaler').anotacao).toBe('arquivo')
  })

  it('mantém BOM, CRLF, espaços e comentário do fim da linha', () => {
    const texto = '\uFEFF[picture]\r\nupscaler=fsr   ; meu\r\nfoo = bar\r\n'
    expect(
      gravarSettingsJogo(texto, [{ secao: 'picture', chave: 'upscaler', valor: 'dlss' }])
    ).toBe('\uFEFF[picture]\r\nupscaler=dlss   ; meu\r\nfoo = bar\r\n')
  })

  it('respeita a seção: mesma chave em outra seção não muda', () => {
    const texto = 'taa = 1\n\n[picture]\ntaa = 2\n'
    expect(gravarSettingsJogo(texto, [{ secao: 'picture', chave: 'taa', valor: '0' }])).toBe(
      'taa = 1\n\n[picture]\ntaa = 0\n'
    )
    expect(gravarSettingsJogo(texto, [{ secao: null, chave: 'taa', valor: '0' }])).toBe(
      'taa = 0\n\n[picture]\ntaa = 2\n'
    )
  })

  it('chave que sumiu entra no fim da seção; seção que falta vai no fim', () => {
    const texto = '[picture]\na = 1\n\n[layer]\nb = 2\n'
    expect(gravarSettingsJogo(texto, [{ secao: 'picture', chave: 'c', valor: '3' }])).toBe(
      '[picture]\na = 1\nc = 3\n\n[layer]\nb = 2\n'
    )
    expect(gravarSettingsJogo(texto, [{ secao: 'untested', chave: 'd', valor: '4' }])).toBe(
      '[picture]\na = 1\n\n[layer]\nb = 2\n\n[untested]\nd = 4\n'
    )
    expect(gravarSettingsJogo(texto, [{ secao: null, chave: 'e', valor: '5' }])).toBe(
      'e = 5\n\n[picture]\na = 1\n\n[layer]\nb = 2\n'
    )
  })

  it('grava no arquivo sem anotação (AURA) sem mexer em mais nada', () => {
    const texto = amostra('aura.ini')
    const novo = gravarSettingsJogo(texto, [
      { secao: null, chave: 'upscaler', valor: 'dlss' },
      { secao: 'untested', chave: 'lod_scale', valor: '1' }
    ])
    expect(novo).toBe(
      texto.replace('upscaler = fsr', 'upscaler = dlss').replace('lod_scale = 0.5', 'lod_scale = 1')
    )
  })
})

describe('presets', () => {
  it('sugere pelo PC', () => {
    expect(presetRecomendado(6, 32)).toBe('desempenho')
    expect(presetRecomendado(12, 8)).toBe('desempenho')
    expect(presetRecomendado(8, 16)).toBe('equilibrado')
    expect(presetRecomendado(11.9, 32)).toBe('equilibrado')
    expect(presetRecomendado(12, 16)).toBe('qualidade')
    expect(presetRecomendado(null, 32)).toBe('equilibrado')
    expect(presetRecomendado(null, 8)).toBe('desempenho')
  })

  const larp = lerSettingsJogo(amostra('larpcity.ini'))
  const mapa = (m: { chave: string; valor: string }[]): Record<string, string> =>
    Object.fromEntries(m.map((x) => [x.chave, x.valor]))

  it('Desempenho: qualidades em low, texturas pela VRAM, upscaler e motion blur', () => {
    const m6 = mapa(mudancasPreset(larp, 'desempenho', 6))
    expect(m6['texture_detail']).toBe('2 levels down')
    expect(m6['directional_shadow_quality']).toBe('low')
    expect(m6['rt_local_shadows']).toBe('low')
    expect(m6['upscaler_mode']).toBe('performance')
    expect(m6['motion_blur']).toBe('off')
    // Só listas low..ultra: as on/off e as numéricas ficam.
    expect(m6['rt_dynamic_shadows']).toBeUndefined()
    expect(m6['gamma']).toBeUndefined()
    expect(mapa(mudancasPreset(larp, 'desempenho', 8))['texture_detail']).toBe('1 level down')
  })

  it('Equilibrado e Qualidade', () => {
    const eq = mapa(mudancasPreset(larp, 'equilibrado', 6))
    expect(eq['texture_detail']).toBe('1 level down')
    expect(eq['water_quality']).toBe('medium')
    expect(eq['upscaler_mode']).toBe('balanced')
    expect(eq['motion_blur']).toBeUndefined()
    expect(mapa(mudancasPreset(larp, 'equilibrado', 8))['texture_detail']).toBe('full')
    const q = mapa(mudancasPreset(larp, 'qualidade', 16))
    expect(q['water_quality']).toBe('high')
    expect(q['texture_detail']).toBe('full')
    expect(q['upscaler_mode']).toBe('quality')
  })

  it('não lista o que já está no valor e ignora chaves sem anotação', () => {
    const aura = anotarComReferencia(lerSettingsJogo(amostra('aura.ini')), referencia)
    const m = mudancasPreset(aura, 'desempenho', 6)
    // tree_quality já é low; texture_detail vai de "1 level down" para "2 levels down".
    expect(m.find((x) => x.chave === 'tree_quality')).toBeUndefined()
    expect(m.find((x) => x.chave === 'texture_detail')).toMatchObject({
      secao: 'picture',
      de: '1 level down',
      valor: '2 levels down'
    })
    expect(mudancasPreset(lerSettingsJogo('[x]\nwater_quality = high\n'), 'desempenho', 4)).toEqual(
      []
    )
  })
})
