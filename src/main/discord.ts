import { randomUUID } from 'node:crypto'
import { connect, type Socket } from 'node:net'

/**
 * Application "LauncherVI" do Discord Developer Portal (o nome dela aparece no topo do card).
 * O ID é público (vai em toda presença). `LAUNCHERVI_DISCORD_ID` troca por outro nos testes; vazio
 * desliga a presença e a opção some de Configurações.
 */
export const DISCORD_CLIENT_ID = process.env['LAUNCHERVI_DISCORD_ID'] ?? '1582379161350180896'

/**
 * Imagens do card: `cover` é o asset enviado em Rich Presence > Art Assets; o ícone pequeno é o da
 * Application pelo CDN (trocar o ícone no portal muda o hash deste link).
 */
export const ICONE_DISCORD =
  'https://cdn.discordapp.com/app-icons/1582379161350180896/a276930df75400364c93b9c7929410fa.png'

/** O que mostrar enquanto a partida roda. */
export interface AtividadeJogo {
  projeto: string
  versao: string
  /** Começo da partida (ms desde 1970): o Discord mostra o cronômetro a partir daqui. */
  inicio: number
}

// Protocolo local do Discord: cada quadro é op (int32 LE), tamanho (int32 LE) e JSON em UTF-8.
const OP_HANDSHAKE = 0
const OP_FRAME = 1
const OP_CLOSE = 2
const OP_PING = 3
const OP_PONG = 4

export function quadro(op: number, dados: unknown): Buffer {
  const json = Buffer.from(JSON.stringify(dados), 'utf8')
  const cab = Buffer.alloc(8)
  cab.writeInt32LE(op, 0)
  cab.writeInt32LE(json.length, 4)
  return Buffer.concat([cab, json])
}

/** Separa os quadros completos do buffer; o que sobra espera mais bytes. */
export function lerQuadros(buf: Buffer): {
  quadros: { op: number; dados: unknown }[]
  resto: Buffer
} {
  const quadros: { op: number; dados: unknown }[] = []
  let pos = 0
  while (buf.length - pos >= 8) {
    const op = buf.readInt32LE(pos)
    const tam = buf.readInt32LE(pos + 4)
    if (buf.length - pos - 8 < tam) break
    const texto = buf.subarray(pos + 8, pos + 8 + tam).toString('utf8')
    let dados: unknown = null
    try {
      dados = JSON.parse(texto)
    } catch {
      // quadro estragado: ignora
    }
    quadros.push({ op, dados })
    pos += 8 + tam
  }
  return { quadros, resto: buf.subarray(pos) }
}

/** O pedido SET_ACTIVITY (null limpa a presença). */
export function pedidoAtividade(pid: number, a: AtividadeJogo | null): unknown {
  return {
    cmd: 'SET_ACTIVITY',
    args: {
      pid,
      ...(a && {
        activity: {
          details: `Port: ${a.projeto}`,
          ...(a.versao && { state: a.versao }),
          timestamps: { start: a.inicio },
          assets: {
            large_image: 'cover',
            large_text: 'Grand Theft Auto VI',
            small_image: ICONE_DISCORD,
            small_text: 'Grand Theft Auto VI'
          },
          instance: false
        }
      })
    },
    nonce: randomUUID()
  }
}

export interface OpcoesPresenca {
  clientId: string
  pid?: number
  /** Caminho do pipe `n` (0 a 9); troca nos testes. */
  pipe?: (n: number) => string
  /** Quanto esperar para tentar de novo quando o Discord não está aberto. */
  tentarDeNovoMs?: number
  registrar?: (linha: string) => void
}

/**
 * Rich Presence pelo pipe local do Discord, sem biblioteca. Só conecta enquanto há partida; sem o
 * Discord aberto, tenta de novo de tempos em tempos, sem erro nenhum na tela.
 */
export class PresencaDiscord {
  private sock: Socket | null = null
  private pronto = false
  private conectando = false
  private atividade: AtividadeJogo | null = null
  private ligado = true
  private espera: ReturnType<typeof setTimeout> | null = null
  private readonly pid: number

  constructor(private readonly op: OpcoesPresenca) {
    this.pid = op.pid ?? process.pid
  }

  get conectado(): boolean {
    return this.pronto
  }

  /** Atividade atual (null: nenhuma partida). */
  definir(a: AtividadeJogo | null): void {
    const igual =
      a === this.atividade ||
      (!!a &&
        !!this.atividade &&
        a.projeto === this.atividade.projeto &&
        a.versao === this.atividade.versao &&
        a.inicio === this.atividade.inicio)
    if (igual) return
    this.atividade = a
    this.sincronizar()
  }

  ligar(ativo: boolean): void {
    this.ligado = ativo
    this.sincronizar()
  }

  /** Limpa a presença e solta o pipe (ao sair do launcher). */
  fechar(): void {
    this.atividade = null
    this.ligado = false
    this.sincronizar()
  }

  private sincronizar(): void {
    const mostrar = this.ligado && !!this.op.clientId ? this.atividade : null
    if (!mostrar) {
      this.pararEspera()
      if (this.sock) {
        if (this.pronto) this.sock.write(quadro(OP_FRAME, pedidoAtividade(this.pid, null)))
        this.sock.end()
      }
      return
    }
    if (this.pronto && this.sock)
      this.sock.write(quadro(OP_FRAME, pedidoAtividade(this.pid, mostrar)))
    else void this.conectar()
  }

  private pararEspera(): void {
    if (this.espera) clearTimeout(this.espera)
    this.espera = null
  }

  private tentarDepois(): void {
    if (this.espera || !this.atividade || !this.ligado) return
    this.espera = setTimeout(() => {
      this.espera = null
      this.sincronizar()
    }, this.op.tentarDeNovoMs ?? 20_000)
    this.espera.unref?.()
  }

  private async conectar(): Promise<void> {
    if (this.conectando || this.sock) return
    this.conectando = true
    try {
      const pipe = this.op.pipe ?? ((n: number) => `\\\\?\\pipe\\discord-ipc-${n}`)
      for (let n = 0; n < 10; n++) {
        const sock = await abrir(pipe(n))
        if (!sock) continue
        this.usar(sock)
        return
      }
      this.tentarDepois()
    } finally {
      this.conectando = false
    }
  }

  private usar(sock: Socket): void {
    this.sock = sock
    let buf: Buffer = Buffer.alloc(0)
    sock.on('data', (b: Buffer) => {
      const r = lerQuadros(Buffer.concat([buf, b]))
      buf = r.resto
      for (const q of r.quadros) this.receber(sock, q.op, q.dados)
    })
    sock.on('error', () => undefined)
    sock.on('close', () => {
      if (this.sock !== sock) return
      this.sock = null
      this.pronto = false
      this.tentarDepois()
    })
    sock.write(quadro(OP_HANDSHAKE, { v: 1, client_id: this.op.clientId }))
  }

  private receber(sock: Socket, op: number, dados: unknown): void {
    const d = (dados ?? {}) as { evt?: string; cmd?: string; message?: string; data?: unknown }
    if (op === OP_PING) sock.write(quadro(OP_PONG, dados))
    else if (op === OP_CLOSE) {
      this.op.registrar?.(`discord: conexão recusada (${d.message ?? 'sem motivo'})`)
      sock.end()
    } else if (op === OP_FRAME && d.cmd === 'DISPATCH' && d.evt === 'READY') {
      this.pronto = true
      this.sincronizar()
    } else if (op === OP_FRAME && d.evt === 'ERROR')
      this.op.registrar?.(`discord: ${JSON.stringify(d.data ?? d)}`)
  }
}

/** Conecta no pipe; null se não houver ninguém ouvindo. */
function abrir(caminho: string): Promise<Socket | null> {
  return new Promise((resolve) => {
    const sock = connect(caminho)
    sock.once('connect', () => {
      sock.removeAllListeners('error')
      resolve(sock)
    })
    sock.once('error', () => {
      sock.destroy()
      resolve(null)
    })
  })
}
