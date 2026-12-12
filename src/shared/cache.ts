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
  /** Pasta da instalação atual, sem as pastas de cache que ficam dentro dela. */
  instalacaoBytes: number
  /** Soma das pastas de cache (sem a versão anterior). */
  totalBytes: number
  /** Versão anterior guardada como volta (a pasta inteira), quando ela ainda está no disco. */
  anterior?: { tag: string; pasta: string; bytes: number }
  /** Caches de shaders fora da instalação (Windows e placa de vídeo); fora do `totalBytes`. */
  gpu?: InfoCacheGpu
  /** Quando foi medido (ISO). */
  medidoEm: string
}

/**
 * Caches de shaders que o jogo deixa fora da instalação: o do DirectX do Windows
 * (%LOCALAPPDATA%\D3DSCache, separado pelo caminho do exe) e o do driver da placa de vídeo
 * (NVIDIA\DXCache, separado só pelo nome do exe).
 */
export interface InfoCacheGpu {
  directx: { caminho: string; bytes: number; pastas: number }
  placa: {
    fabricante: 'nvidia' | 'amd' | 'intel'
    caminho: string
    bytes: number
    /** Nomes dos exes do projeto que têm cache no driver. */
    exes: string[]
    /** Projetos instalados com exe de mesmo nome: dividem esse cache. */
    compartilhadoCom: string[]
  }
}

/** Qual cache de shaders do sistema limpar: o do DirectX (Windows) ou o da placa de vídeo. */
export type TipoCacheGpu = 'directx' | 'placa'

/** Resultado de limpar o cache de um projeto. */
export interface ResultadoLimparCache {
  /** Soma do que foi apagado. */
  liberadoBytes: number
  /** Cada pasta limpa (as que não existiam ficam de fora). */
  pastas: { caminho: string; rotulo: string; liberadoBytes: number; arquivos: number }[]
  /** Arquivos em uso que ficaram, um aviso por pasta. */
  avisos: string[]
}

/** Itens do próprio launcher na visão geral do armazenamento (Configurações). */
export interface InfoArmazenamento {
  /** %LOCALAPPDATA%\LauncherVI. */
  pasta: string
  /** Zips e `.part` em `downloads\` de projetos sem download ativo, pausado ou operação. */
  downloadsAbandonados: { bytes: number; arquivos: number }
  /** O que está em `downloads\` e pertence a um download em andamento ou pausado. */
  downloadsEmUsoBytes: number
  /** Respostas da API do GitHub e do espelho guardadas (`cache\`), usadas sem internet. */
  cacheApi: { bytes: number; arquivos: number }
  /** Backups dos saves de todos os projetos (`backups\`). */
  backups: { bytes: number; quantidade: number }
  /** Caches de shaders dos projetos fora do launcher (DirectX e placa de vídeo). */
  cachesGpu?: {
    /** D3DSCache de exes dos projetos (versões instaladas e as que já saíram). */
    directxBytes: number
    /** Parte do D3DSCache de versões que já saíram do disco (sobra que ficou em uso). */
    directxSobraBytes: number
    /** Cache do driver da NVIDIA dos exes dos projetos instalados. */
    placaBytes: number
  }
  medidoEm: string
}

/** Resultado de apagar algo na visão geral do armazenamento. */
export interface ResultadoLiberar {
  liberadoBytes: number
  avisos: string[]
}
