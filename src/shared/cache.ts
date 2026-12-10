// Cache dos projetos (shaders, pipelines) e espaço da versão anterior, trocados entre main e renderer.

export interface InfoPastaCache {
  caminho: string
  rotulo: string
  /** Fica fora da pasta da instalação. */
  externa: boolean
  /** Usada por mais de uma coisa (ex.: o vodka-launcher e o modo direto). */
  compartilhada?: boolean
  /** Externa que fica no disco ao desinstalar (usada por um programa de fora do LauncherVI). */
  ficaAoDesinstalar?: boolean
  /** 0 quando a pasta não existe. */
  bytes: number
  arquivos: number
  existe: boolean
}

export interface InfoCache {
  projetoId: string
  pastas: InfoPastaCache[]
  /** Soma das pastas de cache (sem a versão anterior). */
  totalBytes: number
  /** Versão anterior guardada como volta (a pasta inteira), quando ela ainda está no disco. */
  anterior?: { tag: string; pasta: string; bytes: number }
  /** Quando foi medido (ISO). */
  medidoEm: string
}

/** Resultado de limpar o cache de um projeto. */
export interface ResultadoLimparCache {
  /** Soma do que foi apagado. */
  liberadoBytes: number
  /** Cada pasta limpa (as que não existiam ficam de fora). */
  pastas: { caminho: string; rotulo: string; liberadoBytes: number; arquivos: number }[]
  /** Arquivos em uso que ficaram, um aviso por pasta. */
  avisos: string[]
}
