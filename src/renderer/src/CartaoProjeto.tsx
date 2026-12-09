import type { FabricanteGpu, Projeto } from '@shared/catalog'

const NOME_GPU: Record<FabricanteGpu, string> = {
  nvidia: 'NVIDIA',
  amd: 'AMD',
  intel: 'Intel'
}

function etiquetasRequisitos(p: Projeto): string[] {
  const r = p.requisitos
  const etiquetas = [r.gpu.map((g) => NOME_GPU[g]).join(' · ')]
  if (r.vramMinGb) etiquetas.push(`${r.vramMinGb} GB+ VRAM`)
  if (r.ramRecomendadaGb) etiquetas.push(`${r.ramRecomendadaGb} GB RAM recomendados`)
  if (r.avx2) etiquetas.push('CPU com AVX2')
  return etiquetas
}

export function CartaoProjeto({ projeto: p }: { projeto: Projeto }): React.JSX.Element {
  return (
    <article className="cartao projeto">
      <header>
        <h2>{p.nome}</h2>
        <a className="repo" href={p.links.repo} target="_blank" rel="noreferrer">
          {p.repo}
        </a>
      </header>

      <p>{p.descricao}</p>

      <ul className="etiquetas" aria-label="Requisitos">
        {etiquetasRequisitos(p).map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
      {p.requisitos.observacao && <p className="observacao">{p.requisitos.observacao}</p>}

      {p.variantes.length > 1 && (
        <p className="variantes">
          <strong>Variantes:</strong> {p.variantes.map((v) => v.nome).join(', ')}
        </p>
      )}

      <footer className="links">
        <a href={p.links.releases} target="_blank" rel="noreferrer">
          Releases
        </a>
        {p.links.discussoes && (
          <a href={p.links.discussoes} target="_blank" rel="noreferrer">
            Discussões
          </a>
        )}
        {p.links.comunidade && (
          <a href={p.links.comunidade} target="_blank" rel="noreferrer">
            Comunidade
          </a>
        )}
        <span className="licenca">{p.licenca}</span>
      </footer>
    </article>
  )
}
