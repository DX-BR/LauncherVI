// Compatibilidade de um projeto com o PC e escolha da variante recomendada.
// Nada aqui bloqueia: o resultado vira aviso na tela.
import type { FabricanteGpu, Projeto, Variante } from './catalog'
import type { InfoHardware } from './hardware'

export type NivelCompat = 'ok' | 'aviso' | 'incompativel' | 'desconhecido'

export interface Compatibilidade {
  nivel: NivelCompat
  motivos: string[]
  varianteRecomendada: string | null
  /** O PC tem menos RAM que a recomendada (a tela mostra o estado da paginação junto). */
  faltaRam?: boolean
}

const NOME_FABRICANTE: Record<FabricanteGpu, string> = {
  nvidia: 'NVIDIA',
  amd: 'AMD',
  intel: 'Intel'
}

/** Folga para VRAM/RAM informadas um pouco abaixo do nominal (ex.: 7,98 GB numa placa de 8 GB). */
const FOLGA_GB = 0.5

const gb = (n: number): string => `${Math.round(n)} GB`

/** Textos dos motivos, para a interface trocar de idioma. */
export interface TextosCompat {
  /** "ou" / "or" ao juntar os fabricantes. */
  ou: string
  semGpu: string
  fabricante(placas: string, suaGpu: string): string
  modelo(descricao: string, suaGpu: string): string
  avx2: string
  vram(pede: string, tem: string): string
  ram(recomenda: string, tem: string): string
}

export const TEXTOS_COMPAT_PT: TextosCompat = {
  ou: 'ou',
  semGpu: 'Não deu para identificar a placa de vídeo.',
  fabricante: (placas, sua) => `Feito para placas ${placas}; a sua é ${sua}.`,
  modelo: (descricao, sua) => `Precisa de ${descricao}; a sua é ${sua}.`,
  avx2: 'Precisa de um processador com AVX2.',
  vram: (pede, tem) => `Pede ${pede} de VRAM; a sua placa tem ${tem}.`,
  ram: (rec, tem) => `Recomenda ${rec} de RAM; o PC tem ${tem} (aumente o arquivo de paginação).`
}

const lista = (itens: string[], ou: string): string =>
  itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} ${ou} ${itens.at(-1)}`

export function recomendarVariante(projeto: Projeto, hw: InfoHardware): Variante | null {
  const gpu = hw.gpuPrincipal
  if (!gpu) return projeto.variantes[0] ?? null
  if (gpu.fabricante === 'outro') return null

  const doFabricanteTodas = projeto.variantes.filter(
    (v) => !v.requisitos?.gpu || v.requisitos.gpu.includes(gpu.fabricante as FabricanteGpu)
  )
  // Variante feita para o modelo da placa (AURA: RX 580 × RX 6000+). Placa que não casa com
  // nenhum modelo (ex.: um modelo novo) fica com as do fabricante.
  const doModelo = doFabricanteTodas.filter(
    (v) => !v.requisitos?.gpuModelo || new RegExp(v.requisitos.gpuModelo, 'i').test(gpu.nome)
  )
  const doFabricante = doModelo.length ? doModelo : doFabricanteTodas
  const minimo = (v: Variante): number => v.requisitos?.vramMinGb ?? 0
  const cabem = doFabricante.filter(
    (v) => gpu.vramGb === null || gpu.vramGb + FOLGA_GB >= minimo(v)
  )
  if (cabem.length > 0) return cabem.reduce((a, b) => (minimo(b) > minimo(a) ? b : a))
  // Nenhuma cabe: a menos exigente (o projeto já mostra o aviso de VRAM).
  return doFabricante.reduce<Variante | null>((a, b) => (!a || minimo(b) < minimo(a) ? b : a), null)
}

export function avaliarCompatibilidade(
  projeto: Projeto,
  hw: InfoHardware,
  textos: TextosCompat = TEXTOS_COMPAT_PT
): Compatibilidade {
  const req = projeto.requisitos
  const gpu = hw.gpuPrincipal
  const incompat: string[] = []
  const avisos: string[] = []

  if (!gpu) {
    return {
      nivel: 'desconhecido',
      motivos: [textos.semGpu],
      varianteRecomendada: projeto.variantes[0]?.id ?? null
    }
  }

  if (gpu.fabricante === 'outro' || !req.gpu.includes(gpu.fabricante)) {
    incompat.push(
      textos.fabricante(
        lista(
          req.gpu.map((f) => NOME_FABRICANTE[f]),
          textos.ou
        ),
        gpu.nome
      )
    )
  } else if (req.gpuModelo && !new RegExp(req.gpuModelo.regex, 'i').test(gpu.nome)) {
    incompat.push(textos.modelo(req.gpuModelo.descricao, gpu.nome))
  }

  if (req.avx2 && hw.avx2 === false) incompat.push(textos.avx2)

  if (req.vramMinGb && gpu.vramGb !== null && gpu.vramGb + FOLGA_GB < req.vramMinGb) {
    avisos.push(textos.vram(gb(req.vramMinGb), gb(gpu.vramGb)))
  }
  const faltaRam = !!req.ramRecomendadaGb && hw.ramGb + FOLGA_GB < req.ramRecomendadaGb
  if (faltaRam) avisos.push(textos.ram(gb(req.ramRecomendadaGb!), gb(hw.ramGb)))

  const nivel: NivelCompat = incompat.length ? 'incompativel' : avisos.length ? 'aviso' : 'ok'
  return {
    nivel,
    motivos: [...incompat, ...avisos],
    // Projeto que não serve para esta placa/CPU não tem variante recomendada.
    varianteRecomendada: incompat.length ? null : (recomendarVariante(projeto, hw)?.id ?? null),
    ...(faltaRam && { faltaRam })
  }
}

/**
 * Projeto que a primeira execução sugere para o PC: o de regra `sugerido` mais específica que bate
 * com a placa (modelo, depois fabricante, depois a geral; empate pela ordem do catálogo), entre os
 * que não são experimentais nem incompatíveis. Sem nenhum, o primeiro compatível não experimental.
 */
export function sugerirProjeto(projetos: Projeto[], hw: InfoHardware): Projeto | null {
  const gpu = hw.gpuPrincipal
  const serve = (p: Projeto): boolean =>
    !p.experimental && avaliarCompatibilidade(p, hw).nivel !== 'incompativel'
  const peso = (p: Projeto): number => {
    const s = p.sugerido
    if (!s) return -1
    if (s.gpu && (!gpu || gpu.fabricante === 'outro' || !s.gpu.includes(gpu.fabricante))) return -1
    if (s.gpuModelo && (!gpu || !new RegExp(s.gpuModelo, 'i').test(gpu.nome))) return -1
    return s.gpuModelo ? 2 : s.gpu ? 1 : 0
  }
  let melhor: Projeto | null = null
  let melhorPeso = -1
  for (const p of projetos) {
    const w = peso(p)
    if (w > melhorPeso && serve(p)) {
      melhor = p
      melhorPeso = w
    }
  }
  return melhor ?? projetos.find(serve) ?? null
}
