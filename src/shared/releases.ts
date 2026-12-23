// Tipos de releases trocados entre main e renderer.

export interface AssetGh {
  nome: string
  tamanho: number
  url: string
  /** Como a API do GitHub devolve, ex.: "sha256:abc..."; null quando não há. */
  digest: string | null
}

export interface ReleaseGh {
  tag: string
  nome: string
  preRelease: boolean
  publicadoEm: string
  /** Notas da release em markdown. */
  notas: string
  url: string
  assets: AssetGh[]
  /**
   * SHA-256 que o autor publicou num arquivo da própria release (nome do arquivo → hash). Só em
   * projeto com `fonte` e `checksum`, nas versões que o catálogo ainda não tem.
   */
  hashes?: Record<string, string>
}

/** De onde vieram os dados: rede, cache recente ou cache usado porque a rede falhou. */
export type OrigemDados = 'rede' | 'cache' | 'cache-offline'

export type FonteHash = 'api' | 'arquivo' | 'catalogo'

export interface InfoAsset {
  nome: string
  tamanho: number
  /** Onde baixar primeiro: o GitHub ou, quando a lista veio do espelho, o espelho. */
  url: string
  /**
   * Segunda opção se o download pela `url` falhar (o espelho ou o GitHub). Só existe com
   * `sha256`, porque o espelho nunca é usado sem o hash vindo do GitHub.
   */
  urlReserva?: string
  sha256: string | null
  fonteHash: FonteHash | null
  /**
   * Zip dividido: este asset é o zip inteiro que a junção das partes dá (`nome`, `sha256` e
   * `tamanho` do conjunto; `url` é a da primeira parte). Cada parte tem a própria url e hash,
   * em ordem numérica.
   */
  partes?: InfoAsset[]
}

export interface ResumoVariante {
  varianteId: string
  nome: string
  versao?: {
    tag: string
    nome: string
    preRelease: boolean
    publicadoEm: string
    notas: string
    url: string
  }
  asset?: InfoAsset
  assetAtualizacao?: InfoAsset
  /** Sem versão estável, mas existe em versão de teste (pre-release). */
  soEmTeste?: boolean
}

export interface ResumoProjeto {
  projetoId: string
  origem: OrigemDados
  buscadoEm: string
  aviso?: string
  /** Servidor do espelho quando a lista veio dele (o GitHub falhou), ex.: "git.larpcity.xyz". */
  espelho?: string
  incluirPreRelease: boolean
  variantes: ResumoVariante[]
}

/** Uma release do projeto na lista de versões (todas, estáveis e de teste). */
export interface VersaoPublicada {
  tag: string
  nome: string
  preRelease: boolean
  publicadoEm: string
  url: string
  /** Variantes que têm pacote completo nesta release. */
  variantes: string[]
}

export interface ListaVersoes {
  projetoId: string
  origem: OrigemDados
  buscadoEm: string
  aviso?: string
  /** Servidor do espelho quando a lista veio dele (o GitHub falhou). */
  espelho?: string
  /** Mais novas primeiro; só as que têm pacote de alguma variante. */
  versoes: VersaoPublicada[]
}
