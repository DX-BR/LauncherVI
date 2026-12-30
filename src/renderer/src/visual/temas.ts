// Cores de cada projeto (capas, destaques). Projeto sem tema próprio ganha um pela id.

export interface TemaProjeto {
  /** Início e fim do gradiente da capa. */
  de: string
  para: string
  /** Cor de destaque (brilho, bordas). */
  brilho: string
  /** Lema curto que aparece na capa. */
  lema: string
}

const TEMAS: Record<string, TemaProjeto> = {
  larpcity: { de: '#16c2d5', para: '#3b2fd1', brilho: '#4fe3ff', lema: 'NVIDIA · AMD · ARC' },
  delusion: { de: '#b23bff', para: '#ff3d8b', brilho: '#e46bff', lema: 'GPU FIXER' },
  dilih: { de: '#ff7a1a', para: '#e5133b', brilho: '#ff9a3d', lema: 'DROP IT LIKE IT’S HOT' },
  vodka: { de: '#7fd6ff', para: '#3157ff', brilho: '#9fe2ff', lema: 'RTX ONLY' },
  'vodka-continued': { de: '#ffb27f', para: '#5a35d6', brilho: '#ffc9a3', lema: 'RTX · 12 GB' },
  clancy: { de: '#19d18c', para: '#0b6e8a', brilho: '#3dffb0', lema: 'ANY DX12 GPU' },
  bandaid: { de: '#ff6fa8', para: '#ffb35c', brilho: '#ff8fbd', lema: 'PERFORMANCE' },
  'larpcity-neo': { de: '#c6ff3d', para: '#0fb5c9', brilho: '#d8ff6b', lema: 'C++ · EXPERIMENTAL' },
  stivenlvdk: { de: '#ff2e93', para: '#1a0a14', brilho: '#ff8cc2', lema: 'VODKA + LARP · PT-BR' },
  aura: { de: '#7f5cff', para: '#0e1a3a', brilho: '#a8c7ff', lema: 'GTX 16 · RX 580 · RX 6000+' },
  'larp-more-better': {
    de: '#2fd6a3',
    para: '#16306e',
    brilho: '#6dffd0',
    lema: 'RTX · FRAME GEN · GDK'
  },
  gimzzylarp: { de: '#ffb02e', para: '#4a1260', brilho: '#ffd36b', lema: 'NVIDIA · F10 MENU' },
  kelvaroq: {
    de: '#3dd6ff',
    para: '#1b1f6b',
    brilho: '#7be4ff',
    lema: 'D3D12 · DLSS · FSR · XESS'
  },
  victorybogdy: { de: '#ff4d4d', para: '#2a0b3d', brilho: '#ff8a8a', lema: 'AMD · FSR · XESS' },
  victorysuspect: {
    de: '#76b900',
    para: '#0a2a5e',
    brilho: '#a4e03c',
    lema: 'GTX 16 · RTX · DLSS'
  },
  tequila: {
    de: '#e8ff3d',
    para: '#0f7a4d',
    brilho: '#f3ff8a',
    lema: 'RTX · RX · ARC · FRAME GEN'
  },
  mothercore: { de: '#8a5cff', para: '#0a1f3d', brilho: '#c0a6ff', lema: 'DXIL NATIVO · BETA' },
  pinga: {
    de: '#ff9d5c',
    para: '#4b2a7a',
    brilho: '#ffc08a',
    lema: 'RX 470 · 480 · 570 · 580 · 590'
  },
  coroq: {
    de: '#e08a4a',
    para: '#123a4a',
    brilho: '#ffb887',
    lema: 'GTX 10+ · RX 5000+ · ARC'
  }
}

const RESERVA: Omit<TemaProjeto, 'lema'>[] = [
  { de: '#ff4f9a', para: '#ff8a3d', brilho: '#ff6fae' },
  { de: '#35e0ff', para: '#7b2cff', brilho: '#5fe9ff' },
  { de: '#ffcc4d', para: '#ff3d6e', brilho: '#ffd76e' }
]

export function temaDe(projetoId: string): TemaProjeto {
  const t = TEMAS[projetoId]
  if (t) return t
  let h = 0
  for (const c of projetoId) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return { ...RESERVA[h % RESERVA.length]!, lema: '' }
}

/** Variáveis CSS do tema, para usar em `style`. */
export function estiloTema(projetoId: string): React.CSSProperties {
  const t = temaDe(projetoId)
  return {
    '--tema-de': t.de,
    '--tema-para': t.para,
    '--tema-brilho': t.brilho
  } as React.CSSProperties
}
