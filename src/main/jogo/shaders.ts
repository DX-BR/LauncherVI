// Preparar shaders antes de jogar (PLANO_RECURSOS etapa 6, A4 do relatório): o estado do cache lido
// sem rodar nada, a preparação com progresso e o botão Parar.
import { mkdir, open, readFile, stat, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import type { Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import type { ConsoleJogo, ResultadoAcao, ResultadoFechar } from '@shared/jogo'
import type {
  AndamentoShaders,
  EstadoShaders,
  InfoShaders,
  OpcoesShaders,
  ThreadsShaders
} from '@shared/shaders'
import { caminhoExe } from '../adaptadores/comum'
import type { Adapter, ComandoPreparo, PreparoShaders } from '../adaptadores/tipos'
import { existe } from '../instalacao/pastas'
import {
  textoProblemas,
  verificarSistema,
  type RequisitoSistema,
  type ResultadoSistema
} from '../sistema/requisitos'
import { processosPartida, type AlvoPartida, type ProcessosPartida } from './fechar'
import {
  iniciarComSaida,
  lerFim,
  novoArquivoLog,
  ultimasLinhas,
  type ComandoProcesso,
  type ProcessoIniciado
} from './processo'

/** Lista de pipelines que cada partida do larp deixa (e o `LARP_PRELOAD` monta de novo). */
export const LISTA_PIPELINES = join('pipelines', 'created-pipelines.bin')

/**
 * Data do arquivo (ms). `criacao`: a maior entre criação e modificação, para o núcleo, cuja data de
 * modificação pode vir do pacote; a lista de pipelines vale pela modificação (regravada a cada partida).
 */
async function dataArquivo(
  arquivo: string,
  criacao = false
): Promise<{ ms: number; assinatura: string } | null> {
  try {
    const s = await stat(arquivo)
    const ms = criacao ? Math.max(s.mtimeMs, s.birthtimeMs) : s.mtimeMs
    return { ms, assinatura: `${s.size}:${Math.round(s.mtimeMs)}` }
  } catch {
    return null
  }
}

/**
 * Estado do cache sem rodar nada. A lista de pipelines é regravada a cada partida e a cada
 * preparação; o núcleo, a cada versão instalada. Lista mais nova que o núcleo: quente; mais velha:
 * parcial (a próxima partida recompila); sem lista: frio. Uma preparação que terminou bem com este
 * núcleo (`preparadoCom`, a assinatura dele) também vale como quente (o `prepare-shaders` do VODKA
 * grava em `shaders\`, não na lista).
 */
export async function estadoCache(
  cache: string,
  exe: string,
  preparadoCom?: string
): Promise<{ estado: EstadoShaders | null; assinatura: string | null; temLista: boolean }> {
  const nucleo = await dataArquivo(exe, true)
  const lista = await dataArquivo(join(cache, LISTA_PIPELINES))
  if (!nucleo) return { estado: null, assinatura: null, temLista: !!lista }
  const base = { assinatura: nucleo.assinatura, temLista: !!lista }
  if (preparadoCom && preparadoCom === nucleo.assinatura) return { ...base, estado: 'quente' }
  if (!lista) return { ...base, estado: 'frio' }
  // Um segundo de folga: a extração e a partida podem cair no mesmo segundo.
  return { ...base, estado: lista.ms + 1000 >= nucleo.ms ? 'quente' : 'parcial' }
}

export interface ProgressoLido {
  etapa?: string
  feitos?: number
  total?: number
}

/**
 * Progresso numa linha da saída (já sem cores ANSI), nos formatos que os projetos escrevem; null se
 * a linha não diz nada sobre o andamento:
 * - `progress 120/4000 pipelines 35` (`larp precompile --progress` do DropItLikeItsHot);
 * - `PROGRESS 120 / 4000` (forks do larp);
 * - `containers   scanning for shaders (files scanned: 12, unique shaders: 29, processed: 29)` e
 *   `programs     120 translated of 4000` (`prepare-shaders` do VODKA);
 * - `... listed=4100 queued=4000 ...` (larp ao começar o `LARP_PRELOAD`).
 */
export function lerProgresso(linha: string): ProgressoLido | null {
  let m = /^progress (\d+)\/(\d+) (\w+)/.exec(linha)
  if (m)
    return {
      etapa: m[3] === 'shaders' ? 'Traduzindo shaders' : 'Montando pipelines',
      feitos: Number(m[1]),
      total: Number(m[2])
    }
  m = /\bPROGRESS\s+(\d+)\s*\/\s*(\d+)/.exec(linha)
  if (m) return { etapa: 'Preparando shaders', feitos: Number(m[1]), total: Number(m[2]) }
  m = /unique shaders: (\d+), processed: (\d+)/.exec(linha)
  if (m) return { etapa: 'Procurando shaders', feitos: Number(m[2]), total: Number(m[1]) }
  m = /^programs\s+(\d+) translated of (\d+)/.exec(linha)
  if (m) return { etapa: 'Traduzindo shaders', feitos: Number(m[1]), total: Number(m[2]) }
  m = /\bqueued[=:]\s*(\d+)/.exec(linha)
  if (m && /\blisted[=:]/.test(linha))
    return {
      etapa: `Montando ${Number(m[1]).toLocaleString('pt-BR')} pipelines`,
      total: Number(m[1])
    }
  if (/pipelines: preload done/.test(linha)) return { etapa: 'Gravando o cache' }
  return null
}

/**
 * Script que roda o `launch.ps1` do projeto trocando o `Start-Process` dele por um que primeiro
 * acrescenta as variáveis de `LVI_INJETAR` (linhas `NOME=valor`) ao ambiente: o script já limpou as
 * `LARP_*` e montou as dele. A saída do núcleo vem para este processo (o LauncherVI lê o progresso)
 * em vez de ir para o `logs\play.log`, que fica com a última partida. O arquivo de erro que o script
 * espera ler depois é criado vazio. Com `LVI_MANTER_SAIDA=1` (uma partida, como o "Jogar sem mods"),
 * a saída vai para onde o script mandou, como numa partida normal.
 */
export const SCRIPT_INJETAR = [
  'function Start-Process {',
  '  param($FilePath, $ArgumentList, $WorkingDirectory, [switch]$NoNewWindow, [switch]$PassThru, [switch]$Wait, $RedirectStandardOutput, $RedirectStandardError)',
  '  foreach ($l in ($env:LVI_INJETAR -split "`n")) {',
  '    if ($l -match \'^([A-Za-z_][A-Za-z0-9_]*)=(.*)$\') { Set-Item -LiteralPath "env:$($Matches[1])" -Value $Matches[2] }',
  '  }',
  '  $p = @{ FilePath = $FilePath; NoNewWindow = $true }',
  "  if ($env:LVI_MANTER_SAIDA -eq '1') {",
  '    if ($RedirectStandardOutput) { $p.RedirectStandardOutput = $RedirectStandardOutput }',
  '    if ($RedirectStandardError) { $p.RedirectStandardError = $RedirectStandardError }',
  "  } elseif ($RedirectStandardError) { [IO.File]::WriteAllText($RedirectStandardError, '') }",
  '  if ($ArgumentList) { $p.ArgumentList = $ArgumentList }',
  '  if ($WorkingDirectory) { $p.WorkingDirectory = $WorkingDirectory }',
  '  if ($PassThru) { $p.PassThru = $true }',
  '  if ($Wait) { $p.Wait = $true }',
  '  Microsoft.PowerShell.Management\\Start-Process @p',
  '}',
  'try {',
  '  & $env:LVI_SCRIPT @args',
  '  exit $LASTEXITCODE',
  '} catch {',
  '  $_ | Out-String | Write-Host',
  '  exit 1',
  '}',
  ''
].join('\r\n')

/** Comando real: com `injetar`, o script do projeto roda por dentro do SCRIPT_INJETAR. */
export function comandoComInjecao(c: ComandoPreparo, script: string): ComandoProcesso {
  if (!c.injetar) return c
  return {
    arquivo: script,
    args: c.args,
    cwd: c.cwd,
    env: {
      ...c.env,
      LVI_SCRIPT: c.arquivo,
      LVI_INJETAR: Object.entries(c.injetar)
        .map(([k, v]) => `${k}=${v}`)
        .join('\n')
    }
  }
}

/** Preferências de preparação de um projeto. */
export interface PrefsShaders {
  threads?: ThreadsShaders
  prepararAntes?: boolean
  /** Assinatura do núcleo para a qual a oferta "Preparar agora?" foi dispensada. */
  dispensado?: string
  /** Assinatura do núcleo com que a última preparação terminou bem. */
  preparadoCom?: string
}

export type Iniciador = (
  c: ComandoProcesso,
  log: string,
  comJanela: boolean,
  aoLer: (linha: string) => void
) => Promise<ProcessoIniciado>

export interface OpcoesPreparador {
  /** %LOCALAPPDATA%\LauncherVI (logs\ e tmp\). */
  pastaLocal: string
  adaptador: (projeto: Projeto) => Adapter
  instalacao: (projetoId: string) => Promise<Instalacao | null>
  emOperacao: (projetoId: string) => boolean
  /** O LauncherVI tem uma partida do projeto rodando. */
  jogando: (projetoId: string) => boolean
  /** `comJogo`: inclui o processo do jogo aberto de qualquer pasta. */
  processosNaPasta: (pasta: string, comJogo?: boolean) => Promise<string[]>
  pastaJogo: () => Promise<string | null>
  /** Console da última partida (ou o padrão pela VRAM). */
  console: (projeto: Projeto) => Promise<ConsoleJogo>
  /** O projeto já foi jogado pelo LauncherVI. */
  jogado: (projetoId: string) => Promise<boolean>
  prefs: (projetoId: string) => Promise<PrefsShaders>
  salvarPrefs: (projetoId: string, p: PrefsShaders) => Promise<void>
  notificar: (andamento: AndamentoShaders) => void
  /** Confere PowerShell 7 e Visual C++ (veja `requisitosSistema` do adaptador). */
  sistema?: (requisitos: readonly RequisitoSistema[]) => Promise<ResultadoSistema>
  // Pontos de troca para os testes.
  iniciar?: Iniciador
  processosPartida?: ProcessosPartida
  agora?: () => Date
  nucleos?: number
  /** Quanto esperar o processo sair sozinho depois de dizer que terminou (padrão: 20 s). */
  esperaFimMs?: number
  /** Intervalo entre as leituras do arquivo de saída do projeto (padrão: 1 s). */
  intervaloSaidaMs?: number
  /** Quanto esperar a janela fechar depois do pedido do Parar (padrão: 10 s). */
  esperaFecharMs?: number
  intervaloFecharMs?: number
}

export class ErroShaders extends Error {}

const LOGS_POR_PROJETO = 5
const ESPERA_FIM_MS = 20_000
const ESPERA_FECHAR_MS = 10_000
const INTERVALO_FECHAR_MS = 750

interface Rodando {
  andamento: AndamentoShaders
  alvo: AlvoPartida
  /** O usuário pediu para parar. */
  parado: boolean
  /** O processo disse que terminou. */
  terminou: boolean
  acabou: Promise<AndamentoShaders>
}

/** Preparação de shaders de cada projeto: estado, rodar com progresso e parar. */
export class PreparadorShaders {
  private readonly rodando = new Map<string, Rodando>()
  private readonly ultimos = new Map<string, AndamentoShaders>()
  private readonly agora: () => Date

  constructor(private readonly op: OpcoesPreparador) {
    this.agora = op.agora ?? (() => new Date())
  }

  /** Está preparando os shaders do projeto. */
  preparando(projetoId: string): boolean {
    return this.rodando.has(projetoId)
  }

  /** Estado e opções do projeto; null quando ele não prepara shaders (Clancy, Bandaid...). */
  async info(projeto: Projeto): Promise<InfoShaders | null> {
    const ad = this.op.adaptador(projeto)
    const prep = ad.preparo
    if (!prep) return null
    const inst = await this.op.instalacao(projeto.id)
    const prefs = await this.op.prefs(projeto.id)
    const lido = inst ? await this.lerEstado(ad, prep, inst.pasta, prefs) : null
    const jaJogado = !!lido?.temLista || (await this.op.jogado(projeto.id))
    const modo = prep.comando ? 'preparar' : 'launcher'
    const andamento =
      this.rodando.get(projeto.id)?.andamento ?? this.ultimos.get(projeto.id) ?? null
    return {
      modo,
      estado: lido?.estado ?? null,
      precisaPartida: prep.precisaPartida,
      abreJanela: prep.abreJanela,
      jaJogado,
      threads: prefs.threads ?? 'padrao',
      prepararAntes: prefs.prepararAntes ?? false,
      oferecer:
        modo === 'preparar' &&
        lido?.estado === 'parcial' &&
        jaJogado &&
        !!lido.assinatura &&
        prefs.dispensado !== lido.assinatura &&
        !this.rodando.has(projeto.id),
      andamento
    }
  }

  async definirOpcoes(projeto: Projeto, op: OpcoesShaders): Promise<InfoShaders | null> {
    const atual = await this.op.prefs(projeto.id)
    const novo: PrefsShaders = { ...atual }
    if (op.threads) novo.threads = op.threads
    if (op.prepararAntes !== undefined) novo.prepararAntes = op.prepararAntes
    if (op.dispensarOferta) {
      const ad = this.op.adaptador(projeto)
      const inst = await this.op.instalacao(projeto.id)
      if (ad.preparo && inst) {
        const lido = await this.lerEstado(ad, ad.preparo, inst.pasta, atual)
        if (lido.assinatura) novo.dispensado = lido.assinatura
      }
    }
    await this.op.salvarPrefs(projeto.id, novo)
    return this.info(projeto)
  }

  /**
   * Antes de Jogar, com "preparar sozinho" ligado: prepara se o núcleo mudou desde a lista de
   * pipelines (estado parcial) e espera terminar. Qualquer falha da preparação não impede o jogo.
   */
  async prepararAntesDeJogar(projeto: Projeto): Promise<void> {
    const info = await this.info(projeto).catch(() => null)
    if (!info || info.modo !== 'preparar' || !info.prepararAntes || info.estado !== 'parcial')
      return
    try {
      await (
        await this.iniciarPreparo(projeto)
      ).acabou
    } catch {
      // Sem preparar, a partida compila o que faltar.
    }
  }

  /** Começa a preparação; o andamento chega por `notificar`. */
  async preparar(projeto: Projeto): Promise<AndamentoShaders> {
    return (await this.iniciarPreparo(projeto)).andamento
  }

  private async iniciarPreparo(projeto: Projeto): Promise<Rodando> {
    const ad = this.op.adaptador(projeto)
    const prep = ad.preparo
    if (!prep?.comando)
      throw new ErroShaders(`${projeto.nome} não prepara shaders pelo LauncherVI.`)
    if (this.rodando.has(projeto.id))
      throw new ErroShaders('A preparação dos shaders já está rodando.')
    const inst = await this.op.instalacao(projeto.id)
    if (!inst) throw new ErroShaders(`${projeto.nome} não está instalado.`)
    if (this.op.emOperacao(projeto.id))
      throw new ErroShaders('Espere a operação em andamento (download ou instalação) terminar.')
    if (this.op.jogando(projeto.id))
      throw new ErroShaders('Feche o jogo antes de preparar os shaders.')
    if (!(await existe(inst.pasta))) throw new ErroShaders('A pasta da instalação não existe mais.')
    const abertos = await this.op.processosNaPasta(inst.pasta, true)
    if (abertos.length)
      throw new ErroShaders(
        `Feche o jogo antes de preparar os shaders (aberto: ${abertos.join(', ')}).`
      )
    const pastaJogo = await this.op.pastaJogo()
    if (prep.precisaPastaJogo && !pastaJogo)
      throw new ErroShaders('Escolha a pasta do jogo (painel "Pasta do jogo") antes de preparar.')
    const prefs = await this.op.prefs(projeto.id)
    const lido = await this.lerEstado(ad, prep, inst.pasta, prefs)
    if (prep.precisaPartida && !lido.temLista)
      throw new ErroShaders(
        'Jogue uma vez antes: a preparação monta os pipelines que as partidas anotaram, e a 1ª partida é que faz essa lista.'
      )

    const sistema = ad.requisitosSistema?.length
      ? await (this.op.sistema ?? verificarSistema)(ad.requisitosSistema)
      : null
    if (sistema?.problemas.length)
      throw new ErroShaders(textoProblemas(projeto.nome, sistema.problemas))

    const comando = prep.comando(inst.pasta, {
      console: await this.op.console(projeto),
      pastaJogo,
      ...(sistema?.pwsh && { pwsh: sistema.pwsh }),
      threads: prefs.threads ?? 'padrao',
      nucleos: this.op.nucleos ?? availableParallelism()
    })
    const scriptInjetar = join(this.op.pastaLocal, 'tmp', 'preparar-shaders.ps1')
    if (comando.injetar) {
      await mkdir(join(this.op.pastaLocal, 'tmp'), { recursive: true })
      await writeFile(scriptInjetar, SCRIPT_INJETAR)
    }
    const log = await novoArquivoLog(
      this.op.pastaLocal,
      `shaders-${projeto.id}`,
      this.agora(),
      LOGS_POR_PROJETO
    )
    const inicio = this.agora()
    const andamento: AndamentoShaders = {
      projetoId: projeto.id,
      fase: 'rodando',
      iniciadoEm: inicio.toISOString(),
      log,
      etapa: prep.abreJanela ? 'Abrindo o jogo parado no menu' : 'Começando'
    }
    let acabou: (a: AndamentoShaders) => void = () => undefined
    const r: Rodando = {
      andamento,
      alvo: { raiz: undefined, desde: inicio, pasta: inst.pasta },
      parado: false,
      terminou: false,
      acabou: new Promise((ok) => (acabou = ok))
    }
    const aoLer = (linha: string): void => {
      if (prep.fim?.test(linha) && !r.terminou) {
        r.terminou = true
        void this.encerrarSeFicar(r)
      }
      const p = lerProgresso(linha)
      if (p) this.atualizar(r, p)
    }
    let proc: ProcessoIniciado
    try {
      proc = await (this.op.iniciar ?? iniciarComSaida)(
        comandoComInjecao(comando, scriptInjetar),
        log,
        prep.abreJanela,
        aoLer
      )
    } catch (e) {
      const falha: AndamentoShaders = {
        ...andamento,
        fase: 'falhou',
        encerradoEm: this.agora().toISOString(),
        mensagem: `Não deu para iniciar ${comando.descricao}: ${e instanceof Error ? e.message : String(e)}`
      }
      this.ultimos.set(projeto.id, falha)
      this.op.notificar(falha)
      throw new ErroShaders(falha.mensagem)
    }
    r.alvo.raiz = proc.pid
    this.rodando.set(projeto.id, r)
    this.op.notificar(r.andamento)
    if (prep.arquivoDeSaida) void this.acompanharArquivo(prep.arquivoDeSaida, inicio, r, aoLer)
    if (prep.arquivoDeProgresso) void this.acompanharProgresso(prep.arquivoDeProgresso, inicio, r)
    void proc.fim.then((codigo) => this.fim(projeto.id, r, codigo, lido.assinatura)).then(acabou)
    return r
  }

  /**
   * Lê o progresso de um arquivo de saída que o projeto grava (veja `arquivoDeSaida`), uma vez por
   * segundo, até a preparação acabar. Entrega cada linha nova a `aoLer`, como se viesse do processo.
   */
  private async acompanharArquivo(
    achar: (desde: Date) => Promise<string | null>,
    desde: Date,
    r: Rodando,
    aoLer: (linha: string) => void
  ): Promise<void> {
    let acabou = false
    void r.acabou.then(() => (acabou = true))
    let arquivo: string | null = null
    let lido = 0
    let resto = ''
    while (!acabou) {
      await new Promise((ok) => setTimeout(ok, this.op.intervaloSaidaMs ?? 1000))
      try {
        arquivo ??= await achar(desde)
        if (!arquivo) continue
        const tamanho = (await stat(arquivo)).size
        if (tamanho <= lido) continue
        const f = await open(arquivo, 'r')
        try {
          const buf = Buffer.alloc(tamanho - lido)
          const { bytesRead } = await f.read(buf, 0, buf.length, lido)
          lido += bytesRead
          const linhas = (resto + buf.subarray(0, bytesRead).toString('utf8')).split(/\r\n|\r|\n/)
          resto = linhas.pop() ?? ''
          for (const l of linhas) aoLer(l)
        } finally {
          await f.close()
        }
      } catch {
        // o arquivo some ou está travado por um instante: tenta de novo
      }
    }
  }

  /**
   * Relê uma vez por segundo o arquivo que o núcleo regrava com o andamento (veja
   * `arquivoDeProgresso`), até a preparação acabar. O que sobrou de antes desta preparação não conta.
   */
  private async acompanharProgresso(
    arq: NonNullable<PreparoShaders['arquivoDeProgresso']>,
    desde: Date,
    r: Rodando
  ): Promise<void> {
    let acabou = false
    void r.acabou.then(() => (acabou = true))
    let anterior = ''
    for (;;) {
      await new Promise((ok) => setTimeout(ok, this.op.intervaloSaidaMs ?? 1000))
      if (acabou) return
      try {
        const caminho = arq.caminho()
        // Folga de 2 s: o relógio do arquivo pode arredondar para baixo.
        if ((await stat(caminho)).mtimeMs < desde.getTime() - 2000) continue
        const texto = await readFile(caminho, 'utf8')
        if (acabou) return
        if (texto === anterior) continue
        anterior = texto
        const p = arq.ler(texto)
        if (p) this.atualizar(r, p)
      } catch {
        // ainda não existe ou está sendo trocado: tenta de novo
      }
    }
  }

  private atualizar(r: Rodando, p: ProgressoLido): void {
    const novo: AndamentoShaders = { ...r.andamento, ...p }
    // Etapa nova sem contagem: a contagem da anterior não vale para ela.
    if (p.etapa && p.feitos === undefined && p.total === undefined) {
      delete novo.feitos
      delete novo.total
    } else if (p.feitos === undefined) delete novo.feitos
    r.andamento = novo
    // Antes de começar de vez (linhas lidas enquanto iniciava), só guarda.
    if (this.rodando.get(r.andamento.projetoId) === r) this.op.notificar(novo)
  }

  /** Disse que terminou e não saiu: encerra a árvore para o jogo não seguir abrindo. */
  private async encerrarSeFicar(r: Rodando): Promise<void> {
    const limite = this.op.esperaFimMs ?? ESPERA_FIM_MS
    const saiu = await Promise.race([
      r.acabou.then(() => true),
      new Promise<boolean>((ok) => setTimeout(() => ok(false), limite))
    ])
    if (!saiu)
      await (this.op.processosPartida ?? processosPartida)('forcar', r.alvo).catch(() => [])
  }

  private async fim(
    projetoId: string,
    r: Rodando,
    codigo: number | null,
    assinatura: string | null
  ): Promise<AndamentoShaders> {
    const base: AndamentoShaders = { ...r.andamento, encerradoEm: this.agora().toISOString() }
    delete base.etapa
    let fim: AndamentoShaders
    if (r.parado)
      fim = {
        ...base,
        fase: 'parado',
        mensagem: 'Preparação parada. A próxima partida monta o que faltou.'
      }
    else if (codigo === 0 || r.terminou) {
      fim = { ...base, fase: 'concluido', mensagem: 'Shaders prontos.' }
      if (assinatura) {
        const prefs = await this.op.prefs(projetoId).catch(() => ({}))
        await this.op
          .salvarPrefs(projetoId, { ...prefs, preparadoCom: assinatura })
          .catch(() => undefined)
      }
    } else {
      fim = {
        ...base,
        fase: 'falhou',
        mensagem: `A preparação terminou com a saída ${codigo ?? '(encerrada)'}. A partida compila o que faltar.`
      }
      const final = ultimasLinhas(
        (await lerFim(r.andamento.log)).replace(/^> [^\n]*\n {2}\(em [^\n]*\)\n\n/, '')
      )
      if (final) fim.final = final
    }
    this.rodando.delete(projetoId)
    this.ultimos.set(projetoId, fim)
    this.op.notificar(fim)
    return fim
  }

  /**
   * Parar: com a janela do jogo aberta (larp com `LARP_PRELOAD`), pede para fechar e espera até
   * ~10 s, como o "Fechar jogo"; se não fechar, a tela pergunta antes de `forcarParada`. Sem janela
   * (tradutor ou precompile), encerra direto: não é o jogo e não deixa o Modo Seguro.
   */
  async parar(projeto: Projeto): Promise<ResultadoFechar> {
    const r = this.rodando.get(projeto.id)
    if (!r) return { fechou: true, abertos: [] }
    r.parado = true
    const listar = this.op.processosPartida ?? processosPartida
    const pedidos = (await listar('fechar', r.alvo)).filter((p) => p.janela).map((p) => p.pid)
    if (!pedidos.length) {
      await listar('forcar', r.alvo)
      return { fechou: true, abertos: [] }
    }
    const limite = Date.now() + (this.op.esperaFecharMs ?? ESPERA_FECHAR_MS)
    const intervalo = this.op.intervaloFecharMs ?? INTERVALO_FECHAR_MS
    for (;;) {
      await new Promise((ok) => setTimeout(ok, intervalo))
      const abertos = await listar('listar', r.alvo)
      if (!abertos.some((p) => pedidos.includes(p.pid))) return { fechou: true, abertos: [] }
      if (Date.now() >= limite)
        return { fechou: false, abertos: [...new Set(abertos.map((p) => p.nome))] }
    }
  }

  async forcarParada(projeto: Projeto): Promise<ResultadoAcao> {
    const r = this.rodando.get(projeto.id)
    if (!r) return { ok: true, mensagem: 'A preparação já tinha terminado.' }
    r.parado = true
    const listar = this.op.processosPartida ?? processosPartida
    const encerrados = await listar('forcar', r.alvo)
    return {
      ok: true,
      mensagem: encerrados.length
        ? `Encerrado à força: ${[...new Set(encerrados.map((p) => p.nome))].join(', ')}.`
        : 'A preparação já tinha terminado.'
    }
  }

  private async lerEstado(
    ad: Adapter,
    prep: PreparoShaders,
    pasta: string,
    prefs: PrefsShaders
  ): Promise<{ estado: EstadoShaders | null; assinatura: string | null; temLista: boolean }> {
    const cache = (await ad.pastasCache(pasta).catch(() => []))[0]
    if (!cache) return { estado: null, assinatura: null, temLista: false }
    return estadoCache(cache.caminho, caminhoExe(prep.exe, pasta), prefs.preparadoCom)
  }
}
