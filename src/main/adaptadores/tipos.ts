import type { FabricanteGpu, Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import type { InfoAsset, ResumoVariante } from '@shared/releases'
import type { ConsoleJogo, ModoJogo } from '@shared/jogo'
import type { ThreadsShaders } from '@shared/shaders'
import type { Executor } from '../instalacao/processos'
import type { RequisitoSistema } from '../sistema/requisitos'

/** O que o adaptador recebe para trabalhar. */
export interface ContextoAdaptador {
  projeto: Projeto
  /** Pasta do jogo escolhida pelo usuário (null se ainda não escolheu). */
  pastaJogo: string | null
  executar: Executor
  etapa(texto: string): void
  avisar(texto: string): void
  /** Fabricante da placa de vídeo principal (null se não deu para detectar). */
  gpu?: FabricanteGpu | 'outro' | null
  /** Componentes extras escolhidos (VODKA). */
  componentes?: string[]
  /**
   * Pasta da instalação de outro projeto de onde copiar saves e configurações na primeira
   * instalação (Neo: a do LarpCity, veja `COPIA_DE`).
   */
  copiarDe?: string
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

export type { ConsoleJogo, ModoJogo }

/** Como iniciar o jogo. `.ps1` roda pelo Windows PowerShell, sem janela. */
export interface ComandoJogo {
  arquivo: string
  args: string[]
  cwd: string
  env?: Record<string, string>
  /** O que aparece na tela (ex.: "series-s.cmd"). */
  descricao: string
  /** O código de saída é o do jogo (e não o de um launcher que abre o jogo e fecha). */
  codigoDoJogo: boolean
}

export interface OpcoesLancamento {
  console: ConsoleJogo
  modo: ModoJogo
  /** Pasta do jogo válida (null se não escolhida). */
  pastaJogo: string | null
  /** Caminho do `pwsh.exe` (PowerShell 7), preenchido quando o adaptador pede `pwsh`. */
  pwsh?: string
}

/** Configuração interativa do próprio projeto, aberta num terminal visível. */
export interface ConfiguracaoInterativa {
  /** Script relativo à pasta da instalação (ex.: configure.cmd). */
  arquivo: string
  args(pastaJogo: string | null): string[]
  /** O que ainda falta configurar; null quando está tudo pronto. */
  pendente(pasta: string): Promise<string | null>
}

/**
 * Programa do pacote, relativo à pasta da instalação. Função quando o nome muda de uma versão para
 * outra (VIctory Suspect); quem usa passa por `caminhoExe`.
 */
export type ExeNucleo = string | ((pasta: string) => string)

/** Programa de linha de comando do pacote (larp.exe, clancy.exe). */
export interface Ferramenta {
  /** Relativo à pasta da instalação. */
  exe: ExeNucleo
  /** Aceita `nv-profile --mb <N>` (ajuste do shader heap da NVIDIA). */
  nvProfile: boolean
  /**
   * Shader heap que o núcleo exige em qualquer placa, com os argumentos a mais do `nv-profile`.
   * Ausente: 1024 ou 2048 MB conforme a memória da placa, sem argumentos a mais.
   */
  shaderHeap?: { mb: number; args: string[] }
  /** Aceita `zip-logs`. */
  zipLogs: boolean
  /**
   * O núcleo só escreve o log na saída (que o LauncherVI guarda), e o `zip-logs` só junta os `.log`
   * da `logs\` ao lado do exe: os últimos vão para lá enquanto ele roda.
   */
  logsNaSaida?: boolean
  /**
   * Ambiente com que o projeto roda o jogo (o `zip-logs` procura os logs nele). Ausente: o dos
   * scripts do larp, `data\` e `cache\` na instalação.
   */
  ambiente?(pasta: string): Record<string, string>
}

/** Andamento lido de um arquivo do projeto (o que não vier fica como estava). */
export interface ProgressoArquivo {
  etapa?: string
  feitos?: number
  total?: number
}

export interface OpcoesPreparo {
  /** Console da última partida (o mesmo que a partida usa). */
  console: ConsoleJogo
  /** Pasta do jogo válida (null se não escolhida). */
  pastaJogo: string | null
  /** Caminho do `pwsh.exe` (PowerShell 7), preenchido quando o adaptador pede `pwsh`. */
  pwsh?: string
  /** `maximo`: todas as threads lógicas; `padrao`: o que o projeto escolhe sozinho. */
  threads: ThreadsShaders
  /** Threads lógicas do processador. */
  nucleos: number
}

/** Comando da preparação de shaders. */
export interface ComandoPreparo extends ComandoJogo {
  /**
   * Variáveis que o script do projeto apagaria (o `launch.ps1` do larp limpa todas as `LARP_*`):
   * entram logo antes de ele abrir o núcleo, com o resto do ambiente igual ao da partida.
   */
  injetar?: Record<string, string>
}

/**
 * Preparar shaders fora da partida (PLANO_RECURSOS etapa 6). O estado (frio, parcial, quente) vem da
 * lista de pipelines na primeira pasta de `pastasCache` comparada com o núcleo.
 */
export interface PreparoShaders {
  /** Núcleo do projeto, relativo à instalação: quando ele muda, o cache fica velho. */
  exe: ExeNucleo
  /** Só monta o que partidas anteriores anotaram (`LARP_PRELOAD`, `precompile`): antes da 1ª, nada. */
  precisaPartida: boolean
  /** Abre a janela do jogo (parada no menu), que fecha sozinha ao terminar. */
  abreJanela: boolean
  /** Precisa da pasta do jogo escolhida. */
  precisaPastaJogo: boolean
  /** Comando que prepara; ausente: o launcher do projeto prepara sozinho antes de jogar. */
  comando?(pasta: string, op: OpcoesPreparo): ComandoPreparo
  /**
   * O script do projeto não repassa a saída do núcleo (o PREPARE_AMD.ps1 manda tudo para um arquivo
   * de log e só mostra a última linha no fim): devolve esse arquivo (o mais novo, de `desde` em
   * diante) para o LauncherVI acompanhar o progresso por ele. Null: ainda não existe.
   */
  arquivoDeSaida?(desde: Date): Promise<string | null>
  /**
   * O núcleo só conta o andamento num arquivo que regrava inteiro a cada passo (VIctory Suspect), e
   * não na saída: o LauncherVI relê esse arquivo durante a preparação.
   */
  arquivoDeProgresso?: {
    caminho(): string
    ler(texto: string): ProgressoArquivo | null
  }
  /** Linha da saída que diz que terminou: se o processo não sair sozinho, o LauncherVI encerra. */
  fim?: RegExp
}

/** Pasta de cache de um projeto (shaders, pipelines etc.): pode ser limpa sem perder saves. */
export interface PastaCache {
  /** Caminho absoluto. */
  caminho: string
  /** O que aparece na tela (ex.: "Shaders e pipelines", "Cache do VODKA"). */
  rotulo: string
  /** Fica fora da pasta da instalação (sobrevive à desinstalação). */
  externa: boolean
  /** Usada por mais de uma coisa (ex.: o vodka-launcher e o modo direto, ou o larp original). */
  compartilhada?: boolean
}

/** Pasta de saves fora da instalação. */
export interface SavesExternos {
  /** Caminho absoluto. */
  caminho: string
  /** Nome da pasta dentro do backup (único entre os saves externos do projeto). */
  nome: string
  /**
   * A pasta é do LauncherVI (ex.: dados\bandaid\data) e sai quando o usuário desinstala apagando os
   * saves. Sem isso (pasta escolhida pelo usuário), ela só entra no backup.
   */
  doLauncher: boolean
}

/** Lógica específica de cada projeto: o que fazer depois de extrair, ao atualizar e ao jogar. */
export interface Adapter {
  /** Pasta de dentro do zip que vira a raiz da instalação (`'auto'`: a pasta raiz única). */
  subpastaZip?: string
  /** Arquivos do pacote que, numa atualização por cima, não substituem os do usuário. */
  preservar: readonly string[]
  /**
   * O `update` em pasta nova já traz os saves da pasta anterior. Sem isso, quando o instalador
   * força uma pasta nova (voltar de versão, trocar de variante), ele copia os `dataPaths`.
   */
  migraPastaNova?: boolean
  /** Escolhe entre atualizar por cima e instalar numa pasta nova. */
  planejarAtualizacao(inst: Instalacao, nova: VersaoNova): PlanoAtualizacao
  /** Depois de extrair numa pasta nova (primeira instalação). */
  install(ctx: ContextoAdaptador, pasta: string): Promise<void>
  /** Depois de extrair a versão nova (por cima ou numa pasta nova). */
  update(ctx: ContextoAdaptador, dados: DadosAtualizacao): Promise<void>
  /** Grava a pasta do jogo onde o projeto lê, quando dá para fazer sem perguntar nada. */
  configure(ctx: ContextoAdaptador, pasta: string): Promise<void>
  /** Consoles para escolher ao jogar (vazio: o launcher do projeto escolhe). */
  consoles: readonly ConsoleJogo[]
  /** Jeitos de iniciar (VODKA); ausente: só um. */
  modos?: readonly ModoJogo[]
  /** Sem a pasta do jogo não dá para jogar no modo dado (o projeto não pergunta sozinho). */
  precisaPastaJogo(modo: ModoJogo): boolean
  /**
   * O que precisa estar instalado no Windows para jogar e preparar shaders (PowerShell 7, Visual
   * C++). O LauncherVI confere antes e recusa com o link de instalação se faltar.
   */
  requisitosSistema?: readonly RequisitoSistema[]
  /** Comando que inicia o jogo. */
  launch(pasta: string, op: OpcoesLancamento): ComandoJogo
  configuracao?: ConfiguracaoInterativa
  ferramenta?: Ferramenta
  /** Preparar shaders antes de jogar; ausente: o projeto não tem como (Clancy, Bandaid...). */
  preparo?: PreparoShaders
  /**
   * settings.ini do larp (absoluto), editado na aba Configurações do LauncherVI. Ausente: o projeto
   * configura pelo launcher próprio (Clancy, VODKA).
   */
  settingsJogo?(pasta: string): Promise<string>
  /** Pastas de logs, da mais útil para a menos (absolutas). */
  pastasLogs(pasta: string): string[]
  /** Limpeza extra além das pastas da instalação (que o instalador apaga). */
  uninstall(ctx: ContextoAdaptador, pastas: string[]): Promise<void>
  /** Saves e configurações do usuário, relativos à pasta da instalação (vão para o backup). */
  dataPaths(pasta: string): string[]
  /** Pastas de cache que o projeto usa (absolutas); só essas podem ser limpas. */
  pastasCache(pasta: string): Promise<PastaCache[]>
  /**
   * Por que uma pasta de cache externa deve ficar no disco ao desinstalar (usada por um programa
   * de fora do LauncherVI), ou null se ela pode sair. `pastas`: as da instalação que vai sair.
   * Ausente: todas as externas podem sair.
   */
  cacheFicaAoDesinstalar?(cache: PastaCache, pastas: string[]): Promise<string | null>
  /** Saves fora da pasta da instalação (entram no backup). */
  savesExternos?(pasta: string): Promise<SavesExternos[]>
  /**
   * Pasta de dados do larp (LARP_DATA_DIR), onde ficam `7952987A\saves` e o settings.ini.
   * Ausente: `data\` dentro da instalação.
   */
  pastaDados?(pasta: string): Promise<string>
  /** Versão que o próprio pacote diz ter (para quem se atualiza sozinho). */
  lerVersao?(pasta: string): Promise<string | null>
  /**
   * Pasta `mods` que o núcleo carrega (PLANO_RECURSOS etapa 12): os `.dll`/`.asi` do topo dela, a
   * não ser com `semMods` = 1. Ausente: sem gerenciador de mods (MiniXS).
   */
  mods?: ModsProjeto
}

/** Onde ficam os mods de um projeto. */
export interface ModsProjeto {
  /** Pasta `mods` absoluta a partir da pasta da instalação. */
  pasta(pasta: string): string
  /**
   * Onde ficam os `.dll`/`.asi` dos mods desligados, quando o launcher do projeto já tem uma pasta
   * para isso (Tequila: `mods_off`, ao lado da `mods`). Ausente: `mods\.launchervi-desligados`.
   */
  desligados?(pasta: string): string
  /**
   * O launcher do projeto desliga um mod pondo `.disabled` no nome do arquivo (VODKA), e o LauncherVI
   * faz igual para os dois concordarem. Devolve a pasta em que os desligados ficavam até a 1.18.1
   * (`mods_off`), que ainda é lida.
   */
  desligadosComSufixo?(pasta: string): string
  /** Outras pastas que o núcleo também carrega (ex.: %LOCALAPPDATA%\larp\mods). */
  extras?(): string[]
  /** Variável que desliga os mods do núcleo (padrão: LARP_NO_MODS). */
  variavelSemMods?: string
}
