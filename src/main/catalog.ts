import { z } from 'zod'
import { catalogoSchema, type Catalogo } from '@shared/catalog'
import { catalogoModsSchema, type CatalogoMods } from '@shared/mods'
import { catalogoSavesProntosSchema, type CatalogoSavesProntos } from '@shared/savesProntos'
import catalogoEmbutido from '../../catalog/projects.json'
import catalogoModsEmbutido from '../../catalog/mods.json'
import savesProntosEmbutido from '../../catalog/saves-prontos.json'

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

/** Valida o catálogo de mods e devolve um erro legível se algo estiver errado. */
export function validarCatalogoMods(dados: unknown): CatalogoMods {
  const r = catalogoModsSchema.safeParse(dados)
  if (!r.success) throw new Error(`Catálogo de mods inválido:\n${z.prettifyError(r.error)}`)
  return r.data
}

let cacheMods: CatalogoMods | undefined

/** Catálogo de mods que vem dentro do app (catalog/mods.json, validado uma vez e guardado). */
export function carregarCatalogoMods(): CatalogoMods {
  cacheMods ??= validarCatalogoMods(catalogoModsEmbutido)
  return cacheMods
}

/** Valida o catálogo de saves prontos e devolve um erro legível se algo estiver errado. */
export function validarSavesProntos(dados: unknown): CatalogoSavesProntos {
  const r = catalogoSavesProntosSchema.safeParse(dados)
  if (!r.success)
    throw new Error(`Catálogo de saves prontos inválido:\n${z.prettifyError(r.error)}`)
  return r.data
}

let cacheSavesProntos: CatalogoSavesProntos | undefined

/** Saves prontos que vêm dentro do app (catalog/saves-prontos.json). */
export function carregarSavesProntos(): CatalogoSavesProntos {
  cacheSavesProntos ??= validarSavesProntos(savesProntosEmbutido)
  return cacheSavesProntos
}
