import type { FabricanteGpu, Projeto } from '@shared/catalog'
import { avaliarCompatibilidade, type Compatibilidade, type NivelCompat } from '@shared/compat'
import type { InfoHardware } from '@shared/hardware'
import { VersoesProjeto } from './VersoesProjeto'

const ROTULO_COMPAT: Record<NivelCompat, string> = {
  ok: 'Compatível com o seu PC',
  aviso: 'Atenção',
  incompativel: 'Não feito para o seu PC',
  desconhecido: 'Compatibilidade desconhecida'
}

function SeloCompat({ compat }: { compat: Compatibilidade }): React.JSX.Element {
  return (
    <div className={`compat compat-${compat.nivel}`}>
      <strong>{ROTULO_COMPAT[compat.nivel]}</strong>
      {compat.motivos.length > 0 && (
        <ul>
          {compat.motivos.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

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
  if (r.gpuModelo) etiquetas[0] = r.gpuModelo.descricao.replace(/^uma? /, '')
  if (r.avx2) etiquetas.push('CPU com AVX2')
  return etiquetas
}

export function CartaoProjeto({
  projeto: p,
  hw
}: {
  projeto: Projeto
  hw: InfoHardware | null
}): React.JSX.Element {
  const compat = hw ? avaliarCompatibilidade(p, hw) : null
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

      {compat && <SeloCompat compat={compat} />}

      <VersoesProjeto
        projetoId={p.id}
        adaptador={p.adaptador}
        recomendada={compat?.varianteRecomendada ?? null}
      />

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
