import { fotoDoProjeto } from './fotos'
import { estiloTema, temaDe } from './temas'

/** Arte gerada para projetos sem foto: sol listrado e grade em perspectiva nas cores do tema. */
function ArteGerada({ projetoId }: { projetoId: string }): React.JSX.Element {
  const tema = temaDe(projetoId)
  return (
    <svg className="capa-arte" viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`capa-sol-${projetoId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="1" stopColor={tema.brilho} />
        </linearGradient>
      </defs>
      <circle cx="290" cy="120" r="70" fill={`url(#capa-sol-${projetoId})`} opacity="0.85" />
      <g stroke="#ffffff" strokeOpacity="0.18" strokeWidth="1">
        {Array.from({ length: 9 }, (_, i) => (
          <line key={`h${i}`} x1="0" x2="400" y1={160 + i * i * 1.6} y2={160 + i * i * 1.6} />
        ))}
        {Array.from({ length: 13 }, (_, i) => (
          <line key={`v${i}`} x1={200} y1={160} x2={-200 + i * 66} y2={225} />
        ))}
      </g>
    </svg>
  )
}

/** Capa do projeto: foto (ou arte gerada) com o gradiente do tema, o lema e o nome. */
export function Capa({
  projetoId,
  nome,
  grande = false,
  semTexto = false
}: {
  projetoId: string
  nome: string
  grande?: boolean
  semTexto?: boolean
}): React.JSX.Element {
  const tema = temaDe(projetoId)
  const foto = fotoDoProjeto(projetoId)
  return (
    <div className={`capa${grande ? ' capa-grande' : ''}`} style={estiloTema(projetoId)}>
      {foto ? (
        <img className="capa-foto" src={foto} alt="" loading="lazy" />
      ) : (
        <ArteGerada projetoId={projetoId} />
      )}
      <div className="capa-veu" />
      {!semTexto && (
        <div className="capa-texto">
          {tema.lema && <span className="capa-lema">{tema.lema}</span>}
          <span className="capa-nome">{nome}</span>
        </div>
      )}
    </div>
  )
}
