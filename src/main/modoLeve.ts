// Launcher leve durante a partida: enquanto o jogo roda e a janela do launcher está sem foco, os
// processos do launcher ficam com prioridade baixa e no modo de eficiência do Windows (EcoQoS), a
// tela para as animações e as buscas periódicas esperam. Minimizado, o launcher também devolve a
// memória (working set). Tudo volta quando a janela ganha foco ou a partida termina.
import { spawn } from 'node:child_process'
import { constants, getPriority, setPriority } from 'node:os'
import { ambienteFilho } from './instalacao/processos'

/** Processo do launcher (o principal e os do Chromium: tela, GPU, utilitários). */
export interface ProcessoLauncher {
  pid: number
  principal: boolean
}

/** O que o Windows faz com os processos: `leve` liga o EcoQoS, `normal` devolve ao sistema. */
export type AcaoSistema = 'leve' | 'normal' | 'aparar'

/** CPU (% de um núcleo, somando os processos, desde a medida anterior) e RAM (MB) do launcher. */
export interface Medida {
  cpu: number
  ramMb: number
}

export interface OpcoesModoLeve {
  processos: () => ProcessoLauncher[]
  /** Muda a prioridade (o principal fica "abaixo do normal" para continuar atendendo a tela). */
  prioridade: (pid: number, nivel: 'baixa' | 'abaixo' | 'normal') => void
  sistema: (acao: AcaoSistema, pids: number[]) => Promise<void>
  /** Avisa a tela e as buscas periódicas. */
  aoMudar: (leve: boolean) => void
  medir: () => Medida
  registrar: (linha: string) => void
  /** Sem foco por quanto tempo antes de ficar leve (alt+tab rápido não conta). */
  esperaMs?: number
  /** Quanto depois de ficar leve (ou de aparar) mede de novo. */
  medirDepoisMs?: number
}

const ESPERA_MS = 3_000
const MEDIR_DEPOIS_MS = 30_000

export class ModoLeve {
  private ativo = true
  private jogando = false
  private focada = true
  private minimizada = false
  private _leve = false
  private aparada = false
  private espera: ReturnType<typeof setTimeout> | null = null
  private medicao: ReturnType<typeof setTimeout> | null = null
  /** Fila das chamadas ao Windows: uma de cada vez, na ordem. */
  private fila: Promise<void> = Promise.resolve()

  constructor(private readonly op: OpcoesModoLeve) {}

  get leve(): boolean {
    return this._leve
  }

  /** A opção em Configurações. */
  definirAtivo(ativo: boolean): void {
    this.ativo = ativo
    this.avaliar()
  }

  definirJogando(jogando: boolean): void {
    this.jogando = jogando
    this.avaliar()
  }

  definirJanela(estado: { focada: boolean; minimizada: boolean }): void {
    this.focada = estado.focada && !estado.minimizada
    this.minimizada = estado.minimizada
    if (!this.minimizada) this.aparada = false
    this.avaliar()
  }

  /** Espera as chamadas ao Windows terminarem (testes e saída). */
  async ocioso(): Promise<void> {
    await this.fila
  }

  private deveSerLeve(): boolean {
    return this.ativo && this.jogando && !this.focada
  }

  private avaliar(): void {
    if (!this.deveSerLeve()) {
      this.cancelarEspera()
      if (this._leve) this.voltar()
      return
    }
    if (this._leve) {
      if (this.minimizada && !this.aparada) this.aparar()
      return
    }
    if (this.espera) return
    // Zera a CPU acumulada: a próxima medida ("antes") cobre só esta espera, ainda sem o modo leve.
    this.op.medir()
    this.espera = setTimeout(() => {
      this.espera = null
      if (this.deveSerLeve() && !this._leve) this.entrar()
    }, this.op.esperaMs ?? ESPERA_MS)
  }

  private entrar(): void {
    const antes = this.op.medir()
    this._leve = true
    const processos = this.op.processos()
    for (const p of processos) this.mudarPrioridade(p.pid, p.principal ? 'abaixo' : 'baixa')
    this.chamar('leve', processos)
    this.op.aoMudar(true)
    this.op.registrar(`leve: antes ${texto(antes)}`)
    if (this.minimizada) this.aparar()
    else this.medirDepois('leve')
  }

  private aparar(): void {
    this.aparada = true
    const antes = this.op.medir()
    this.chamar('aparar', this.op.processos())
    this.op.registrar(`minimizado: antes de devolver a memória ${texto(antes)}`)
    this.medirDepois('minimizado')
  }

  private voltar(): void {
    this._leve = false
    this.aparada = false
    this.cancelarMedicao()
    // Mede antes de listar os processos: a lista também zera a contagem de CPU do Electron.
    this.op.registrar(`normal: ${texto(this.op.medir())}`)
    const processos = this.op.processos()
    for (const p of processos) this.mudarPrioridade(p.pid, 'normal')
    this.chamar('normal', processos)
    this.op.aoMudar(false)
  }

  private medirDepois(rotulo: string): void {
    this.cancelarMedicao()
    this.medicao = setTimeout(() => {
      this.medicao = null
      if (this._leve) this.op.registrar(`${rotulo}: depois ${texto(this.op.medir())}`)
    }, this.op.medirDepoisMs ?? MEDIR_DEPOIS_MS)
  }

  private mudarPrioridade(pid: number, nivel: 'baixa' | 'abaixo' | 'normal'): void {
    try {
      this.op.prioridade(pid, nivel)
    } catch {
      // Processo que acabou de sair: nada a fazer.
    }
  }

  private chamar(acao: AcaoSistema, processos: ProcessoLauncher[]): void {
    const pids = processos.map((p) => p.pid)
    this.fila = this.fila.then(() =>
      this.op.sistema(acao, pids).catch((e: unknown) => {
        this.op.registrar(`${acao}: falhou (${e instanceof Error ? e.message : String(e)})`)
      })
    )
  }

  private cancelarEspera(): void {
    if (this.espera) clearTimeout(this.espera)
    this.espera = null
  }

  private cancelarMedicao(): void {
    if (this.medicao) clearTimeout(this.medicao)
    this.medicao = null
  }

  /** Para os timers (ao fechar o launcher). */
  fechar(): void {
    this.cancelarEspera()
    this.cancelarMedicao()
  }
}

function texto(m: Medida): string {
  return `CPU ${m.cpu.toFixed(1)}% RAM ${Math.round(m.ramMb)} MB`
}

/**
 * Prioridade pelo Node: baixa = ociosa (IDLE), abaixo = abaixo do normal. `normal` devolve a que o
 * processo tinha antes se ela era maior (o Chromium deixa o processo da GPU acima do normal), senão
 * a normal: o Chromium já baixa sozinho o processo da tela quando a janela perde o foco, e essa
 * prioridade baixa não pode voltar com a janela em foco.
 */
export function criarPrioridadeWindows(): OpcoesModoLeve['prioridade'] {
  const p = constants.priority
  const originais = new Map<number, number>()
  return (pid, nivel) => {
    if (nivel === 'normal') {
      // No Node, número menor é prioridade maior.
      const original = Math.min(originais.get(pid) ?? p.PRIORITY_NORMAL, p.PRIORITY_NORMAL)
      originais.delete(pid)
      setPriority(pid, original)
      return
    }
    if (!originais.has(pid)) originais.set(pid, getPriority(pid))
    setPriority(pid, nivel === 'baixa' ? p.PRIORITY_LOW : p.PRIORITY_BELOW_NORMAL)
  }
}

/**
 * EcoQoS (SetProcessInformation com ProcessPowerThrottling, EXECUTION_SPEED) e devolver a memória
 * (K32EmptyWorkingSet). `normal` tira o controle do launcher e deixa o Windows decidir de novo.
 */
const SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class LviLeve {
  [StructLayout(LayoutKind.Sequential)]
  struct Throttling { public uint Version; public uint ControlMask; public uint StateMask; }
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint acesso, bool herdar, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool SetProcessInformation(IntPtr h, int classe, ref Throttling info, int tamanho);
  [DllImport("kernel32.dll")] static extern bool K32EmptyWorkingSet(IntPtr h);
  public static bool Eco(int pid, bool ligar) {
    IntPtr h = OpenProcess(0x0200, false, pid);
    if (h == IntPtr.Zero) return false;
    Throttling t = new Throttling();
    t.Version = 1;
    t.ControlMask = ligar ? 1u : 0u;
    t.StateMask = ligar ? 1u : 0u;
    try { return SetProcessInformation(h, 4, ref t, Marshal.SizeOf(typeof(Throttling))); } finally { CloseHandle(h); }
  }
  public static bool Aparar(int pid) {
    IntPtr h = OpenProcess(0x0500, false, pid);
    if (h == IntPtr.Zero) return false;
    try { return K32EmptyWorkingSet(h); } finally { CloseHandle(h); }
  }
}
'@
$ok = 0
foreach ($p in $env:LVI_PIDS.Split(',')) {
  $id = [int]$p
  if ($env:LVI_ACAO -eq 'aparar') { if ([LviLeve]::Aparar($id)) { $ok++ } }
  elseif ([LviLeve]::Eco($id, $env:LVI_ACAO -eq 'leve')) { $ok++ }
}
[Console]::Out.Write($ok)
`

/** Chama o Windows pelo PowerShell (sem janela); fora do Windows, nada. */
export function sistemaWindows(acao: AcaoSistema, pids: number[]): Promise<void> {
  if (process.platform !== 'win32' || !pids.length) return Promise.resolve()
  const codificado = Buffer.from(SCRIPT, 'utf16le').toString('base64')
  return new Promise((resolve, reject) => {
    let saida = ''
    const filho = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', codificado],
      {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
        env: ambienteFilho({ LVI_ACAO: acao, LVI_PIDS: pids.join(',') })
      }
    )
    filho.stdout.on('data', (b: Buffer) => (saida += b.toString('utf8')))
    filho.once('error', reject)
    filho.once('close', () =>
      Number(saida.trim()) > 0
        ? resolve()
        : reject(new Error(`o Windows não aceitou em nenhum dos ${pids.length} processos`))
    )
  })
}
