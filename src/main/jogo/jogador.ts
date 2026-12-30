import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, relative } from 'node:path'
import type { Projeto } from '@shared/catalog'
import type { InfoHardware } from '@shared/hardware'
import type { Instalacao } from '@shared/instalacoes'
import type {
  ConsoleJogo,
  ModoJogo,
  OpcoesJogar,
  RecursosJogo,
  ResultadoAcao,
  ResultadoFechar,
  SessaoJogo
} from '@shared/jogo'
import { caminhoExe } from '../adaptadores/comum'
import type { Adapter, ComandoJogo, ContextoAdaptador } from '../adaptadores/tipos'
import { existe } from '../instalacao/pastas'
import type { Executor } from '../instalacao/processos'
import {
  textoProblemas,
  verificarSistema,
  type RequisitoSistema,
  type ResultadoSistema
} from '../sistema/requisitos'
import {
  ajudaDepoisDoCrash,
  avisoModoSeguro,
  codigoComSinal,
  codigoHex,
  diagnosticar,
  diagnosticoForcado,
  MARCADOR_MODO_SEGURO
} from './codigos'
import { processosPartida, type AlvoPartida, type ProcessosPartida } from './fechar'
import {
  abrirTerminal,
  executarElevado,
  iniciarSolto,
  lerFim,
  novoArquivoLog,
  scriptTerminal,
  semLinhasDeLog,
  semUsuario,
  ultimasLinhas,
  type ProcessoIniciado,
  type ResultadoElevado
} from './processo'
import { comandoComInjecao, SCRIPT_INJETAR } from './shaders'

export interface OpcoesJogador {
  /** %LOCALAPPDATA%\LauncherVI (logs\ e tmp\). */
  pastaLocal: string
  adaptador: (projeto: Projeto) => Adapter
  instalacao: (projetoId: string) => Promise<Instalacao | null>
  emOperacao: (projetoId: string) => boolean
  /** Preparando os shaders do projeto (não dá para jogar ao mesmo tempo). */
  preparando?: (projetoId: string) => boolean
  pastaJogo: () => Promise<string | null>
  hardware: () => Promise<InfoHardware>
  opcoesSalvas: (projetoId: string) => Promise<OpcoesJogar>
  salvarOpcoes: (projetoId: string, op: OpcoesJogar) => Promise<void>
  /** `comJogo`: inclui o processo do jogo aberto de qualquer pasta. */
  processosNaPasta: (pasta: string, comJogo?: boolean) => Promise<string[]>
  executar: Executor
  notificar: (sessao: SessaoJogo) => void
  /** Confere PowerShell 7 e Visual C++ (veja `requisitosSistema` do adaptador). */
  sistema?: (requisitos: readonly RequisitoSistema[]) => Promise<ResultadoSistema>
  /** A pasta `mods` do projeto tem algo que o larp carrega (para oferecer jogar sem mods). */
  temMods?: (projeto: Projeto) => Promise<boolean>
  // Pontos de troca para os testes.
  iniciar?: (c: ComandoJogo, log: string) => Promise<ProcessoIniciado>
  terminal?: (script: string, conteudo: string) => Promise<void>
  elevado?: (exe: string, args: string[], cwd: string) => Promise<ResultadoElevado>
  agora?: () => Date
  /** Intervalo entre as olhadas no jogo depois que o launcher do projeto fecha. */
  intervaloJogoMs?: number
  /** Launcher leve (jogo aberto, janela sem foco): a vigia de "no jogo" olha com menos frequência. */
  devagar?: () => boolean
  processosPartida?: ProcessosPartida
  /** Quanto esperar o jogo fechar depois de pedir (padrão: 10 s). */
  esperaFecharMs?: number
  /** Intervalo entre as olhadas enquanto espera o jogo fechar. */
  intervaloFecharMs?: number
}

/** Como iniciar o projeto sem mods. */
interface SemMods {
  modo: ModoJogo
  comando: ComandoJogo
  /** Variável que desliga os mods do núcleo (LARP_NO_MODS, CLANCY_NO_MODS). */
  variavel: string
}

export class ErroJogo extends Error {}

const nomes = (ps: { nome: string }[]): string[] => [...new Set(ps.map((p) => p.nome))]

/** Onde o crashes.log do jogo fica, na pasta de dados do projeto. */
const CRASHES = join('7952987A', 'crashes.log')

/** VRAM até a qual a recomendação é Series S e o shader heap é 1024 MB (README do LarpCity). */
const VRAM_SERIES_S = 12.5
/** Logs de jogo guardados por projeto (%LOCALAPPDATA%\LauncherVI\logs\jogo-<projeto>-*.log). */
const LOGS_POR_PROJETO = 10
const VRAM_HEAP_GRANDE = 7.5
/** De quanto em quanto tempo olhar se o jogo segue aberto depois que o launcher do projeto fecha. */
const INTERVALO_JOGO_MS = 10_000
/** Com o launcher leve, a vigia de "no jogo" olha a cada INTERVALO_JOGO_MS × este fator. */
const FATOR_DEVAGAR = 3
/** Olhadas seguidas sem o jogo para encerrar (o launcher pode fechar logo antes de o jogo abrir). */
const OLHADAS_SEM_JOGO = 2
/** Quanto esperar o jogo fechar depois do WM_CLOSE antes de oferecer forçar. */
const ESPERA_FECHAR_MS = 10_000
const INTERVALO_FECHAR_MS = 750

/** Jogar, configurar e as ferramentas (ajuste NVIDIA, logs) de cada projeto instalado. */
export class Jogador {
  private readonly sessoes = new Map<string, SessaoJogo>()
  private readonly iniciando = new Set<string>()
  /** Processos de cada partida rodando (para o "Fechar jogo"), por projeto. */
  private readonly alvos = new Map<string, { iniciadoEm: string; alvo: AlvoPartida }>()
  /** Partidas encerradas à força (`<projeto> <iniciadoEm>`). */
  private readonly forcadas = new Set<string>()
  private readonly agora: () => Date

  constructor(private readonly op: OpcoesJogador) {
    this.agora = op.agora ?? (() => new Date())
  }

  listar(): SessaoJogo[] {
    return [...this.sessoes.values()]
  }

  async recursos(projeto: Projeto): Promise<RecursosJogo> {
    const ad = this.op.adaptador(projeto)
    const inst = await this.op.instalacao(projeto.id)
    const gpu = (await this.op.hardware().catch(() => null))?.gpuPrincipal ?? null
    const pendente = ad.configuracao && inst ? await ad.configuracao.pendente(inst.pasta) : null
    return {
      consoles: [...ad.consoles],
      modos: [...(ad.modos ?? [])],
      configurar: ad.configuracao ? { pendente } : null,
      ajusteNvidia:
        ad.ferramenta?.nvProfile && gpu?.fabricante === 'nvidia'
          ? {
              mb:
                ad.ferramenta.shaderHeap?.mb ??
                ((gpu.vramGb ?? 8) >= VRAM_HEAP_GRANDE ? 2048 : 1024)
            }
          : null,
      zipLogs: !!ad.ferramenta?.zipLogs,
      precisaPastaJogo: ad.precisaPastaJogo(ad.modos?.[0] ?? 'launcher'),
      semMods:
        !!inst &&
        (await this.aceitaSemMods(projeto)) &&
        !!(await this.op.temMods?.(projeto).catch(() => false))
    }
  }

  /**
   * "Jogar sem mods" (`LARP_NO_MODS=1`, ou a variável do núcleo do projeto): o projeto tem pasta
   * `mods` e abre o núcleo direto (o vodka.exe no modo direto) ou por um script do larp que o abre
   * com `Start-Process`. O script apaga as `LARP_*` que recebe, então a variável entra pelo mesmo
   * intermediário da preparação de shaders, logo antes do núcleo abrir. Pelo launcher próprio do
   * projeto não dá para garantir (o do Clancy define CLANCY_NO_MODS sozinho): vai pelo modo direto,
   * se houver.
   */
  private async modoSemMods(
    ad: Adapter,
    pasta: string,
    op: { console: ConsoleJogo; modo: ModoJogo; pastaJogo: string | null; pwsh?: string }
  ): Promise<SemMods | null> {
    if (!ad.mods) return null
    const variavel = ad.mods.variavelSemMods ?? 'LARP_NO_MODS'
    const modos: ModoJogo[] = [
      op.modo,
      ...(ad.modos?.includes('direto') ? ['direto' as const] : [])
    ]
    for (const modo of [...new Set(modos)]) {
      let comando: ComandoJogo
      try {
        comando = ad.launch(pasta, { ...op, modo })
      } catch {
        continue // ex.: o modo direto sem a pasta do jogo
      }
      if (!comando.codigoDoJogo) continue
      const ext = extname(comando.arquivo).toLowerCase()
      if (ext === '.exe') return { modo, comando, variavel }
      if (ext !== '.ps1') continue
      const texto = await readFile(comando.arquivo, 'utf8').catch(() => '')
      if (/\bStart-Process\b/i.test(texto)) return { modo, comando, variavel }
    }
    return null
  }

  /** O projeto instalado aceita "Jogar sem mods" (veja `modoSemMods`). */
  async aceitaSemMods(projeto: Projeto): Promise<boolean> {
    const ad = this.op.adaptador(projeto)
    const inst = await this.op.instalacao(projeto.id)
    if (!ad.mods || !inst) return false
    const padrao = await this.opcoesPadrao(projeto)
    return !!(await this.modoSemMods(ad, inst.pasta, {
      console: padrao.console ?? 'series-s',
      modo: padrao.modo ?? 'launcher',
      pastaJogo: await this.op.pastaJogo()
    }))
  }

  /** Console e modo para mostrar já escolhidos: os da última vez, senão pela VRAM. */
  async opcoesPadrao(projeto: Projeto): Promise<OpcoesJogar> {
    const ad = this.op.adaptador(projeto)
    const salvas = await this.op.opcoesSalvas(projeto.id)
    const vram = (await this.op.hardware().catch(() => null))?.gpuPrincipal?.vramGb ?? null
    const porVram: ConsoleJogo = vram !== null && vram >= VRAM_SERIES_S ? 'series-x' : 'series-s'
    return {
      console: salvas.console && ad.consoles.includes(salvas.console) ? salvas.console : porVram,
      modo: salvas.modo && ad.modos?.includes(salvas.modo) ? salvas.modo : 'launcher'
    }
  }

  async jogar(projeto: Projeto, pedido: OpcoesJogar = {}): Promise<SessaoJogo> {
    if (this.sessoes.get(projeto.id)?.fase === 'rodando' || this.iniciando.has(projeto.id))
      throw new ErroJogo(`${projeto.nome} já está rodando.`)
    this.iniciando.add(projeto.id)
    try {
      return await this.iniciarJogo(projeto, pedido)
    } finally {
      this.iniciando.delete(projeto.id)
    }
  }

  private async iniciarJogo(projeto: Projeto, pedido: OpcoesJogar): Promise<SessaoJogo> {
    const ad = this.op.adaptador(projeto)
    const inst = await this.instalado(projeto)
    if (this.op.emOperacao(projeto.id))
      throw new ErroJogo('Espere a operação em andamento (download ou instalação) terminar.')
    if (this.op.preparando?.(projeto.id))
      throw new ErroJogo('Espere a preparação dos shaders terminar (ou pare a preparação).')
    if (!(await existe(inst.pasta)))
      throw new ErroJogo('A pasta da instalação não existe mais. Desinstale e instale de novo.')

    const padrao = await this.opcoesPadrao(projeto)
    const consoleJogo: ConsoleJogo =
      pedido.console && ad.consoles.includes(pedido.console)
        ? pedido.console
        : (padrao.console ?? 'series-s')
    let modo: ModoJogo =
      pedido.modo && ad.modos?.includes(pedido.modo) ? pedido.modo : (padrao.modo ?? 'launcher')

    // PowerShell 7 e Visual C++: sem eles o jogo nem abre (ou só reclama no console).
    const sistema = ad.requisitosSistema?.length
      ? await (this.op.sistema ?? verificarSistema)(ad.requisitosSistema)
      : null
    if (sistema?.problemas.length)
      throw new ErroJogo(textoProblemas(projeto.nome, sistema.problemas))

    const pastaJogo = await this.op.pastaJogo()
    const pwsh = sistema?.pwsh ?? undefined
    const semMods = pedido.semMods
      ? await this.modoSemMods(ad, inst.pasta, {
          console: consoleJogo,
          modo,
          pastaJogo,
          ...(pwsh && { pwsh })
        })
      : null
    if (pedido.semMods && !semMods)
      throw new ErroJogo(`${projeto.nome} não tem como iniciar sem mods pelo LauncherVI.`)
    if (semMods) modo = semMods.modo
    if (!pastaJogo && ad.precisaPastaJogo(modo))
      throw new ErroJogo('Escolha a pasta do jogo (painel "Pasta do jogo") antes de jogar.')

    const pendente = await ad.configuracao?.pendente(inst.pasta)
    if (pendente) throw new ErroJogo(`Falta configurar ${projeto.nome}: ${pendente}`)

    const abertos = await this.op.processosNaPasta(inst.pasta)
    if (abertos.length)
      throw new ErroJogo(`${projeto.nome} já está aberto (${abertos.join(', ')}).`)

    // A pasta do jogo pode ter mudado desde a instalação: grava de novo onde o projeto lê.
    await ad.configure(this.contexto(projeto, pastaJogo), inst.pasta)
    // O modo direto forçado pelo "sem mods" não vira o escolhido.
    await this.op.salvarOpcoes(projeto.id, {
      ...(ad.consoles.length && { console: consoleJogo }),
      ...(ad.modos?.length && { modo: semMods ? (padrao.modo ?? 'launcher') : modo })
    })

    const comando = semMods
      ? await this.comandoSemMods(semMods)
      : ad.launch(inst.pasta, { console: consoleJogo, modo, pastaJogo, ...(pwsh && { pwsh }) })
    const log = await this.arquivoLog(`jogo-${projeto.id}`)
    const inicio = this.agora()
    const sessao: SessaoJogo = {
      projetoId: projeto.id,
      descricao: comando.descricao,
      fase: 'rodando',
      iniciadoEm: inicio.toISOString(),
      log,
      ...(semMods && { semMods: true }),
      // Pelo launcher do projeto, a partida só começa quando o jogo abre.
      ...(!comando.codigoDoJogo && { noJogo: false })
    }
    let proc: ProcessoIniciado
    try {
      proc = await (this.op.iniciar ?? iniciarSolto)(comando, log)
    } catch (e) {
      const falha: SessaoJogo = {
        ...sessao,
        fase: 'falhou',
        encerradoEm: this.agora().toISOString(),
        erro: `Não deu para iniciar ${comando.descricao}: ${e instanceof Error ? e.message : String(e)}`
      }
      this.publicar(falha)
      return falha
    }
    this.alvos.set(projeto.id, {
      iniciadoEm: sessao.iniciadoEm,
      alvo: { raiz: proc.pid, desde: inicio, pasta: inst.pasta }
    })
    this.publicar(sessao)
    if (!comando.codigoDoJogo) void this.vigiarJogo(sessao, inst.pasta, comando.arquivo)
    void proc.fim
      .then(async (codigo) => {
        // Launcher do projeto (VODKA, Clancy, larp, Bandaid): fechá-lo não fecha o jogo. A
        // partida segue até não sobrar o jogo nem processo da instalação.
        if (!comando.codigoDoJogo) await this.esperarJogoFechar(inst.pasta)
        return codigo
      })
      .then((codigo) => this.encerrar(projeto, inst, comando, sessao, inicio, codigo))
    return sessao
  }

  /**
   * Enquanto a sessão de um launcher de projeto roda, olha se o jogo está aberto e avisa quando
   * isso muda (é o que o contador usa para "jogando"). O jogo é qualquer processo da instalação
   * que não seja o próprio launcher (o núcleo, como vodka.exe ou bin\larp.exe, carrega o jogo
   * dentro dele) ou o game_scarlett_master.exe de qualquer pasta.
   */
  private async vigiarJogo(inicial: SessaoJogo, pasta: string, launcher: string): Promise<void> {
    const nomeLauncher = basename(launcher).toLowerCase()
    const intervalo = this.op.intervaloJogoMs ?? INTERVALO_JOGO_MS
    const mesma = (): SessaoJogo | null => {
      const s = this.sessoes.get(inicial.projetoId)
      return s?.fase === 'rodando' && s.iniciadoEm === inicial.iniciadoEm ? s : null
    }
    for (;;) {
      const espera = this.op.devagar?.() ? intervalo * FATOR_DEVAGAR : intervalo
      await new Promise((r) => setTimeout(r, espera))
      if (!mesma()) return
      const abertos = await this.op.processosNaPasta(pasta, true).catch(() => [])
      const aberto = abertos.some((n) => n.toLowerCase() !== nomeLauncher)
      const atual = mesma()
      if (!atual) return
      if (atual.noJogo !== aberto) this.publicar({ ...atual, noJogo: aberto })
    }
  }

  /**
   * Pede para o jogo fechar (WM_CLOSE na janela de cada processo da partida) e espera até
   * ~10 s. Não força nada: se não fechar, a tela pergunta antes de chamar `forcarFechar`.
   */
  async fecharJogo(projeto: Projeto): Promise<ResultadoFechar> {
    const alvo = this.alvoRodando(projeto)
    const listar = this.op.processosPartida ?? processosPartida
    const pedidos = (await listar('fechar', alvo)).filter((p) => p.janela).map((p) => p.pid)
    if (!pedidos.length) {
      const abertos = await listar('listar', alvo)
      return abertos.length
        ? { fechou: false, abertos: nomes(abertos), semJanela: true }
        : { fechou: true, abertos: [] }
    }
    const limite = Date.now() + (this.op.esperaFecharMs ?? ESPERA_FECHAR_MS)
    const intervalo = this.op.intervaloFecharMs ?? INTERVALO_FECHAR_MS
    for (;;) {
      await new Promise((r) => setTimeout(r, intervalo))
      const abertos = await listar('listar', alvo)
      if (!abertos.some((p) => pedidos.includes(p.pid))) return { fechou: true, abertos: [] }
      if (Date.now() >= limite) return { fechou: false, abertos: nomes(abertos) }
    }
  }

  /** Encerra à força só a árvore de processos que o LauncherVI abriu nesta partida. */
  async forcarFechar(projeto: Projeto): Promise<ResultadoAcao> {
    const alvo = this.alvoRodando(projeto)
    const listar = this.op.processosPartida ?? processosPartida
    const chave = `${projeto.id} ${this.sessoes.get(projeto.id)?.iniciadoEm ?? ''}`
    this.forcadas.add(chave)
    const encerrados = await listar('forcar', alvo).catch((e: unknown) => {
      this.forcadas.delete(chave)
      throw e
    })
    if (!encerrados.length) {
      this.forcadas.delete(chave)
      return { ok: true, mensagem: 'O jogo já tinha fechado.' }
    }
    await new Promise((r) => setTimeout(r, this.op.intervaloFecharMs ?? INTERVALO_FECHAR_MS))
    const restam = await listar('listar', alvo)
    if (restam.length)
      return {
        ok: false,
        mensagem: `Não deu para encerrar ${nomes(restam).join(', ')}. Se o jogo roda como administrador, feche-o pelo próprio jogo ou com Alt+F4.`
      }
    return { ok: true, mensagem: `Encerrado à força: ${nomes(encerrados).join(', ')}.` }
  }

  private alvoRodando(projeto: Projeto): AlvoPartida {
    const sessao = this.sessoes.get(projeto.id)
    const a = this.alvos.get(projeto.id)
    if (sessao?.fase !== 'rodando' || !a || a.iniciadoEm !== sessao.iniciadoEm)
      throw new ErroJogo(`${projeto.nome} não está rodando pelo LauncherVI.`)
    return a.alvo
  }

  private async esperarJogoFechar(pasta: string): Promise<void> {
    const intervalo = this.op.intervaloJogoMs ?? INTERVALO_JOGO_MS
    let semJogo = 0
    while (semJogo < OLHADAS_SEM_JOGO) {
      await new Promise((r) => setTimeout(r, intervalo))
      const abertos = await this.op.processosNaPasta(pasta, true).catch(() => [])
      semJogo = abertos.length ? 0 : semJogo + 1
    }
  }

  private async encerrar(
    projeto: Projeto,
    inst: Instalacao,
    comando: ComandoJogo,
    sessao: SessaoJogo,
    inicio: Date,
    bruto: number | null
  ): Promise<void> {
    const codigo = bruto === null ? null : codigoComSinal(bruto)
    // Sem o cabeçalho (comando e pasta) que o log ganha antes da saída do processo.
    const saida = (await lerFim(sessao.log)).replace(/^> [^\n]*\n {2}\(em [^\n]*\)\n\n/, '')
    const fim: SessaoJogo = {
      ...sessao,
      fase: 'encerrado',
      encerradoEm: this.agora().toISOString(),
      codigo,
      ...(codigo !== null && codigo !== 0 && { codigoHex: codigoHex(codigo) })
    }
    if (codigo !== 0) {
      const final = ultimasLinhas(saida)
      if (final) fim.final = final
    }
    const forcado = this.forcadas.delete(`${projeto.id} ${sessao.iniciadoEm}`)
    const crashLog =
      !forcado && codigo !== null && codigo !== 0
        ? await this.crashLogRecente(projeto, inst.pasta, inicio)
        : null
    if (forcado) {
      fim.forcado = true
      fim.diagnostico = diagnosticoForcado()
    } else if (codigo !== null && codigo !== 0 && comando.codigoDoJogo) {
      const gpu = (await this.op.hardware().catch(() => null))?.gpuPrincipal ?? null
      const ad = this.op.adaptador(projeto)
      const d = diagnosticar(codigo, {
        adaptador: projeto.adaptador,
        gpu,
        temAjusteNvidia: !!ad.ferramenta?.nvProfile,
        saida,
        ...(crashLog && { crashLog })
      })
      if (d) fim.diagnostico = d
    }
    const marcador = await this.marcadorModoSeguro(projeto, inst.pasta, inicio)
    if (marcador) fim.aviso = avisoModoSeguro()
    // A instalação pode ter mudado durante a partida: vale a registrada agora.
    const atual = (await this.op.instalacao(projeto.id).catch(() => null)) ?? inst
    const podeSemMods =
      !forcado &&
      !sessao.semMods &&
      codigo !== 0 &&
      !!(await this.op.temMods?.(projeto).catch(() => false)) &&
      (await this.aceitaSemMods(projeto).catch(() => false))
    const ajuda = ajudaDepoisDoCrash({
      codigo,
      codigoDoJogo: !!comando.codigoDoJogo,
      forcado,
      marcador,
      saida,
      crashLog,
      inst: atual,
      anteriorExiste: !!atual.anterior && (await existe(atual.anterior.pasta)),
      podeSemMods,
      agora: this.agora()
    })
    if (ajuda) fim.ajuda = ajuda
    if (this.alvos.get(projeto.id)?.iniciadoEm === sessao.iniciadoEm) this.alvos.delete(projeto.id)
    this.publicar(fim)
  }

  /** Abre o configure.cmd do projeto num terminal visível; resolve quando a janela fecha. */
  async configurar(projeto: Projeto): Promise<RecursosJogo> {
    const ad = this.op.adaptador(projeto)
    if (!ad.configuracao) throw new ErroJogo(`${projeto.nome} não tem configuração própria.`)
    const inst = await this.instalado(projeto)
    if (this.op.emOperacao(projeto.id))
      throw new ErroJogo('Espere a operação em andamento terminar.')
    const pastaJogo = await this.op.pastaJogo()
    const script = join(this.op.pastaLocal, 'tmp', `configurar-${projeto.id}.cmd`)
    const conteudo = scriptTerminal(
      `Configurar ${projeto.nome} - LauncherVI`,
      inst.pasta,
      ad.configuracao.arquivo,
      ad.configuracao.args(pastaJogo)
    )
    await (this.op.terminal ?? abrirTerminal)(script, conteudo)
    return this.recursos(projeto)
  }

  /** `nv-profile --mb <N>` como administrador; depois lê o valor (sem precisar de administrador). */
  async ajusteNvidia(projeto: Projeto): Promise<ResultadoAcao> {
    const ad = this.op.adaptador(projeto)
    const inst = await this.instalado(projeto)
    const rec = await this.recursos(projeto)
    if (!ad.ferramenta?.nvProfile || !rec.ajusteNvidia)
      throw new ErroJogo('O ajuste do shader heap só vale para placas NVIDIA neste projeto.')
    const exe = caminhoExe(ad.ferramenta.exe, inst.pasta)
    const mb = String(rec.ajusteNvidia.mb)
    const r = await (this.op.elevado ?? executarElevado)(
      exe,
      ['nv-profile', '--mb', mb, ...(ad.ferramenta.shaderHeap?.args ?? [])],
      inst.pasta
    )
    if (r.recusado)
      return { ok: false, mensagem: 'O pedido de administrador foi recusado; nada foi alterado.' }
    const leitura = await this.op.executar(exe, ['nv-profile'], {
      cwd: inst.pasta,
      rotulo: `${projeto.id}-nv-profile`,
      timeoutMs: 60_000
    })
    const estado = ultimasLinhas(semLinhasDeLog(leitura.final), 3)
    if (r.codigo !== 0)
      return {
        ok: false,
        mensagem: `O nv-profile terminou com a saída ${r.codigo ?? '?'}${r.mensagem ? ` (${r.mensagem})` : ''}.${estado ? ` Estado atual: ${estado}` : ''}`,
        caminho: leitura.log
      }
    return {
      ok: true,
      mensagem: `Shader heap da NVIDIA ajustado para ${mb} MB.${estado ? ` ${estado}` : ''}`,
      caminho: leitura.log
    }
  }

  /** Roda o `zip-logs` do projeto e devolve o zip gerado. */
  async zipLogs(projeto: Projeto): Promise<ResultadoAcao> {
    const ad = this.op.adaptador(projeto)
    const inst = await this.instalado(projeto)
    if (!ad.ferramenta?.zipLogs) throw new ErroJogo(`${projeto.nome} não gera zip de logs.`)
    const antes = this.agora().getTime()
    const exe = caminhoExe(ad.ferramenta.exe, inst.pasta)
    const copias = ad.ferramenta.logsNaSaida
      ? await this.emprestarLogs(projeto, join(dirname(exe), 'logs'))
      : []
    const r = await this.op
      .executar(exe, ['zip-logs'], {
        cwd: inst.pasta,
        rotulo: `${projeto.id}-zip-logs`,
        timeoutMs: 5 * 60_000,
        // O projeto roda o jogo com estes; o zip-logs procura os logs neles.
        env: ad.ferramenta.ambiente?.(inst.pasta) ?? {
          LARP_DATA_DIR: join(inst.pasta, 'data'),
          LARP_CACHE_DIR: join(inst.pasta, 'cache')
        }
      })
      .finally(() => Promise.all(copias.map((c) => rm(c, { force: true }).catch(() => undefined))))
    const citado = /([A-Za-z]:\\[^\r\n"]*?\.zip)/i.exec(await lerFim(r.log, 20_000))?.[1]
    const zip =
      (citado && (await existe(citado)) ? citado : null) ??
      (await this.zipMaisNovo(
        [join(inst.pasta, 'logs'), ...ad.pastasLogs(inst.pasta), inst.pasta],
        antes
      ))
    if (r.codigo !== 0 || !zip)
      return {
        ok: false,
        mensagem: `O zip-logs falhou (saída ${r.codigo ?? 'tempo esgotado'}).${r.final ? ` ${ultimasLinhas(r.final, 3)}` : ''}`,
        caminho: r.log
      }
    return {
      ok: true,
      mensagem: 'Zip de logs gerado.',
      caminho: await this.paraPastaLogs(zip, inst, ad)
    }
  }

  /**
   * Copia os últimos logs do LauncherVI (3 partidas e 1 preparação) para a pasta que o zip-logs lê
   * (veja `logsNaSaida`), sem o nome do usuário. Devolve as cópias, para apagar depois.
   */
  private async emprestarLogs(projeto: Projeto, destino: string): Promise<string[]> {
    const origem = join(this.op.pastaLocal, 'logs')
    const nomes = (await readdir(origem).catch(() => [])).sort() // o carimbo ISO ordena por data
    const ultimos = (tipo: string, n: number): string[] => {
      const prefixo = `${tipo}-${projeto.id}-`
      return nomes
        .filter((a) => a.startsWith(prefixo) && /^\d{4}-.*\.log$/.test(a.slice(prefixo.length)))
        .slice(-n)
    }
    const copias: string[] = []
    for (const nome of [...ultimos('jogo', 3), ...ultimos('shaders', 1)]) {
      const copia = join(destino, nome)
      try {
        await mkdir(destino, { recursive: true })
        const texto = await readFile(join(origem, nome), 'utf8')
        await writeFile(copia, semUsuario(texto, basename(homedir())))
        copias.push(copia)
      } catch {
        // sem este log no zip
      }
    }
    return copias
  }

  /**
   * O zip-logs grava na pasta acima do exe (ele supõe o `bin\larp.exe`). Quando isso cai fora da
   * instalação (o MiniXS.exe fica na raiz dela), o zip vai para a pasta de logs do projeto.
   */
  private async paraPastaLogs(zip: string, inst: Instalacao, ad: Adapter): Promise<string> {
    const dentro = (pasta: string): boolean => {
      const r = relative(pasta, zip)
      return r !== '' && !r.startsWith('..') && !isAbsolute(r)
    }
    const logs = ad.pastasLogs(inst.pasta)
    if (dentro(inst.pasta) || logs.some(dentro)) return zip
    const destino = join(logs[0] ?? join(inst.pasta, 'logs'), basename(zip))
    try {
      await mkdir(join(destino, '..'), { recursive: true })
      await rename(zip, destino).catch(async () => {
        await copyFile(zip, destino)
        await rm(zip, { force: true })
      })
      return destino
    } catch {
      return zip
    }
  }

  /** Primeira pasta de logs que existe (senão, a pasta da instalação). */
  async pastaLogs(projeto: Projeto): Promise<string> {
    const inst = await this.instalado(projeto)
    for (const p of this.op.adaptador(projeto).pastasLogs(inst.pasta)) {
      if (await existe(p)) return p
    }
    return inst.pasta
  }

  // ---- auxiliares ----

  /**
   * O comando com a variável que desliga os mods: direto no núcleo, ou por dentro do
   * SCRIPT_INJETAR (com a saída de sempre) quando é um script do larp.
   */
  private async comandoSemMods({ comando: c, variavel }: SemMods): Promise<ComandoJogo> {
    if (extname(c.arquivo).toLowerCase() !== '.ps1')
      return { ...c, env: { ...c.env, [variavel]: '1' }, descricao: `${c.descricao} sem mods` }
    const script = join(this.op.pastaLocal, 'tmp', 'jogar-sem-mods.ps1')
    await mkdir(join(this.op.pastaLocal, 'tmp'), { recursive: true })
    await writeFile(script, SCRIPT_INJETAR)
    const p = comandoComInjecao({ ...c, injetar: { [variavel]: '1' } }, script)
    return {
      ...c,
      ...p,
      env: { ...p.env, LVI_MANTER_SAIDA: '1' },
      descricao: `${c.descricao} sem mods`
    }
  }

  private publicar(sessao: SessaoJogo): void {
    this.sessoes.set(sessao.projetoId, sessao)
    this.op.notificar(sessao)
  }

  private async instalado(projeto: Projeto): Promise<Instalacao> {
    const inst = await this.op.instalacao(projeto.id)
    if (!inst) throw new ErroJogo(`${projeto.nome} não está instalado.`)
    return inst
  }

  private contexto(projeto: Projeto, pastaJogo: string | null): ContextoAdaptador {
    return {
      projeto,
      pastaJogo,
      executar: this.op.executar,
      etapa: () => undefined,
      avisar: () => undefined
    }
  }

  /** Log novo da sessão; dos anteriores com o mesmo rótulo ficam só os mais novos. */
  private arquivoLog(rotulo: string): Promise<string> {
    return novoArquivoLog(this.op.pastaLocal, rotulo, this.agora(), LOGS_POR_PROJETO)
  }

  /** O jogo deixou o safe-mode.marker no cache durante esta partida (não saiu normalmente). */
  private async marcadorModoSeguro(
    projeto: Projeto,
    pasta: string,
    inicio: Date
  ): Promise<boolean> {
    const caches = await this.op
      .adaptador(projeto)
      .pastasCache(pasta)
      .catch(() => [])
    for (const c of caches) {
      try {
        const st = await stat(join(c.caminho, MARCADOR_MODO_SEGURO))
        if (st.mtimeMs >= inicio.getTime() - 1000) return true
      } catch {
        // sem marcador nesta pasta
      }
    }
    return false
  }

  /** Fim do crashes.log, só se ele foi escrito depois que o jogo começou. */
  private async crashLogRecente(
    projeto: Projeto,
    pasta: string,
    inicio: Date
  ): Promise<string | null> {
    const dados = await this.op
      .adaptador(projeto)
      .pastaDados?.(pasta)
      .catch(() => null)
    const arquivo = join(dados ?? join(pasta, 'data'), CRASHES)
    try {
      if ((await stat(arquivo)).mtimeMs < inicio.getTime() - 1000) return null
    } catch {
      return null
    }
    return lerFim(arquivo, 4000)
  }

  private async zipMaisNovo(pastas: string[], desde: number): Promise<string | null> {
    let melhor: { arquivo: string; t: number } | null = null
    for (const pasta of pastas) {
      let nomes: string[]
      try {
        nomes = await readdir(pasta)
      } catch {
        continue
      }
      for (const n of nomes.filter((x) => x.toLowerCase().endsWith('.zip'))) {
        const arquivo = join(pasta, n)
        const t = (await stat(arquivo)).mtimeMs
        if (t >= desde - 1000 && (!melhor || t > melhor.t)) melhor = { arquivo, t }
      }
    }
    return melhor?.arquivo ?? null
  }
}
