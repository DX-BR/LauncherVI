import type { Adaptador as NomeAdaptador } from '@shared/catalog'
import { bandaid } from './bandaid'
import { clancy } from './clancy'
import { delusion } from './delusion'
import { dilih } from './dilih'
import { larpcity } from './larpcity'
import { minixs } from './minixs'
import { neo } from './neo'
import type { Adapter } from './tipos'
import { vodka } from './vodka'

const ADAPTADORES: Record<NomeAdaptador, Adapter> = {
  larpcity,
  delusion,
  dilih,
  vodka,
  clancy,
  bandaid,
  neo,
  minixs
}

export function adaptadorDe(nome: NomeAdaptador): Adapter {
  return ADAPTADORES[nome]
}

export type { Adapter } from './tipos'
