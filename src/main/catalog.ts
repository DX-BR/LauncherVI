import { z } from 'zod'
import { catalogoSchema, type Catalogo } from '@shared/catalog'
import catalogoEmbutido from '../../catalog/projects.json'

/** Valida um catálogo e devolve um erro legível se algo estiver errado. */
export function validarCatalogo(dados: unknown): Catalogo {
  const r = catalogoSchema.safeParse(dados)
  if (!r.success) throw new Error(`Catálogo inválido:\n${z.prettifyError(r.error)}`)
  return r.data
}

let cache: Catalogo | undefined

/** Catálogo que vem dentro do app (validado uma vez e guardado). */
export function carregarCatalogo(): Catalogo {
  cache ??= validarCatalogo(catalogoEmbutido)
  return cache
}
