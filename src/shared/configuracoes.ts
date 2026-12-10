// Configurações do launcher trocadas entre main e renderer.

export const IDIOMAS = ['pt-BR', 'en'] as const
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
  /** Há token do GitHub salvo (o valor nunca volta para o renderer). */
  temToken: boolean
  /** O token vem da variável LAUNCHERVI_GITHUB_TOKEN (e não do salvo). */
  tokenDaVariavel: boolean
  /** Há uma imagem de fundo escolhida pelo usuário (senão, o fundo desenhado do app). */
  temFundo: boolean
}

export interface ResultadoToken {
  /** Consultas por hora com o token (5000 num token comum). */
  limite: number
  restante: number
}
