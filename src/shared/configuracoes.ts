// Configurações do launcher trocadas entre main e renderer.

export const IDIOMAS = ['pt-BR', 'en', 'es'] as const
export type Idioma = (typeof IDIOMAS)[number]

/** Como a tela inicial mostra os projetos: cards em grade ou um embaixo do outro. */
export const VISUAIS_PROJETOS = ['grade', 'lista'] as const
export type VisualProjetos = (typeof VISUAIS_PROJETOS)[number]

export interface Configuracoes {
  /** Idioma da interface; null: segue o do sistema. */
  idioma: Idioma | null
  visualProjetos: VisualProjetos
  /** Pasta onde as próximas instalações são criadas (uma subpasta por projeto). */
  pastaInstalacao: string
  /** A pasta de instalação é a padrão (%LOCALAPPDATA%\LauncherVI\apps). */
  pastaInstalacaoPadrao: boolean
  /** Versões de teste para todos os projetos (cada projeto ainda pode mudar a sua). */
  preReleasePadrao: boolean
  /** Há uma imagem de fundo escolhida pelo usuário (senão, o fundo desenhado do app). */
  temFundo: boolean
  /** Contador de jogadores online ligado. */
  contadorOnline: boolean
  /** O launcher tem um servidor de contador configurado (senão a opção não aparece). */
  contadorDisponivel: boolean
  /** Mostrar a partida no Discord (Rich Presence). */
  discord: boolean
  /** O launcher tem uma Application do Discord configurada (senão a opção não aparece). */
  discordDisponivel: boolean
  /** Backup dos saves antes de cada Jogar, quando eles mudaram desde o último. */
  backupAntesDeJogar: boolean
  /** Launcher leve enquanto o jogo roda (prioridade baixa, EcoQoS, sem animações). */
  launcherLeve: boolean
  /** A primeira execução guiada ainda não foi concluída nem pulada. */
  guiaPendente: boolean
}
