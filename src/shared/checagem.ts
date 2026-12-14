// Checagem do PC (A3 do relatório): a leitura vem do main; aqui ela vira a lista de itens com
// estado e, quando é seguro, a correção. Os textos ficam fora (TEXTOS_CHECAGEM_PT e os do i18n).

export type EstadoItem = 'ok' | 'aviso' | 'ruim' | 'info'

/** Correções que o launcher sabe fazer. As de administrador vão juntas num só pedido do UAC. */
export const CORRECOES = ['energia', 'gameBar', 'gpuExe', 'paginacao', 'hags'] as const
export type IdCorrecao = (typeof CORRECOES)[number]

export const CORRECAO_ADMIN: Record<IdCorrecao, boolean> = {
  energia: false,
  gameBar: false,
  gpuExe: false,
  paginacao: true,
  hags: true
}
/** Só vale depois de reiniciar o Windows. */
export const CORRECAO_REINICIO: Record<IdCorrecao, boolean> = {
  energia: false,
  gameBar: false,
  gpuExe: false,
  paginacao: true,
  hags: true
}

export interface Correcao {
  id: IdCorrecao
  admin: boolean
  reinicio: boolean
  /** O que a correção faz, dito antes de clicar. */
  descricao: string
}

export interface ItemChecagem {
  /** Ex.: "paginacao", "disco:D:". */
  id: string
  estado: EstadoItem
  titulo: string
  detalhe: string
  correcao?: Correcao
  /** Já corrigido nesta sessão; falta reiniciar o Windows. */
  reiniciar?: boolean
}

export interface ArquivoPaginacao {
  caminho: string
  /** null: sem tamanho (gerenciado pelo Windows naquele disco). */
  minMb: number | null
  maxMb: number | null
}

export type UsoDisco = 'jogo' | 'projetos'

export interface DiscoLido {
  /** Ex.: "D:". */
  unidade: string
  usos: UsoDisco[]
  tipo: 'ssd' | 'hd' | null
  livreGb: number | null
}

/** O que o main leu do PC (só leitura). */
export interface LeituraPc {
  feitaEm: string
  ramGb: number
  paginacao: {
    arquivos: ArquivoPaginacao[]
    /** Limite de memória (RAM + paginação) agora, em GB. */
    limiteGb: number | null
    /** Maior espaço livre entre os discos onde a paginação pode crescer. */
    livreGb: number | null
  }
  /** HwSchMode: 2 ligado, 1 desligado, null sem valor (padrão do Windows). */
  hags: number | null
  placas: number
  exes: { total: number; semPreferencia: string[] }
  gameBarGravando: boolean
  energia: { guid: string | null; nome: string | null }
  nucleos: number | null
  threads: number | null
  /** Nomes de exibição das sobreposições e remapeadores abertos. */
  overlays: string[]
  driver: { nome: string; versao: string | null; data: string | null } | null
  discos: DiscoLido[]
  ram: { mts: number | null; configuradaMts: number | null }
  /** Correções aplicadas nesta sessão que esperam o Windows reiniciar. */
  reiniciar: IdCorrecao[]
}

export interface ResultadoCorrecao {
  ok: boolean
  mensagem: string
  leitura: LeituraPc
}

// ---------------------------------------------------------------- leitura (funções puras)

/**
 * Entradas do `PagingFiles` (REG_MULTI_SZ): "C:\pagefile.sys 1024 4096", "?:\pagefile.sys" (todos os
 * discos, gerenciada) ou só o caminho. O caminho pode ter espaços; os tamanhos são os 2 números do fim.
 */
export function lerPagingFiles(linhas: readonly string[]): ArquivoPaginacao[] {
  const arquivos: ArquivoPaginacao[] = []
  for (const bruta of linhas) {
    const linha = bruta.trim()
    if (!linha) continue
    const m = /^(.+?)(?:\s+(\d+)\s+(\d+))?$/.exec(linha)
    if (!m) continue
    arquivos.push({
      caminho: m[1]!,
      minMb: m[2] === undefined ? null : Number(m[2]),
      maxMb: m[3] === undefined ? null : Number(m[3])
    })
  }
  return arquivos
}

const gerenciado = (a: ArquivoPaginacao): boolean =>
  a.caminho.startsWith('?:') || a.maxMb === null || (a.minMb === 0 && a.maxMb === 0)

export type TipoPaginacao = 'nenhuma' | 'sistema' | 'fixa'

export function tipoPaginacao(arquivos: readonly ArquivoPaginacao[]): TipoPaginacao {
  if (!arquivos.length) return 'nenhuma'
  return arquivos.some(gerenciado) ? 'sistema' : 'fixa'
}

/** Soma dos tamanhos máximos (MB) dos arquivos de tamanho fixo. */
export function paginacaoFixaMb(arquivos: readonly ArquivoPaginacao[]): number {
  return arquivos.filter((a) => !gerenciado(a)).reduce((t, a) => t + (a.maxMb ?? 0), 0)
}

/** Unidades ("C:") onde a paginação gerenciada pode crescer ("?:" é a do sistema). */
export function unidadesPaginacao(
  arquivos: readonly ArquivoPaginacao[],
  unidadeSistema: string
): string[] {
  const unidades = arquivos
    .filter(gerenciado)
    .map((a) => (a.caminho.startsWith('?:') ? unidadeSistema : a.caminho.slice(0, 2)))
    .map((u) => u.toUpperCase())
  return [...new Set(unidades)]
}

const PLANOS = {
  alto: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
  maximo: 'e9a42b02-d5df-448d-aa00-03f14749eb61',
  equilibrado: '381b4222-f694-41f0-9685-ff5bb260df2e',
  economia: 'a1841308-3541-4fab-bc81-f71556f20b4a'
} as const

/** Saída do `powercfg /getactivescheme` (texto no idioma do Windows): GUID e nome. */
export function lerPlanoEnergia(saida: string): { guid: string | null; nome: string | null } {
  const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*(?:\((.*)\))?/i.exec(
    saida
  )
  return { guid: m?.[1]?.toLowerCase() ?? null, nome: m?.[2]?.trim() || null }
}

/** Valor de `UserGpuPreferences` já pede a placa de alto desempenho. */
export function temGpuAlta(valor: string | null | undefined): boolean {
  return /(^|;)\s*GpuPreference=2\s*(;|$)/i.test(valor ?? '')
}

/** Valor com `GpuPreference=2;`, mantendo as outras opções que já estavam lá. */
export function comGpuAlta(valor: string | null | undefined): string {
  const atual = (valor ?? '').trim()
  if (/(^|;)\s*GpuPreference=\d+/i.test(atual))
    return atual.replace(/((?:^|;)\s*GpuPreference=)\d+/i, '$12')
  return `${atual && !atual.endsWith(';') ? `${atual};` : atual}GpuPreference=2;`
}

/** Processos (sem ".exe", minúsculas) que se metem no jogo e o nome que aparece na tela. */
export const OVERLAYS: Record<string, string> = {
  rtss: 'RivaTuner Statistics Server',
  msiafterburner: 'MSI Afterburner',
  overwolf: 'Overwolf',
  medal: 'Medal',
  'nvidia overlay': 'NVIDIA Overlay',
  fpsmonitor: 'FPS Monitor',
  ds4windows: 'DS4Windows',
  x360ce: 'x360ce',
  rewasd: 'reWASD',
  rewasdengine: 'reWASD',
  joytokey: 'JoyToKey',
  antimicrox: 'AntiMicroX',
  dsx: 'DSX (DualSenseX)',
  xoutput: 'XOutput'
}

export function overlaysAbertos(processos: readonly string[]): string[] {
  const nomes = processos
    .map((p) => OVERLAYS[p.toLowerCase().replace(/\.exe$/, '')])
    .filter((n): n is string => !!n)
  return [...new Set(nomes)].sort()
}

// ---------------------------------------------------------------- avaliação

/** Limite de memória (RAM + paginação) que o Kozaku pede para não faltar memória. */
export const LIMITE_RECOMENDADO_GB = 36
/** Com menos livre que isso, a paginação gerenciada não tem como crescer (os error 1455). */
export const LIVRE_PAGINACAO_GB = 20
export const LIVRE_AVISO_GB = 20
export const LIVRE_RUIM_GB = 5
export const DRIVER_VELHO_DIAS = 180

export interface TextosChecagem {
  gb(n: number): string
  data(iso: string): string
  lista(itens: string[]): string
  reiniciar: string
  paginacao: {
    titulo: string
    nenhuma(limite: string): string
    fixaPouca(total: string, limite: string, recomendado: string): string
    fixa(total: string, limite: string): string
    semEspaco(livre: string): string
    sistema(limite: string): string
    correcao: string
  }
  hags: {
    titulo: string
    ligado: string
    desligado: string
    padrao: string
    correcao: string
  }
  gpuExe: {
    titulo: string
    umaPlaca: string
    semProjetos: string
    ok(n: number): string
    faltam(n: number, total: number): string
    correcao: string
  }
  gameBar: { titulo: string; gravando: string; ok: string; correcao: string }
  energia: {
    titulo: string
    alto(nome: string): string
    equilibrado(nome: string): string
    economia(nome: string): string
    outro(nome: string): string
    desconhecido: string
    correcao: string
  }
  overlays: { titulo: string; nenhum: string; abertos(lista: string): string }
  driver: {
    titulo: string
    desconhecido: string
    semData(nome: string, versao: string): string
    velho(nome: string, data: string): string
    ok(nome: string, data: string): string
  }
  disco: {
    titulo(unidade: string, usos: string): string
    uso: Record<UsoDisco, string>
    ssd: string
    hd: string
    tipoDesconhecido: string
    livre(gb: string): string
    pouco(gb: string): string
    quase(gb: string): string
  }
  smt: {
    titulo: string
    ligado(nucleos: number, threads: number): string
    desligado(nucleos: number): string
    desconhecido: string
  }
  ram: {
    titulo: string
    abaixo(configurada: number, pente: number): string
    ok(configurada: number): string
    desconhecido: string
  }
  rebar: { titulo: string; detalhe: string }
}

const umaCasa = (n: number): number => Math.round(n * 10) / 10

export const TEXTOS_CHECAGEM_PT: TextosChecagem = {
  gb: (n) => `${String(umaCasa(n)).replace('.', ',')} GB`,
  data: (iso) => iso.split('-').reverse().join('/'),
  lista: (itens) =>
    itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`,
  reiniciar: 'Corrigido: reinicie o Windows para valer.',
  paginacao: {
    titulo: 'Arquivo de paginação',
    nenhuma: (l) =>
      `Desligado: sem ele o jogo fecha por falta de memória (os error 1455). Limite de memória hoje: ${l}.`,
    fixaPouca: (t, l, r) =>
      `Tamanho fixo (${t}). O limite de memória fica em ${l}, abaixo dos ${r} recomendados: o jogo pode fechar por falta de memória (os error 1455).`,
    fixa: (t, l) => `Tamanho fixo (${t}); limite de memória de ${l}.`,
    semEspaco: (l) =>
      `Gerenciado pelo Windows, mas o disco dele tem só ${l} livres: sem espaço para crescer, o jogo pode fechar por falta de memória (os error 1455). Libere espaço nesse disco.`,
    sistema: (l) => `Gerenciado pelo Windows; limite de memória hoje: ${l}.`,
    correcao: 'Deixar o Windows gerenciar o tamanho da paginação em todos os discos.'
  },
  hags: {
    titulo: 'Agendamento de GPU acelerado por hardware (HAGS)',
    ligado: 'Ligado.',
    desligado: 'Desligado.',
    padrao: 'No padrão do Windows (decidido pela placa e pelo driver).',
    correcao: 'Ligar o HAGS.'
  },
  gpuExe: {
    titulo: 'Placa de vídeo usada pelos projetos',
    umaPlaca: 'Só uma placa de vídeo no PC: não há o que escolher.',
    semProjetos: 'Nenhum projeto instalado ainda.',
    ok: (n) => `Os ${n} programas dos projetos usam a placa de alto desempenho.`,
    faltam: (n, total) =>
      `${n} de ${total} programas dos projetos podem rodar na placa integrada, onde o jogo trava (0x887A0004).`,
    correcao:
      'Marcar os programas dos projetos instalados e o jogo para a placa de alto desempenho (como em Configurações > Vídeo > Gráficos do Windows).'
  },
  gameBar: {
    titulo: 'Gravação da Xbox Game Bar',
    gravando: 'Ligada: a Game Bar fica pronta para gravar o jogo, o que pesa na placa e no disco.',
    ok: 'Desligada.',
    correcao: 'Desligar a gravação de jogos da Game Bar.'
  },
  energia: {
    titulo: 'Plano de energia',
    alto: (n) => `${n}.`,
    equilibrado: (n) => `${n}: o processador pode ficar em frequência baixa durante o jogo.`,
    economia: (n) => `${n}: o processador e a placa ficam limitados.`,
    outro: (n) => `${n} (plano personalizado).`,
    desconhecido: 'Não deu para ler o plano ativo.',
    correcao: 'Ativar o plano Alto desempenho do Windows.'
  },
  overlays: {
    titulo: 'Sobreposições e remapeadores de controle',
    nenhum: 'Nenhum aberto.',
    abertos: (l) =>
      `Abertos: ${l}. Eles se injetam no jogo e podem travá-lo ou derrubá-lo; feche antes de jogar.`
  },
  driver: {
    titulo: 'Driver da placa de vídeo',
    desconhecido: 'Não deu para ler o driver.',
    semData: (n, v) => `${n} · versão ${v}.`,
    velho: (n, d) =>
      `${n}: driver de ${d}, com mais de 6 meses. Atualize pelo app da placa (NVIDIA App, AMD Adrenalin ou Intel Graphics).`,
    ok: (n, d) => `${n}: driver de ${d}.`
  },
  disco: {
    titulo: (u, usos) => `Disco ${u} (${usos})`,
    uso: { jogo: 'jogo', projetos: 'projetos' },
    ssd: 'SSD',
    hd: 'HD: o jogo carrega devagar e engasga ao andar pelo mapa. Prefira um SSD',
    tipoDesconhecido: 'Tipo não identificado',
    livre: (g) => `${g} livres.`,
    pouco: (g) => `só ${g} livres: atualizações e o cache de shaders precisam de espaço.`,
    quase: (g) => `quase cheio (${g} livres): libere espaço antes de instalar ou atualizar.`
  },
  smt: {
    titulo: 'SMT / Hyper-Threading',
    ligado: (n, t) => `${n} núcleos e ${t} threads.`,
    desligado: (n) =>
      `${n} núcleos e ${n} threads: o SMT/Hyper-Threading está desligado ou o processador não tem. Se tiver, ligue na BIOS.`,
    desconhecido: 'Não deu para ler o processador.'
  },
  ram: {
    titulo: 'Velocidade da RAM',
    abaixo: (c, p) =>
      `A ${c} MT/s, abaixo dos ${p} MT/s que o pente aceita. Ligue o XMP (Intel) ou o EXPO (AMD) na BIOS.`,
    ok: (c) =>
      `A ${c} MT/s. Se o pente for mais rápido, ligue o XMP (Intel) ou o EXPO (AMD) na BIOS.`,
    desconhecido: 'Não deu para ler a velocidade.'
  },
  rebar: {
    titulo: 'Resizable BAR',
    detalhe:
      'Não dá para conferir daqui. Se a placa-mãe e a placa de vídeo aceitarem, ligue "Above 4G Decoding" e "Re-Size BAR Support" na BIOS.'
  }
}

function correcao(id: IdCorrecao, descricao: string): Correcao {
  return { id, admin: CORRECAO_ADMIN[id], reinicio: CORRECAO_REINICIO[id], descricao }
}

function diasDesde(iso: string, agora: Date): number {
  return (agora.getTime() - Date.parse(`${iso}T00:00:00`)) / 86_400_000
}

/** Transforma a leitura nos itens da checagem, na ordem em que aparecem na tela. */
export function avaliarPc(
  l: LeituraPc,
  t: TextosChecagem = TEXTOS_CHECAGEM_PT,
  agora: Date = new Date()
): ItemChecagem[] {
  const itens: ItemChecagem[] = []
  const gb = (n: number | null): string => (n === null ? '?' : t.gb(n))

  // Paginação
  {
    const p = l.paginacao
    const tipo = tipoPaginacao(p.arquivos)
    const corr = correcao('paginacao', t.paginacao.correcao)
    let item: Omit<ItemChecagem, 'id' | 'titulo'>
    if (tipo === 'nenhuma') {
      item = { estado: 'ruim', detalhe: t.paginacao.nenhuma(gb(p.limiteGb)), correcao: corr }
    } else if (tipo === 'fixa') {
      const total = t.gb(paginacaoFixaMb(p.arquivos) / 1024)
      const limite = p.limiteGb ?? l.ramGb + paginacaoFixaMb(p.arquivos) / 1024
      item =
        limite < LIMITE_RECOMENDADO_GB
          ? {
              estado: 'ruim',
              detalhe: t.paginacao.fixaPouca(total, t.gb(limite), t.gb(LIMITE_RECOMENDADO_GB)),
              correcao: corr
            }
          : { estado: 'ok', detalhe: t.paginacao.fixa(total, t.gb(limite)) }
    } else if (p.livreGb !== null && p.livreGb < LIVRE_PAGINACAO_GB) {
      item = { estado: 'aviso', detalhe: t.paginacao.semEspaco(t.gb(p.livreGb)) }
    } else {
      item = { estado: 'ok', detalhe: t.paginacao.sistema(gb(p.limiteGb)) }
    }
    itens.push({ id: 'paginacao', titulo: t.paginacao.titulo, ...item })
  }

  // Discos do jogo e dos projetos
  for (const d of l.discos) {
    const usos = t.lista(d.usos.map((u) => t.disco.uso[u]))
    let estado: EstadoItem = d.tipo === null ? 'info' : 'ok'
    const partes: string[] = [
      d.tipo === 'ssd' ? t.disco.ssd : d.tipo === 'hd' ? t.disco.hd : t.disco.tipoDesconhecido
    ]
    if (d.tipo === 'hd') estado = 'aviso'
    if (d.livreGb !== null) {
      if (d.livreGb < LIVRE_RUIM_GB) {
        estado = 'ruim'
        partes.push(t.disco.quase(t.gb(d.livreGb)))
      } else if (d.livreGb < LIVRE_AVISO_GB) {
        estado = 'aviso'
        partes.push(t.disco.pouco(t.gb(d.livreGb)))
      } else partes.push(t.disco.livre(t.gb(d.livreGb)))
    }
    itens.push({
      id: `disco:${d.unidade}`,
      estado,
      titulo: t.disco.titulo(d.unidade, usos),
      detalhe: partes.join(' · ')
    })
  }

  // HAGS
  {
    const corr = correcao('hags', t.hags.correcao)
    itens.push({
      id: 'hags',
      titulo: t.hags.titulo,
      ...(l.hags === 2
        ? { estado: 'ok', detalhe: t.hags.ligado }
        : l.hags === null
          ? { estado: 'info', detalhe: t.hags.padrao, correcao: corr }
          : { estado: 'aviso', detalhe: t.hags.desligado, correcao: corr })
    })
  }

  // GPU dos exes (notebook com duas placas)
  {
    const { total, semPreferencia } = l.exes
    itens.push({
      id: 'gpuExe',
      titulo: t.gpuExe.titulo,
      ...(l.placas < 2
        ? { estado: 'ok', detalhe: t.gpuExe.umaPlaca }
        : total === 0
          ? { estado: 'info', detalhe: t.gpuExe.semProjetos }
          : semPreferencia.length === 0
            ? { estado: 'ok', detalhe: t.gpuExe.ok(total) }
            : {
                estado: 'aviso',
                detalhe: t.gpuExe.faltam(semPreferencia.length, total),
                correcao: correcao('gpuExe', t.gpuExe.correcao)
              })
    })
  }

  // Game Bar
  itens.push({
    id: 'gameBar',
    titulo: t.gameBar.titulo,
    ...(l.gameBarGravando
      ? {
          estado: 'aviso',
          detalhe: t.gameBar.gravando,
          correcao: correcao('gameBar', t.gameBar.correcao)
        }
      : { estado: 'ok', detalhe: t.gameBar.ok })
  })

  // Plano de energia
  {
    const { guid, nome } = l.energia
    const n = nome ?? guid ?? ''
    const corr = correcao('energia', t.energia.correcao)
    itens.push({
      id: 'energia',
      titulo: t.energia.titulo,
      ...(!guid
        ? { estado: 'info', detalhe: t.energia.desconhecido }
        : guid === PLANOS.alto || guid === PLANOS.maximo
          ? { estado: 'ok', detalhe: t.energia.alto(n) }
          : guid === PLANOS.equilibrado
            ? { estado: 'aviso', detalhe: t.energia.equilibrado(n), correcao: corr }
            : guid === PLANOS.economia
              ? { estado: 'ruim', detalhe: t.energia.economia(n), correcao: corr }
              : { estado: 'info', detalhe: t.energia.outro(n), correcao: corr })
    })
  }

  // Sobreposições e remapeadores
  itens.push({
    id: 'overlays',
    titulo: t.overlays.titulo,
    ...(l.overlays.length
      ? { estado: 'aviso', detalhe: t.overlays.abertos(t.lista(l.overlays)) }
      : { estado: 'ok', detalhe: t.overlays.nenhum })
  })

  // Driver
  {
    const d = l.driver
    itens.push({
      id: 'driver',
      titulo: t.driver.titulo,
      ...(!d
        ? { estado: 'info', detalhe: t.driver.desconhecido }
        : !d.data
          ? { estado: 'info', detalhe: t.driver.semData(d.nome, d.versao ?? '?') }
          : diasDesde(d.data, agora) > DRIVER_VELHO_DIAS
            ? { estado: 'aviso', detalhe: t.driver.velho(d.nome, t.data(d.data)) }
            : { estado: 'ok', detalhe: t.driver.ok(d.nome, t.data(d.data)) })
    })
  }

  // SMT
  itens.push({
    id: 'smt',
    titulo: t.smt.titulo,
    ...(!l.nucleos || !l.threads
      ? { estado: 'info', detalhe: t.smt.desconhecido }
      : l.threads > l.nucleos
        ? { estado: 'ok', detalhe: t.smt.ligado(l.nucleos, l.threads) }
        : { estado: 'info', detalhe: t.smt.desligado(l.nucleos) })
  })

  // Velocidade da RAM (XMP/EXPO)
  {
    const { mts, configuradaMts: c } = l.ram
    itens.push({
      id: 'ram',
      titulo: t.ram.titulo,
      ...(!c
        ? { estado: 'info', detalhe: t.ram.desconhecido }
        : mts && c < mts
          ? { estado: 'aviso', detalhe: t.ram.abaixo(c, mts) }
          : { estado: 'info', detalhe: t.ram.ok(c) })
    })
  }

  itens.push({ id: 'rebar', estado: 'info', titulo: t.rebar.titulo, detalhe: t.rebar.detalhe })

  // Já corrigido nesta sessão, falta reiniciar: a leitura do registro já mostra o valor novo.
  for (const item of itens) {
    const id = item.id as IdCorrecao
    if (l.reiniciar.includes(id)) item.reiniciar = true
  }
  return itens
}

/** Quantos itens estão ruins (o atalho na página do projeto aparece quando há algum). */
export function contarRuins(itens: readonly ItemChecagem[]): number {
  return itens.filter((i) => i.estado === 'ruim').length
}
