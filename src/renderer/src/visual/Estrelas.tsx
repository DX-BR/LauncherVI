import type { Compatibilidade, NivelCompat } from '@shared/compat'
import { useI18n, type Chave } from '../i18n'

/** Quantas estrelas acendem por nível (estilo "procurado"): quanto mais, melhor. */
const ACESAS: Record<NivelCompat, number> = { ok: 5, aviso: 3, incompativel: 1, desconhecido: 0 }

const ROTULO: Record<NivelCompat, Chave> = {
  ok: 'compat.ok',
  aviso: 'compat.aviso',
  incompativel: 'compat.incompativel',
  desconhecido: 'compat.desconhecido'
}

function Estrela({ acesa }: { acesa: boolean }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className={acesa ? 'estrela acesa' : 'estrela'} aria-hidden="true">
      <path d="M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.6l-6 3.3 1.3-6.7-5-4.7 6.8-.8z" />
    </svg>
  )
}

/** Compatibilidade em estrelas, com os motivos na dica. */
export function Estrelas({
  compat,
  comRotulo = false
}: {
  compat: Compatibilidade
  comRotulo?: boolean
}): React.JSX.Element {
  const { t } = useI18n()
  const rotulo = t(ROTULO[compat.nivel])
  return (
    <span
      className={`estrelas estrelas-${compat.nivel}`}
      title={[rotulo, ...compat.motivos].join('\n')}
      role="img"
      aria-label={rotulo}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <Estrela key={i} acesa={i < ACESAS[compat.nivel]} />
      ))}
      {comRotulo && <span className="estrelas-rotulo">{rotulo}</span>}
    </span>
  )
}
