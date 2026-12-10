import { useState } from 'react'
import { VISUAIS_PROJETOS, type VisualProjetos } from '@shared/configuracoes'
import { useDados } from '../dados'
import { mensagemErro } from '../erros'
import { useI18n, type Chave } from '../i18n'

const ROTULO: Record<VisualProjetos, Chave> = {
  grade: 'visual.grade',
  lista: 'visual.lista'
}

const NOTA: Record<VisualProjetos, Chave> = {
  grade: 'visual.gradeNota',
  lista: 'visual.listaNota'
}

/** Desenho em miniatura de cada visual (para o seletor das Configurações e o atalho). */
function Miniatura({ visual }: { visual: VisualProjetos }): React.JSX.Element {
  return (
    <svg viewBox="0 0 64 44" className="miniatura-visual" aria-hidden="true">
      {visual === 'grade'
        ? [0, 1, 2, 3, 4, 5].map((i) => {
            const x = 2 + (i % 3) * 21
            const y = 2 + Math.floor(i / 3) * 21
            return (
              <g key={i}>
                <rect x={x} y={y} width="18" height="19" rx="2.5" className="mv-cartao" />
                <rect x={x} y={y} width="18" height="10" rx="2.5" className="mv-capa" />
              </g>
            )
          })
        : [0, 1, 2].map((i) => {
            const y = 2 + i * 14
            return (
              <g key={i}>
                <rect x="2" y={y} width="60" height="12" rx="2.5" className="mv-cartao" />
                <rect x="2" y={y} width="20" height="12" rx="2.5" className="mv-capa" />
                <rect x="26" y={y + 3} width="22" height="2" rx="1" className="mv-linha" />
                <rect x="26" y={y + 7} width="14" height="2" rx="1" className="mv-linha" />
              </g>
            )
          })}
    </svg>
  )
}

function useTrocarVisual(): {
  atual: VisualProjetos
  trocar: (v: VisualProjetos) => void
  ocupado: boolean
  erro: string | null
} {
  const { config, definirConfig } = useDados()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const atual = config?.visualProjetos ?? 'grade'
  const trocar = (v: VisualProjetos): void => {
    if (!config || v === atual) return
    setErro(null)
    setOcupado(true)
    definirConfig({ ...config, visualProjetos: v }) // muda na hora; o main confirma
    window.launcher
      .setProjectsView(v)
      .then(definirConfig)
      .catch((e: unknown) => {
        definirConfig(config)
        setErro(mensagemErro(e))
      })
      .finally(() => setOcupado(false))
  }
  return { atual, trocar, ocupado, erro }
}

/** Escolha grande, com miniaturas (Configurações). */
export function SeletorVisual(): React.JSX.Element {
  const { t } = useI18n()
  const { atual, trocar, ocupado, erro } = useTrocarVisual()
  return (
    <>
      <div className="seletor-visual" role="radiogroup" aria-label={t('visual.titulo')}>
        {VISUAIS_PROJETOS.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={atual === v}
            className={atual === v ? 'opcao-visual marcado' : 'opcao-visual'}
            disabled={ocupado}
            onClick={() => trocar(v)}
          >
            <Miniatura visual={v} />
            <strong>{t(ROTULO[v])}</strong>
            <span className="nota">{t(NOTA[v])}</span>
          </button>
        ))}
      </div>
      {erro && <p className="erro">{erro}</p>}
    </>
  )
}

/** Atalho compacto (tela inicial, ao lado de "Todos os projetos"). */
export function AtalhoVisual(): React.JSX.Element {
  const { t } = useI18n()
  const { atual, trocar, ocupado } = useTrocarVisual()
  return (
    <div className="atalho-visual" role="radiogroup" aria-label={t('visual.titulo')}>
      {VISUAIS_PROJETOS.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={atual === v}
          className={atual === v ? 'marcado' : undefined}
          title={t(ROTULO[v])}
          aria-label={t(ROTULO[v])}
          disabled={ocupado}
          onClick={() => trocar(v)}
        >
          <Miniatura visual={v} />
        </button>
      ))}
    </div>
  )
}
