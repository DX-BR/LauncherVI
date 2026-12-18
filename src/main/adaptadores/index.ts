import type { Adaptador as NomeAdaptador } from '@shared/catalog'
import { aura } from './aura'
import { bandaid } from './bandaid'
import { clancy } from './clancy'
import { delusion } from './delusion'
import { dilih } from './dilih'
import { kelvaroq } from './kelvaroq'
import { larpAmd } from './larpAmd'
import { gimzzylarp } from './gimzzylarp'
import { larpMoreBetter } from './larpMoreBetter'
import { larpcity } from './larpcity'
import { minixs } from './minixs'
import { neo } from './neo'
import { stivenlvdk } from './stivenlvdk'
import type { Adapter } from './tipos'
import { vodka, vodkaRdna } from './vodka'

const ADAPTADORES: Record<NomeAdaptador, Adapter> = {
  larpcity,
  delusion,
  dilih,
  vodka,
  clancy,
  bandaid,
  neo,
  minixs,
  'vodka-rdna': vodkaRdna,
  'larp-amd': larpAmd,
  stivenlvdk,
  aura,
  'larp-more-better': larpMoreBetter,
  gimzzylarp,
  kelvaroq
}

export function adaptadorDe(nome: NomeAdaptador): Adapter {
  return ADAPTADORES[nome]
}

export type { Adapter } from './tipos'
