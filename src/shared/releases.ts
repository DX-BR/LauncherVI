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
}

/** De onde vieram os dados: rede, cache recente ou cache usado porque a rede falhou. */
export type OrigemDados = 'rede' | 'cache' | 'cache-offline'

export type FonteHash = 'api' | 'arquivo'

export interface InfoAsset {
  nome: string
  tamanho: number
  url: string
  sha256: string | null
  fonteHash: FonteHash | null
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
  incluirPreRelease: boolean
  variantes: ResumoVariante[]
}
