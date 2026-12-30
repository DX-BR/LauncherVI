import type { Adaptador } from '@shared/catalog'
import type { Gpu } from '@shared/hardware'
import type { Instalacao } from '@shared/instalacoes'
import type { AjudaCrash, Diagnostico } from '@shared/jogo'

/** O Windows devolve o código como DWORD; os READMEs mostram com sinal (-2005270523). */
export function codigoComSinal(codigo: number): number {
  return codigo | 0
}

export function codigoHex(codigo: number): string {
  return `0x${(codigo >>> 0).toString(16).toUpperCase().padStart(8, '0')}`
}

export interface ContextoDiagnostico {
  adaptador: Adaptador
  gpu: Gpu | null
  /** O projeto tem o "Ajuste NVIDIA" no LauncherVI. */
  temAjusteNvidia: boolean
  /** Fim do crashes.log do jogo, quando ele foi escrito nesta sessão. */
  crashLog?: string
  /** Fim da saída do processo. */
  saida?: string
}

// Códigos citados nos READMEs (LarpCity, Delusion, Clancy, VODKA).
export const CODIGOS = {
  deviceRemoved: -2005270523, // 0x887A0005 DXGI_ERROR_DEVICE_REMOVED
  deviceHung: -2005270522, // 0x887A0006 DXGI_ERROR_DEVICE_HUNG
  unsupported: -2005270524, // 0x887A0004 DXGI_ERROR_UNSUPPORTED
  accessViolation: -1073741819, // 0xC0000005
  stackBuffer: -1073740791, // 0xC0000409 (fail fast: WaterTarget sem cópia)
  dllNotFound: -1073741515, // 0xC0000135
  breakpoint: -2147483645, // 0x80000003 (assert do jogo)
  travado: -805306369, // 0xCFFFFFFF (processo travado encerrado pelo watchdog do jogo ou pelo Windows)
  gpuNaoSuportada: 78 // VODKA
} as const

const usaOptionsIni = (a: Adaptador): boolean =>
  a === 'larpcity' ||
  a === 'delusion' ||
  a === 'bandaid' ||
  a === 'neo' ||
  a === 'stivenlvdk' ||
  a === 'gimzzylarp'

/** Núcleo de cada projeto (o programa que carrega o jogo); nos outros é o `bin\larp.exe`. */
const NUCLEO: Partial<Record<Adaptador, string>> = {
  victorybogdy: 'victory-amd.exe',
  victorysuspect: 'suspect-classic.exe / victory-suspect.exe',
  stivenlvdk: 'bin\\lvdknvidia.exe',
  'larp-more-better': 'larp.exe',
  pinga: 'PINGA\\engine\\amd\\larp.exe'
}

function corrigirGpuErrada(ctx: ContextoDiagnostico): string[] {
  const exe = NUCLEO[ctx.adaptador] ?? 'bin\\larp.exe'
  const c = [
    `No Windows, abra Configurações > Sistema > Tela > Elementos gráficos e coloque o ${exe} da instalação em "Alto desempenho" (corrige notebooks e PCs com vídeo integrado).`
  ]
  if (ctx.adaptador === 'delusion')
    c.unshift(
      'Rode o LarpGpuFixer.exe da pasta da instalação: ele força a GPU de alto desempenho e confere os arquivos de bin\\.'
    )
  c.push('Jogue no modo Series S, que usa menos memória de vídeo.')
  if (usaOptionsIni(ctx.adaptador))
    c.push('No options.ini da instalação, defina stream_budget = 2000 (ou outro valor menor).')
  return c
}

/** Arquivo que o larp deixa no cache quando não sai normalmente; a próxima partida abre em Modo Seguro. */
export const MARCADOR_MODO_SEGURO = 'safe-mode.marker'

export function avisoModoSeguro(): string {
  return 'O jogo não saiu normalmente e deixou o safe-mode.marker no cache: a próxima partida vai abrir em Modo Seguro. Para evitar, feche pelo jogo, com Alt+F4 ou pelo botão "Fechar jogo", nunca pelo Gerenciador de Tarefas.'
}

export function diagnosticoForcado(): Diagnostico {
  return {
    titulo: 'O jogo foi fechado à força',
    explicacao:
      'O LauncherVI encerrou os processos da partida a pedido. O jogo não teve como gravar o cache de shaders e pipelines ao sair.',
    correcoes: [
      'Na próxima vez, feche pelo jogo, com Alt+F4 ou pelo botão "Fechar jogo" e espere alguns segundos.'
    ]
  }
}

/** Explica um código de saída do jogo; null quando o código não é conhecido (ou é 0). */
export function diagnosticar(codigo: number, ctx: ContextoDiagnostico): Diagnostico | null {
  const nvidia = ctx.gpu?.fabricante === 'nvidia'
  const vram = ctx.gpu?.vramGb ?? null
  switch (codigo) {
    case CODIGOS.deviceRemoved:
    case CODIGOS.deviceHung: {
      const c: string[] = []
      if (nvidia) {
        c.push(
          ctx.temAjusteNvidia
            ? 'Use o botão "Ajuste NVIDIA (shader heap)": o padrão de 512 MB do driver derruba o jogo depois de um tempo.'
            : 'O launcher do projeto ajusta o shader heap da NVIDIA ao jogar: aceite o pedido de administrador quando ele aparecer.'
        )
      }
      if (vram === null || vram < 12.5) c.push('Jogue no modo Series S (placas de 8 a 12 GB).')
      if (usaOptionsIni(ctx.adaptador))
        c.push('No options.ini da instalação, defina stream_budget = 2500.')
      c.push('Atualize o driver da placa de vídeo.')
      return {
        titulo: 'A placa de vídeo parou de responder (Device Removed)',
        explicacao:
          'O driver reiniciou a GPU no meio do jogo. É o erro mais comum, quase sempre por falta de memória de vídeo ou pelo shader heap da NVIDIA.',
        correcoes: c
      }
    }
    case CODIGOS.unsupported:
    case CODIGOS.stackBuffer:
      return {
        titulo:
          codigo === CODIGOS.unsupported
            ? 'O jogo abriu na placa de vídeo errada'
            : 'Placa de vídeo errada ou memória de vídeo insuficiente',
        explicacao:
          'O jogo fechou logo ao iniciar. Em PCs com vídeo integrado o Windows costuma escolher a GPU fraca; em placas com pouca VRAM, falta memória para a água (WaterTarget).',
        correcoes: corrigirGpuErrada(ctx)
      }
    case CODIGOS.accessViolation: {
      const rx9000 = /\b(9060|9070)\b/.test(ctx.gpu?.nome ?? '')
      const c: string[] = []
      if (ctx.gpu?.fabricante === 'amd' && ctx.adaptador === 'larpcity')
        c.push(
          rx9000
            ? 'Placas AMD RX 9060/9070: ligue "versões de teste", instale a variante AMD mais nova e apague a pasta cache\\ da instalação antes de jogar.'
            : 'Placas AMD: experimente a variante AMD mais nova (versões de teste) e apague a pasta cache\\ da instalação.'
        )
      c.push('Atualize o driver da placa de vídeo.')
      c.push(
        'Se acontecer sempre no mesmo ponto, gere o zip de logs e relate no repositório do projeto.'
      )
      return {
        titulo: 'Falha de acesso à memória (Access Violation)',
        explicacao:
          'O jogo ou o driver leu memória inválida. Em placas AMD RX 9000 costuma ser o driver (amdxc64.dll) compilando shaders.',
        correcoes: c
      }
    }
    case CODIGOS.breakpoint: {
      const crash = ctx.crashLog ?? ''
      const ttpf =
        'Confira se a pasta do jogo tem data\\ttdb\\graphics\\ttdb_graphics.ttpf com 34.411.776 bytes: dumps incompletos às vezes não trazem a pasta graphics\\.'
      const resolucao =
        'Resolução personalizada: atualize o projeto ou apague a linha "resolution = ..." do settings.ini do jogo (em data\\).'
      if (/\+0x3e42541/i.test(crash))
        return {
          titulo: 'Falta o arquivo de texturas do jogo',
          explicacao: 'O jogo parou depois da tela de título procurando o banco de texturas.',
          correcoes: [ttpf]
        }
      if (/\+0x247af2d/i.test(crash))
        return {
          titulo: 'Resolução personalizada não suportada',
          explicacao: 'O jogo parou na inicialização (System Init) por causa da resolução.',
          correcoes: [resolucao]
        }
      return {
        titulo: 'O jogo parou numa verificação interna (assert)',
        explicacao:
          'As causas mais comuns são arquivos do jogo faltando e resolução personalizada. O deslocamento exato fica no crashes.log (em data\\7952987A\\).',
        correcoes: [ttpf, resolucao]
      }
    }
    case CODIGOS.travado:
      return {
        titulo: 'O jogo travou e foi encerrado',
        explicacao:
          'O jogo parou de responder e foi encerrado (pelo próprio watchdog, depois de 30 s travado, ou pelo Windows). Como não saiu normalmente, a próxima partida pode abrir em Modo Seguro.',
        correcoes: [
          'Atualize o driver da placa de vídeo.',
          'Se travar sempre no mesmo ponto, gere o zip de logs e relate no repositório do projeto.'
        ]
      }
    case CODIGOS.dllNotFound:
      return {
        titulo: 'Falta uma biblioteca (DLL)',
        explicacao: 'O Windows não achou uma DLL que o jogo precisa ao abrir.',
        correcoes: [
          ctx.adaptador === 'delusion'
            ? 'Use "Configurar" para o configure.cmd baixar o Agility SDK e o SDL3.'
            : 'Instale o Microsoft Visual C++ Redistributable (x64) mais novo.',
          'Se não resolver, desinstale e instale o projeto de novo.'
        ]
      }
    case CODIGOS.gpuNaoSuportada:
      if (ctx.adaptador !== 'vodka' && ctx.adaptador !== 'vodka-continued') return null
      return {
        titulo: 'Placa de vídeo não suportada',
        explicacao: `O ${ctx.adaptador === 'vodka' ? 'VODKA' : 'Vodka Continued'} só roda em placas NVIDIA RTX.`,
        correcoes: ['Use outro projeto (LarpCity, Delusion ou Clancy funcionam em AMD e Intel).']
      }
    case 1: {
      const saida = ctx.saida ?? ''
      if (/configure\.cmd/i.test(saida) && usaOptionsIni(ctx.adaptador))
        return {
          titulo: 'A pasta do jogo não está configurada',
          explicacao: 'O script do projeto não achou a pasta do jogo.',
          correcoes: [
            'Escolha a pasta do jogo no painel "Pasta do jogo" e tente de novo.',
            ...(ctx.adaptador === 'delusion' ? ['Ou use "Configurar".'] : [])
          ]
        }
      return null
    }
    default:
      return null
  }
}

/** Por quantos dias depois de trocar de versão o aviso de crash oferece voltar (decidido em 14/12/2026). */
export const DIAS_VOLTAR_VERSAO = 7

/** Falta de memória do Windows (paginação pequena): "os error 1455" na saída ou no crashes.log. */
const SEM_MEMORIA = /os error 1455\b/i

export interface FimPartida {
  /** Código de saída com sinal (null: sem código). */
  codigo: number | null
  /** O código é do jogo (e não do launcher do projeto). */
  codigoDoJogo: boolean
  /** O LauncherVI fechou a partida à força. */
  forcado: boolean
  /** O jogo deixou o safe-mode.marker (não saiu normalmente). */
  marcador: boolean
  saida: string
  crashLog?: string | null
  inst: Instalacao
  /** A pasta guardada da versão anterior ainda existe. */
  anteriorExiste: boolean
  /** Dá para tentar de novo sem mods (havia mods e a partida não foi sem eles). */
  podeSemMods?: boolean
  agora: Date
}

/**
 * O que oferecer depois de uma partida que caiu: voltar para a versão de antes (até
 * `DIAS_VOLTAR_VERSAO` depois da troca) e, quando faltou memória ou a placa parou de responder,
 * o preset Desempenho e a checagem do PC; com mods na pasta, jogar de novo sem eles. null quando a
 * partida não caiu.
 */
export function ajudaDepoisDoCrash(f: FimPartida): AjudaCrash | null {
  if (f.forcado) return null
  const dxgi =
    f.codigoDoJogo && (f.codigo === CODIGOS.deviceRemoved || f.codigo === CODIGOS.deviceHung)
  const memoria = dxgi || SEM_MEMORIA.test(f.saida) || SEM_MEMORIA.test(f.crashLog ?? '')
  const caiu = memoria || f.marcador || (f.codigoDoJogo && f.codigo !== null && f.codigo !== 0)
  if (!caiu) return null

  const ajuda: AjudaCrash = {}
  const troca = f.inst.trocaVersao
  const dias = troca ? (f.agora.getTime() - Date.parse(troca.em)) / 86_400_000 : Infinity
  if (troca && troca.tag !== f.inst.tag && dias >= 0 && dias <= DIAS_VOLTAR_VERSAO) {
    const ant = f.inst.anterior
    const guardada =
      !!ant &&
      f.anteriorExiste &&
      ant.tag === troca.tag &&
      (ant.varianteId ?? f.inst.varianteId) === troca.varianteId
    ajuda.voltar = { tag: troca.tag, baixar: !guardada }
  }
  if (memoria) ajuda.memoria = true
  if (f.podeSemMods) ajuda.semMods = true
  return ajuda
}
