// Avisa o servidor do contador que este launcher está aberto (e se está jogando) e guarda a conta.
// Sem conexão aberta: um aviso ao ligar, quando o jogo abre ou fecha e a cada 30 s; cada aviso
// volta com a conta. Ao desligar (ou fechar o launcher) manda "saí".
import { z } from 'zod'
import type { ContaOnline } from '@shared/contador'

/** Endereço do online.php. Vazio: contador desligado. A variável troca o servidor (testes no dev). */
export const URL_CONTADOR =
  process.env['LAUNCHERVI_CONTADOR_URL'] ?? 'https://daniloreis.dev/LauncherVI/online.php'

/**
 * Endereço do releases.php (intermediário da API de releases do GitHub), na mesma pasta do
 * online.php. Vazio: sem intermediário. A variável troca o servidor (testes no dev).
 */
export const URL_RELEASES =
  process.env['LAUNCHERVI_RELEASES_URL'] ??
  (URL_CONTADOR ? URL_CONTADOR.replace(/[^/]*$/, 'releases.php') : '')

const INTERVALO_MS = 30_000
const TEMPO_LIMITE_MS = 8_000

const contaSchema = z.object({
  online: z.number().int().nonnegative(),
  jogando: z.number().int().nonnegative(),
  projetos: z.record(z.string(), z.number().int().nonnegative()).catch({})
})

export interface OpcoesContador {
  url: string
  /** Código anônimo deste PC (32 hex). */
  id: string
  /** A conta mudou (null: desligado ou sem resposta do servidor). */
  notificar: (conta: ContaOnline | null) => void
  fetch?: typeof fetch
  intervaloMs?: number
}

export class Contador {
  private projeto: string | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private ultima: ContaOnline | null = null
  private falhas = 0

  constructor(private readonly op: OpcoesContador) {}

  get ligado(): boolean {
    return this.timer !== null
  }

  conta(): ContaOnline | null {
    return this.ultima
  }

  ligar(): void {
    if (this.timer || !this.op.url) return
    this.timer = setInterval(() => void this.avisar(), this.op.intervaloMs ?? INTERVALO_MS)
    void this.avisar()
  }

  /** Para os avisos e manda "saí" (sem esperar mais que o tempo limite). */
  async desligar(): Promise<void> {
    if (!this.timer) return
    clearInterval(this.timer)
    this.timer = null
    this.falhas = 0
    this.mudar(null)
    await this.enviar({ sair: true })
  }

  /** O jogo aberto agora (null: nenhum). Avisa na hora se mudou. */
  definirJogo(projeto: string | null): void {
    if (projeto === this.projeto) return
    this.projeto = projeto
    if (this.timer) void this.avisar()
  }

  private async avisar(): Promise<void> {
    const conta = await this.enviar({})
    // Desligou enquanto o aviso ia: a resposta já não vale.
    if (!this.timer) return
    // Uma falha solta mantém a última conta; só some depois de 3 seguidas.
    this.falhas = conta ? 0 : this.falhas + 1
    if (conta || this.falhas >= 3) this.mudar(conta)
  }

  private async enviar(extra: { sair?: boolean }): Promise<ContaOnline | null> {
    try {
      const resposta = await (this.op.fetch ?? fetch)(this.op.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: this.op.id,
          projeto: this.projeto,
          jogando: this.projeto !== null,
          ...extra
        }),
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS)
      })
      if (!resposta.ok) return null
      const r = contaSchema.safeParse(await resposta.json())
      return r.success ? r.data : null
    } catch {
      return null
    }
  }

  private mudar(conta: ContaOnline | null): void {
    if (JSON.stringify(conta) === JSON.stringify(this.ultima)) return
    this.ultima = conta
    this.op.notificar(conta)
  }
}
