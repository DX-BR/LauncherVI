// Compatibilidade de um projeto com o PC e escolha da variante recomendada.
// Nada aqui bloqueia: o resultado vira aviso na tela.
import type { FabricanteGpu, Projeto, Variante } from './catalog'
import type { InfoHardware } from './hardware'

export type NivelCompat = 'ok' | 'aviso' | 'incompativel' | 'desconhecido'

export interface Compatibilidade {
  nivel: NivelCompat
  motivos: string[]
  varianteRecomendada: string | null
}

const NOME_FABRICANTE: Record<FabricanteGpu, string> = {
  nvidia: 'NVIDIA',
  amd: 'AMD',
  intel: 'Intel'
}

/** Folga para VRAM/RAM informadas um pouco abaixo do nominal (ex.: 7,98 GB numa placa de 8 GB). */
const FOLGA_GB = 0.5

const lista = (itens: string[]): string =>
  itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} ou ${itens.at(-1)}`

const gb = (n: number): string => `${Math.round(n)} GB`

export function recomendarVariante(projeto: Projeto, hw: InfoHardware): Variante | null {
  const gpu = hw.gpuPrincipal
  if (!gpu) return projeto.variantes[0] ?? null
  if (gpu.fabricante === 'outro') return null

  const doFabricante = projeto.variantes.filter(
    (v) => !v.requisitos?.gpu || v.requisitos.gpu.includes(gpu.fabricante as FabricanteGpu)
  )
  const minimo = (v: Variante): number => v.requisitos?.vramMinGb ?? 0
  const cabem = doFabricante.filter(
    (v) => gpu.vramGb === null || gpu.vramGb + FOLGA_GB >= minimo(v)
  )
  if (cabem.length > 0) return cabem.reduce((a, b) => (minimo(b) > minimo(a) ? b : a))
  // Nenhuma cabe: a menos exigente (o projeto já mostra o aviso de VRAM).
  return doFabricante.reduce<Variante | null>((a, b) => (!a || minimo(b) < minimo(a) ? b : a), null)
}

export function avaliarCompatibilidade(projeto: Projeto, hw: InfoHardware): Compatibilidade {
  const req = projeto.requisitos
  const gpu = hw.gpuPrincipal
  const incompat: string[] = []
  const avisos: string[] = []

  if (!gpu) {
    return {
      nivel: 'desconhecido',
      motivos: ['Não deu para identificar a placa de vídeo.'],
      varianteRecomendada: projeto.variantes[0]?.id ?? null
    }
  }

  if (gpu.fabricante === 'outro' || !req.gpu.includes(gpu.fabricante)) {
    incompat.push(
      `Feito para placas ${lista(req.gpu.map((f) => NOME_FABRICANTE[f]))}; a sua é ${gpu.nome}.`
    )
  } else if (req.gpuModelo && !new RegExp(req.gpuModelo.regex, 'i').test(gpu.nome)) {
    incompat.push(`Precisa de ${req.gpuModelo.descricao}; a sua é ${gpu.nome}.`)
  }

  if (req.avx2 && hw.avx2 === false) incompat.push('Precisa de um processador com AVX2.')

  if (req.vramMinGb && gpu.vramGb !== null && gpu.vramGb + FOLGA_GB < req.vramMinGb) {
    avisos.push(`Pede ${gb(req.vramMinGb)} de VRAM; a sua placa tem ${gb(gpu.vramGb)}.`)
  }
  if (req.ramRecomendadaGb && hw.ramGb + FOLGA_GB < req.ramRecomendadaGb) {
    avisos.push(
      `Recomenda ${gb(req.ramRecomendadaGb)} de RAM; o PC tem ${gb(hw.ramGb)} (aumente o arquivo de paginação).`
    )
  }

  const nivel: NivelCompat = incompat.length ? 'incompativel' : avisos.length ? 'aviso' : 'ok'
  return {
    nivel,
    motivos: [...incompat, ...avisos],
    // Projeto que não serve para esta placa/CPU não tem variante recomendada.
    varianteRecomendada: incompat.length ? null : (recomendarVariante(projeto, hw)?.id ?? null)
  }
}
