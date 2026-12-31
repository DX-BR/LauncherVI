// Servidores multiplayer do AmericasM (https://americasm.tech), um programa separado.

export const URL_AMERICASM_DOWNLOAD = 'https://americasm.tech/download'

/** Um servidor da lista pública. Os textos são escritos pelos donos: mostrar só como texto. */
export interface Servidor {
  /** `cta:` e 32 dígitos hexadecimais. */
  id: string
  nome: string
  descricao: string
  tags: string[]
  jogadores: number
  vagas: number
  /** Só entra quem o servidor liberou. */
  whitelist: boolean
}

/** Por que a lista não veio: sem conexão ou resposta que não dá para ler. */
export type ErroServidores = 'rede' | 'resposta'

export interface ListaServidores {
  /** Com erro, a última lista que chegou nesta sessão (ou vazia). */
  servidores: Servidor[]
  erro: ErroServidores | null
  /** O AmericasM está instalado neste PC. */
  instalado: boolean
}

export const servidorCheio = (s: Servidor): boolean => s.vagas > 0 && s.jogadores >= s.vagas

const semAcento = (texto: string): string =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Servidores que têm todas as palavras da busca no nome, nas tags ou na descrição. */
export function filtrarServidores(servidores: Servidor[], busca: string): Servidor[] {
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean)
  if (!palavras.length) return servidores
  return servidores.filter((s) => {
    const texto = semAcento([s.nome, s.descricao, ...s.tags].join(' '))
    return palavras.every((p) => texto.includes(p))
  })
}
