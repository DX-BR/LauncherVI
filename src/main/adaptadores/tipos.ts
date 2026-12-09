import type { Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import type { InfoAsset, ResumoVariante } from '@shared/releases'
import type { Executor } from '../instalacao/processos'

/** O que o adaptador recebe para trabalhar. */
export interface ContextoAdaptador {
  projeto: Projeto
  /** Pasta do jogo escolhida pelo usuário (null se ainda não escolheu). */
  pastaJogo: string | null
  executar: Executor
  etapa(texto: string): void
  avisar(texto: string): void
  /** Componentes extras escolhidos (VODKA). */
  componentes?: string[]
}

export type ModoAtualizacao = 'por-cima' | 'pasta-nova'

export interface PlanoAtualizacao {
  modo: ModoAtualizacao
  /** Pacote a baixar (completo ou de atualização). */
  asset: InfoAsset
  /** Por que esse caminho foi escolhido (aparece no log e nas mensagens). */
  motivo: string
}

/** Versão nova escolhida para atualizar: variante com versão e pacote. */
export type VersaoNova = ResumoVariante & {
  versao: NonNullable<ResumoVariante['versao']>
  asset: InfoAsset
}

export interface DadosAtualizacao {
  /** Pasta que fica com a versão nova. */
  pasta: string
  modo: ModoAtualizacao
  /** Pasta da versão antiga (só no modo "pasta-nova"; ela continua no disco). */
  anterior?: string
}

export type ConsoleJogo = 'series-s' | 'series-x'

/** Como iniciar o jogo (quem executa é a etapa 7). */
export interface ComandoJogo {
  arquivo: string
  args: string[]
  cwd: string
  env?: Record<string, string>
}

/** Lógica específica de cada projeto: o que fazer depois de extrair, ao atualizar e ao jogar. */
export interface Adapter {
  /** Pasta de dentro do zip que vira a raiz da instalação (`'auto'`: a pasta raiz única). */
  subpastaZip?: string
  /** Arquivos do pacote que, numa atualização por cima, não substituem os do usuário. */
  preservar: readonly string[]
  /** Escolhe entre atualizar por cima e instalar numa pasta nova. */
  planejarAtualizacao(inst: Instalacao, nova: VersaoNova): PlanoAtualizacao
  /** Depois de extrair numa pasta nova (primeira instalação). */
  install(ctx: ContextoAdaptador, pasta: string): Promise<void>
  /** Depois de extrair a versão nova (por cima ou numa pasta nova). */
  update(ctx: ContextoAdaptador, dados: DadosAtualizacao): Promise<void>
  /** Grava a pasta do jogo onde o projeto lê, quando dá para fazer sem perguntar nada. */
  configure(ctx: ContextoAdaptador, pasta: string): Promise<void>
  /** Comando que inicia o jogo. */
  launch(pasta: string, console: ConsoleJogo): ComandoJogo
  /** Limpeza extra além das pastas da instalação (que o instalador apaga). */
  uninstall(ctx: ContextoAdaptador, pastas: string[]): Promise<void>
  /** Saves e configurações do usuário, relativos à pasta da instalação (vão para o backup). */
  dataPaths(pasta: string): string[]
  /** Versão que o próprio pacote diz ter (para quem se atualiza sozinho). */
  lerVersao?(pasta: string): Promise<string | null>
}
