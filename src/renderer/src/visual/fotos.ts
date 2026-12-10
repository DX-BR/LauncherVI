// Fotos embutidas (Unsplash, créditos em assets/fotos/CREDITOS.md).
const arquivos = import.meta.glob<string>('../assets/fotos/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default'
})

const porNome = new Map(
  Object.entries(arquivos).map(([caminho, url]) => [
    caminho.replace(/^.*\//, '').replace(/\.jpg$/, ''),
    url
  ])
)

export const FOTO_FUNDO = porNome.get('fundo') ?? null

/** Foto da capa do projeto (null: o projeto não tem uma; a capa usa a arte gerada). */
export function fotoDoProjeto(projetoId: string): string | null {
  return porNome.get(projetoId) ?? null
}
