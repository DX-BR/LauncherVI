// Auto-update do próprio LauncherVI pelas releases do GitHub deste repo (electron-updater).
// Confere ao abrir e a cada 6 h, baixa sozinho e instala ao reiniciar (ou ao fechar o launcher).
import type { EstadoAtualizacao } from '@shared/atualizacao'

/** Repo onde o workflow publica o instalador (o mesmo `publish` do electron-builder.yml). */
export const REPO_LAUNCHER = { owner: 'DX-BR', repo: 'LauncherVI' } as const

const INTERVALO = 6 * 60 * 60 * 1000
const ESPERA_INICIAL = 5_000

/** O pedaço do `autoUpdater` do electron-updater que usamos (permite testar com um falso). */
export interface Updater {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  allowPrerelease: boolean
  allowDowngrade: boolean
  setFeedURL(opcoes: { provider: 'github'; owner: string; repo: string }): void
  checkForUpdates(): Promise<unknown>
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada evento traz um tipo
  on(evento: string, ouvinte: (...args: any[]) => void): unknown
}

export interface OpcoesAtualizador {
  updater: Updater
  versaoAtual: string
  /** false fora do app instalado: nada é verificado. */
  ativo: boolean
  notificar: (estado: EstadoAtualizacao) => void
  /** Motivo para não reiniciar agora (ex.: download em andamento); null libera. */
  impedimento: () => string | null
  agora?: () => Date
}

export class Atualizador {
  private estado: EstadoAtualizacao
  private verificando: Promise<void> | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  /** Com o launcher leve (jogo aberto), a checagem periódica espera; `pendente` marca a que ficou. */
  private pausado = false
  private pendente = false

  constructor(private readonly op: OpcoesAtualizador) {
    this.estado = { fase: op.ativo ? 'ocioso' : 'desativado', versaoAtual: op.versaoAtual }
    if (!op.ativo) return
    const u = op.updater
    u.autoDownload = true
    u.autoInstallOnAppQuit = true
    u.allowPrerelease = false
    u.allowDowngrade = false
    u.setFeedURL({ provider: 'github', ...REPO_LAUNCHER })

    u.on('checking-for-update', () => this.mudar({ fase: 'verificando', erro: undefined }))
    u.on('update-not-available', () =>
      this.mudar({ fase: 'atualizado', verificadoEm: this.agora(), versaoNova: undefined })
    )
    u.on('update-available', (info: { version: string }) =>
      this.mudar({
        fase: 'baixando',
        versaoNova: info.version,
        progresso: 0,
        verificadoEm: this.agora()
      })
    )
    u.on('download-progress', (p: { percent: number }) => {
      if (this.estado.fase === 'baixando') this.mudar({ progresso: Math.round(p.percent) })
    })
    u.on('update-downloaded', (info: { version: string }) =>
      this.mudar({ fase: 'pronta', versaoNova: info.version, progresso: 100 })
    )
    u.on('error', (e: Error) => {
      // Uma falha depois de baixar (ex.: na checagem seguinte) não desfaz a versão pronta.
      if (this.estado.fase === 'pronta') return
      this.mudar({ fase: 'erro', erro: traduzirErro(e), verificadoEm: this.agora() })
    })
  }

  obter(): EstadoAtualizacao {
    return { ...this.estado }
  }

  /** Primeira checagem logo depois de abrir e depois a cada 6 h. */
  iniciar(): void {
    if (!this.op.ativo || this.timer) return
    setTimeout(() => this.verificarSeLivre(), ESPERA_INICIAL)
    this.timer = setInterval(() => this.verificarSeLivre(), INTERVALO)
  }

  /** Pausa a checagem periódica (o launcher ficou leve) ou retoma, fazendo a que ficou para trás. */
  pausar(pausado: boolean): void {
    this.pausado = pausado
    if (!pausado && this.pendente) {
      this.pendente = false
      void this.verificar()
    }
  }

  private verificarSeLivre(): void {
    if (this.pausado) this.pendente = true
    else void this.verificar()
  }

  parar(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Consulta agora; com a versão já baixada ou baixando, não faz nada. */
  async verificar(): Promise<EstadoAtualizacao> {
    if (!this.op.ativo || this.estado.fase === 'pronta' || this.estado.fase === 'baixando')
      return this.obter()
    this.verificando ??= this.op.updater
      .checkForUpdates()
      .then(() => undefined)
      .catch(() => undefined) // o evento 'error' já registrou a falha
      .finally(() => {
        this.verificando = null
      })
    await this.verificando
    return this.obter()
  }

  /** Fecha o launcher, instala a versão baixada e abre de novo. */
  reiniciar(): void {
    if (this.estado.fase !== 'pronta') throw new Error('Nenhuma atualização do launcher pronta.')
    const motivo = this.op.impedimento()
    if (motivo) throw new Error(motivo)
    this.op.updater.quitAndInstall(true, true)
  }

  private agora(): string {
    return (this.op.agora?.() ?? new Date()).toISOString()
  }

  private mudar(parcial: Partial<EstadoAtualizacao>): void {
    const novo: EstadoAtualizacao = { ...this.estado, ...parcial }
    for (const k of Object.keys(novo) as (keyof EstadoAtualizacao)[]) {
      if (novo[k] === undefined) delete novo[k]
    }
    this.estado = novo
    this.op.notificar(this.obter())
  }
}

/** Mensagem curta para as falhas mais comuns do electron-updater. */
export function traduzirErro(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  if (/\b404\b/.test(msg) || /Not Found/i.test(msg))
    return 'Nenhuma versão do LauncherVI foi encontrada no GitHub.'
  if (/\b(401|403)\b/.test(msg))
    return 'O GitHub recusou a consulta (limite de consultas atingido). Tente de novo mais tarde.'
  if (/No published versions/i.test(msg)) return 'Ainda não há versão do LauncherVI publicada.'
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ERR_NAME_NOT_RESOLVED/i.test(msg))
    return 'Sem conexão com o GitHub para procurar atualizações do LauncherVI.'
  if (/sha512 checksum mismatch/i.test(msg))
    return 'A atualização baixada veio corrompida e foi descartada; ela será baixada de novo.'
  return msg.split('\n')[0]!.slice(0, 300)
}
