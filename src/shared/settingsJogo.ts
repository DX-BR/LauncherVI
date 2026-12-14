/**
 * settings.ini do larp (`<data>\7952987A\settings.ini`): leitura das opções com as anotações que o
 * próprio larp escreve e gravação de só as linhas alteradas (PLANO_RECURSOS etapa 7).
 *
 * Cada opção anotada vem assim (o rótulo vai até o primeiro ". "):
 *
 *     ; Upscaler mode. Render size while DLSS, FSR or DittoSR upscales...
 *     ; Values: default, native, quality, balanced. Takes effect at once. LARP_UPSCALER_SCALE wins over it.
 *     upscaler_mode = default
 *
 * A lista de valores vai até o primeiro "." seguido de espaço (ou do fim): `0.5` e `+2.0` não cortam.
 * Itens especiais: `default (off)` (o valor padrão de fato), `0 to 30` (faixa) e `a folder's path`
 * (texto livre). Leitor próprio: o `CnfIni.cs` do AmericasLauncher é GPL-2.0-only, só a ideia veio dele.
 */

export interface FaixaValores {
  min: number
  max: number
}

/** Valores aceitos, tirados do comentário `; Values:`. */
export interface ValoresAceitos {
  /** Valores fixos, na ordem do arquivo (inclui `default` quando ele aparece). */
  lista: string[]
  /** Faixas numéricas (`0 to 30`). */
  faixas: FaixaValores[]
  /** Descrição de um valor livre (`a folder's path`); null se só a lista e as faixas valem. */
  livre: string | null
}

export interface OpcaoJogo {
  /** Seção do arquivo; null para as chaves antes da primeira seção. */
  secao: string | null
  chave: string
  /** Valor atual (sem comentário no fim da linha). */
  valor: string
  rotulo: string | null
  descricao: string | null
  valores: ValoresAceitos | null
  /** O que o `default` vale de fato, quando a anotação diz (`default (off)`). */
  padrao: string | null
  /** Só vale na próxima partida ("Takes effect at the next start"). */
  reinicio: boolean
  /** Variável de ambiente que passa por cima do arquivo (`LARP_UPSCALER wins over it`). */
  variavel: string | null
  /** De onde veio a anotação: do próprio arquivo, da referência embutida ou de lugar nenhum. */
  anotacao: 'arquivo' | 'referencia' | null
}

export interface SecaoJogo {
  nome: string | null
  /** Comentário logo acima do `[nome]`. */
  descricao: string | null
  opcoes: OpcaoJogo[]
}

/** Uma chave a gravar. */
export interface MudancaJogo {
  secao: string | null
  chave: string
  valor: string
}

const RE_SECAO = /^\s*\[([^\]]+)\]\s*$/
const RE_CHAVE = /^\s*([A-Za-z0-9_.-]+)\s*=(.*)$/

/** Valor sem o comentário do fim da linha (`;` ou `#`, como o larp lê). */
const semComentario = (bruto: string): string => bruto.replace(/[;#].*$/, '').trim()

const RE_FAIXA = /^(-?\d+(?:\.\d+)?) to (-?\d+(?:\.\d+)?)$/

/** Lê o comentário de uma opção (linhas sem o `;`). */
function lerAnotacao(
  linhas: string[]
): Pick<OpcaoJogo, 'rotulo' | 'descricao' | 'valores' | 'padrao' | 'reinicio' | 'variavel'> | null {
  const i = linhas.findIndex((l) => l.startsWith('Values:'))
  if (i < 0) return null
  const cabeca = linhas.slice(0, i).join(' ').trim()
  const resto = linhas.slice(i).join(' ').slice('Values:'.length).trim()

  const corte = /\.(?:\s|$)/.exec(resto)
  const textoLista = corte ? resto.slice(0, corte.index) : resto
  const notas = corte ? resto.slice(corte.index + 1).trim() : ''

  const valores: ValoresAceitos = { lista: [], faixas: [], livre: null }
  let padrao: string | null = null
  for (const bruto of textoLista.split(',')) {
    const item = bruto.trim()
    if (!item) continue
    const p = /^default \((.+)\)$/.exec(item)
    const f = RE_FAIXA.exec(item)
    if (p) {
      valores.lista.push('default')
      padrao = p[1] ?? null
    } else if (f) valores.faixas.push({ min: Number(f[1]), max: Number(f[2]) })
    else if (/^an? /.test(item)) valores.livre = item
    else valores.lista.push(item)
  }

  const ponto = cabeca.indexOf('. ')
  const rotulo = (ponto >= 0 ? cabeca.slice(0, ponto) : cabeca.replace(/\.$/, '')) || null
  const descricao = ponto >= 0 ? cabeca.slice(ponto + 2).trim() || null : null
  return {
    rotulo,
    descricao,
    valores,
    padrao,
    reinicio: /at the next start/i.test(notas),
    variavel: /\b(LARP_[A-Z0-9_]+) wins\b/.exec(notas)?.[1] ?? null
  }
}

/** Lê as seções e opções do texto (com ou sem as anotações do larp). */
export function lerSettingsJogo(texto: string): SecaoJogo[] {
  const secoes: SecaoJogo[] = [{ nome: null, descricao: null, opcoes: [] }]
  let comentario: string[] = []
  for (const linha of texto.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const t = linha.trim()
    if (t === '') {
      comentario = []
      continue
    }
    if (t.startsWith(';') || t.startsWith('#')) {
      comentario.push(t.replace(/^[;#]\s?/, ''))
      continue
    }
    const s = RE_SECAO.exec(t)
    if (s) {
      secoes.push({
        nome: (s[1] ?? '').trim(),
        descricao: comentario.join(' ').trim() || null,
        opcoes: []
      })
      comentario = []
      continue
    }
    const c = RE_CHAVE.exec(linha)
    if (c) {
      const atual = secoes[secoes.length - 1]!
      const anot = lerAnotacao(comentario)
      atual.opcoes.push({
        secao: atual.nome,
        chave: c[1]!,
        valor: semComentario(c[2] ?? ''),
        rotulo: anot?.rotulo ?? null,
        descricao: anot?.descricao ?? null,
        valores: anot?.valores ?? null,
        padrao: anot?.padrao ?? null,
        reinicio: anot?.reinicio ?? false,
        variavel: anot?.variavel ?? null,
        anotacao: anot ? 'arquivo' : null
      })
    }
    comentario = []
  }
  return secoes.filter((s) => s.nome !== null || s.opcoes.length > 0)
}

/**
 * Completa as opções sem anotação com as da referência (mesma chave, em qualquer seção). Arquivos
 * escritos à mão (AURA, DILIH) só têm `chave = valor`.
 */
export function anotarComReferencia(secoes: SecaoJogo[], referencia: SecaoJogo[]): SecaoJogo[] {
  const ref = new Map<string, OpcaoJogo>()
  for (const s of referencia)
    for (const o of s.opcoes) if (o.anotacao && !ref.has(o.chave)) ref.set(o.chave, o)
  return secoes.map((s) => ({
    ...s,
    opcoes: s.opcoes.map((o) => {
      const r = o.anotacao ? undefined : ref.get(o.chave)
      if (!r) return o
      return {
        ...o,
        rotulo: r.rotulo,
        descricao: r.descricao,
        valores: r.valores,
        padrao: r.padrao,
        reinicio: r.reinicio,
        variavel: r.variavel,
        anotacao: 'referencia' as const
      }
    })
  }))
}

/** Valor que não estraga a linha: sem quebra, sem `;`/`#` (viram comentário) e sem espaço nas pontas. */
export const valorGravavel = (valor: string): boolean =>
  !/[\r\n;#]/.test(valor) && valor === valor.trim()

/** O valor está entre os aceitos pela anotação (sem anotação, só precisa ser gravável). */
export function valorAceito(opcao: Pick<OpcaoJogo, 'valores'>, valor: string): boolean {
  if (!valorGravavel(valor)) return false
  const v = opcao.valores
  if (!v) return true
  if (v.lista.some((x) => x.toLowerCase() === valor.toLowerCase())) return true
  if (v.faixas.length && /^-?\d+(\.\d+)?$/.test(valor)) {
    const n = Number(valor)
    if (v.faixas.some((f) => n >= f.min && n <= f.max)) return true
  }
  return v.livre !== null && valor !== ''
}

const mesmaSecao = (a: string | null, b: string | null): boolean =>
  (a ?? '').toLowerCase() === (b ?? '').toLowerCase()

const escapar = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Grava as mudanças trocando só o valor de cada linha `chave = valor` (espaços em volta do `=` e
 * comentário do fim da linha ficam). Comentários, ordem, chaves desconhecidas, BOM e o fim de
 * linha (LF ou CRLF) ficam como estão. Chave que não existe na seção entra no fim dela (e a seção
 * no fim do arquivo, se faltar).
 */
export function gravarSettingsJogo(texto: string, mudancas: readonly MudancaJogo[]): string {
  const bom = texto.startsWith('\uFEFF') ? '\uFEFF' : ''
  const corpo = bom ? texto.slice(1) : texto
  const eol = corpo.includes('\r\n') ? '\r\n' : '\n'
  const linhas = corpo.split(/\r?\n/)

  for (const m of mudancas) {
    const re = new RegExp(
      `^(\\s*${escapar(m.chave)}\\s*=[ \\t]*)([^;#]*?)([ \\t]*(?:[;#].*)?)$`,
      'i'
    )
    let secao: string | null = null
    /** Última linha não vazia da seção da mudança (onde entra a chave nova). */
    let fimSecao = -1
    let feito = false
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i]!
      const s = RE_SECAO.exec(l)
      if (s) {
        secao = (s[1] ?? '').trim()
        continue
      }
      if (!mesmaSecao(secao, m.secao)) continue
      if (l.trim() !== '' && !l.trim().startsWith(';') && !l.trim().startsWith('#')) fimSecao = i
      const r = re.exec(l)
      if (r) {
        linhas[i] = `${r[1]}${m.valor}${r[3] ?? ''}`
        feito = true
        break
      }
    }
    if (feito) continue
    const nova = `${m.chave} = ${m.valor}`
    if (fimSecao >= 0) linhas.splice(fimSecao + 1, 0, nova)
    else if (m.secao === null) {
      const primeira = linhas.findIndex((l) => RE_SECAO.test(l))
      linhas.splice(primeira < 0 ? 0 : primeira, 0, ...(primeira < 0 ? [nova] : [nova, '']))
    } else {
      // Seção que falta (ou vazia): no fim do arquivo, mantendo a linha vazia final.
      const temFinal = linhas.length > 0 && linhas[linhas.length - 1] === ''
      if (temFinal) linhas.pop()
      const existe = linhas.findIndex((l) =>
        mesmaSecao(RE_SECAO.exec(l)?.[1]?.trim() ?? '\0', m.secao)
      )
      if (existe >= 0) linhas.splice(existe + 1, 0, nova)
      else {
        if (linhas.length && linhas[linhas.length - 1] !== '') linhas.push('')
        linhas.push(`[${m.secao}]`, nova)
      }
      if (temFinal) linhas.push('')
    }
  }
  return bom + linhas.join(eol)
}

// ---- presets (etapa 7.3) ----

export const PRESETS_JOGO = ['desempenho', 'equilibrado', 'qualidade'] as const
export type PresetJogo = (typeof PRESETS_JOGO)[number]

/**
 * Preset sugerido para o PC: VRAM abaixo de 8 GB ou RAM abaixo de 16 GB → Desempenho; até 11 GB de
 * VRAM → Equilibrado; 12 GB ou mais → Qualidade. Sem VRAM conhecida, só a RAM decide (no máximo
 * Equilibrado).
 */
export function presetRecomendado(vramGb: number | null, ramGb: number): PresetJogo {
  if (ramGb < 16 || (vramGb !== null && vramGb < 8)) return 'desempenho'
  if (vramGb === null || vramGb < 12) return 'equilibrado'
  return 'qualidade'
}

const NIVEIS = ['low', 'medium', 'high', 'ultra']
const NIVEL_PRESET: Record<PresetJogo, string> = {
  desempenho: 'low',
  equilibrado: 'medium',
  qualidade: 'high'
}

/** Valor que o preset quer para a opção; null se o preset não mexe nela. */
function alvoPreset(o: OpcaoJogo, preset: PresetJogo, vramGb: number | null): string | null {
  const lista = o.valores?.lista.map((v) => v.toLowerCase()) ?? []
  if (NIVEIS.every((n) => lista.includes(n))) return NIVEL_PRESET[preset]
  switch (o.chave) {
    case 'texture_detail':
      // Kozaku: texturas "2 levels down" até 6 GB de VRAM.
      if (preset === 'desempenho')
        return vramGb !== null && vramGb <= 6 ? '2 levels down' : '1 level down'
      if (preset === 'equilibrado') return vramGb !== null && vramGb >= 8 ? 'full' : '1 level down'
      return 'full'
    case 'upscaler_mode':
      return { desempenho: 'performance', equilibrado: 'balanced', qualidade: 'quality' }[preset]
    case 'motion_blur':
      return preset === 'desempenho' ? 'off' : null
    default:
      return null
  }
}

export interface MudancaPreset extends MudancaJogo {
  /** Valor atual. */
  de: string
  rotulo: string | null
}

/**
 * O que o preset muda: só chaves que o arquivo tem, com anotação, e com um valor que a lista
 * delas aceita. Qualidades (as listas low/medium/high/ultra) vão para low, medium ou high.
 */
export function mudancasPreset(
  secoes: SecaoJogo[],
  preset: PresetJogo,
  vramGb: number | null
): MudancaPreset[] {
  const r: MudancaPreset[] = []
  for (const s of secoes)
    for (const o of s.opcoes) {
      if (!o.valores) continue
      const alvo = alvoPreset(o, preset, vramGb)
      if (alvo === null || !valorAceito(o, alvo)) continue
      if (o.valor.toLowerCase() === alvo.toLowerCase()) continue
      r.push({ secao: o.secao, chave: o.chave, valor: alvo, de: o.valor, rotulo: o.rotulo })
    }
  return r
}

// ---- o que vai entre o main e a tela ----

export interface InfoConfigJogo {
  /** settings.ini da instalação atual. */
  caminho: string
  /** O arquivo ainda não existe (o larp cria na primeira partida). */
  existe: boolean
  secoes: SecaoJogo[]
  /** O jogo está aberto: as mudanças esperam ele fechar. */
  jogando: boolean
  /** Mudanças guardadas enquanto o jogo está aberto. */
  pendentes: MudancaJogo[]
  /** Backup feito antes do último preset (para desfazer); null se não há. */
  backup: { quando: string; preset: PresetJogo | null } | null
}

export type ResultadoConfigJogo =
  { ok: true; adiado: boolean; info: InfoConfigJogo | null } | { ok: false; erro: string }
