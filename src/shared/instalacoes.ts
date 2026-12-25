// Instalações dos projetos (state.json), trocadas entre main e renderer.
import type { Adaptador } from './catalog'

export interface PastaAnterior {
  tag: string
  pasta: string
  /** Variante e data da versão guardada (ausentes em registros de antes de 14/12/2026). */
  varianteId?: string
  publicadoEm?: string
}

/** Versão que estava instalada antes da última troca (atualizar ou trocar de versão). */
export interface VersaoAntes {
  tag: string
  varianteId: string
  publicadoEm?: string
  /** Quando a troca foi feita. */
  em: string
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
  /** Versão de antes da última troca: o aviso de crash oferece voltar para ela por alguns dias. */
  trocaVersao?: VersaoAntes
  /** Versão que caiu e da qual o usuário voltou: "Atualizar para" não a oferece de novo. */
  pularVersao?: string
  /** Componentes extras escolhidos na instalação (VODKA: runtimes do get-runtimes.ps1). */
  componentes?: string[]
}

export interface InfoInstalacao extends Instalacao {
  /** Versão que o próprio projeto diz ter, quando ela difere da registrada (auto-update dele). */
  versaoNoDisco?: string
  /** A pasta sumiu do disco (apagada por fora do launcher). */
  pastaAusente?: boolean
}

/** Resultado de "Voltar à versão anterior" (aviso de crash). */
export type ResultadoVoltarVersao =
  /** A pasta da versão anterior estava guardada: a troca foi feita na hora. */
  | { baixando: false; tag: string; backup?: string; avisos: string[] }
  /** Sem a pasta guardada: a versão anterior está sendo baixada. */
  | { baixando: true; tag: string }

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

/** Projetos que dividem os mesmos saves e cache (%APPDATA%\app.skuza.vodka), contando o próprio. */
const MESMOS_DADOS: readonly string[] = ['vodka', 'vodka-continued']
export const comOsMesmosDados = (projetoId: string): readonly string[] =>
  MESMOS_DADOS.includes(projetoId) ? MESMOS_DADOS : [projetoId]
