import type { Adaptador as NomeAdaptador } from '@shared/catalog'
import { aura } from './aura'
import { bandaid } from './bandaid'
import { clancy } from './clancy'
import { coroq } from './coroq'
import { delusion } from './delusion'
import { dilih } from './dilih'
import { kelvaroq } from './kelvaroq'
import { gimzzylarp } from './gimzzylarp'
import { larpMoreBetter } from './larpMoreBetter'
import { larpcity } from './larpcity'
import { neo } from './neo'
import { stivenlvdk } from './stivenlvdk'
import type { Adapter } from './tipos'
import { victorybogdy } from './victorybogdy'
import { victorysuspect } from './victorysuspect'
import { mothercore } from './mothercore'
import { pinga } from './pinga'
import { tequila, vodka, vodkaContinued } from './vodka'

const ADAPTADORES: Record<NomeAdaptador, Adapter> = {
  larpcity,
  delusion,
  dilih,
  vodka,
  'vodka-continued': vodkaContinued,
  clancy,
  bandaid,
  neo,
  stivenlvdk,
  aura,
  'larp-more-better': larpMoreBetter,
  gimzzylarp,
  kelvaroq,
  victorybogdy,
  victorysuspect,
  tequila,
  mothercore,
  pinga,
  coroq
}

export function adaptadorDe(nome: NomeAdaptador): Adapter {
  return ADAPTADORES[nome]
}

export type { Adapter } from './tipos'
