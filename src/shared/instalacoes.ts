// Instalações dos projetos (state.json), trocadas entre main e renderer.
import type { Adaptador } from './catalog'

export interface PastaAnterior {
  tag: string
  pasta: string
}

export interface Instalacao {
  projetoId: string
  varianteId: string
  /** Versão instalada (tag da release). */
  tag: string
  /** Data de publicação da versão instalada (ausente em instalações antigas). */
  publicadoEm?: string
  /** Pasta da instalação atual. */
  pasta: string
  instaladoEm: string
  atualizadoEm?: string
  /** Versão anterior mantida como volta (quando a atualização usou uma pasta nova). */
  anterior?: PastaAnterior
  /** Componentes extras escolhidos na instalação (VODKA: runtimes do get-runtimes.ps1). */
  componentes?: string[]
}

export interface InfoInstalacao extends Instalacao {
  /** Versão que o próprio projeto diz ter, quando ela difere da registrada (auto-update dele). */
  versaoNoDisco?: string
  /** A pasta sumiu do disco (apagada por fora do launcher). */
  pastaAusente?: boolean
}

export interface OpcoesInstalar {
  /** Versão específica (tag); sem ela, a mais nova do canal escolhido. */
  tag?: string
  /** VODKA: runtimes do get-runtimes.ps1 além de D3D12 e SDL3. */
  componentes?: string[]
  /** Projeto instalado de onde copiar saves e configurações (só o de `COPIA_DE`). */
  copiarDe?: string
}

/**
 * De qual projeto cada adaptador sabe copiar saves e configurações na instalação
 * (Neo: do LarpCity, pelo copy-from-larp do próprio Neo).
 */
export const COPIA_DE: Partial<Record<Adaptador, string>> = { neo: 'larpcity' }

export interface OpcoesDesinstalar {
  /** Apaga também os saves (inclusive os backups); sem isso eles ficam no backup. */
  apagarSaves: boolean
  /**
   * Apaga também o cache fora da instalação (VODKA, Bandaid), menos o que outro programa de fora do
   * LauncherVI usa. Sem isso, ele fica no disco.
   */
  apagarCache?: boolean
}

export interface ResultadoDesinstalar {
  /** Pasta do backup dos saves, quando eles foram mantidos. */
  backup?: string
  /** Espaço liberado ao apagar o cache fora da instalação. */
  cacheApagadoBytes?: number
  avisos: string[]
}

/** Backup dos saves de um projeto (pasta em backups\<projeto>\<data>\). */
export interface InfoBackup {
  /** Nome da pasta do backup (o carimbo de data). */
  nome: string
  pasta: string
  criadoEm: string
  motivo: string
  /** Versões cujas pastas entraram no backup. */
  versoes: string[]
}

/** Runtimes que o get-runtimes.ps1 do VODKA aceita. D3D12 e SDL3 sempre vão. */
export const COMPONENTES_VODKA = ['DLSS', 'Streamline', 'MFG', 'FSR', 'DLSSRR', 'DLSSINT8'] as const
export const COMPONENTES_VODKA_BASE = ['D3D12', 'SDL3'] as const
