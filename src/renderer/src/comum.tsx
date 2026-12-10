import type { FabricanteGpu, Projeto } from '@shared/catalog'
import type { Compatibilidade, NivelCompat } from '@shared/compat'
import type { InfoInstalacao } from '@shared/instalacoes'
import type { ResumoProjeto, ResumoVariante } from '@shared/releases'
import { useI18n, type Chave, type Traduzir } from './i18n'

const ROTULO_COMPAT: Record<NivelCompat, Chave> = {
  ok: 'compat.ok',
  aviso: 'compat.aviso',
  incompativel: 'compat.incompativel',
  desconhecido: 'compat.desconhecido'
}

/** Selo curto (cartões da tela inicial). */
export function SeloCompat({ compat }: { compat: Compatibilidade }): React.JSX.Element {
  const { t } = useI18n()
  return (
    <span className={`selo-compat selo-compat-${compat.nivel}`} title={compat.motivos.join('\n')}>
      {t(ROTULO_COMPAT[compat.nivel])}
    </span>
  )
}

/** Bloco com os motivos (página do projeto). */
export function BlocoCompat({ compat }: { compat: Compatibilidade }): React.JSX.Element {
  const { t } = useI18n()
  return (
    <div className={`compat compat-${compat.nivel}`}>
      <strong>{t(ROTULO_COMPAT[compat.nivel])}</strong>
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

const NOME_GPU: Record<FabricanteGpu, string> = { nvidia: 'NVIDIA', amd: 'AMD', intel: 'Intel' }

export function etiquetasRequisitos(p: Projeto, t: Traduzir): string[] {
  const r = p.requisitos
  const etiquetas = [r.gpu.map((g) => NOME_GPU[g]).join(' · ')]
  if (r.gpuModelo) etiquetas[0] = r.gpuModelo.descricao.replace(/^uma? /, '')
  if (r.vramMinGb) etiquetas.push(t('req.vram', { gb: r.vramMinGb }))
  if (r.ramRecomendadaGb) etiquetas.push(t('req.ram', { gb: r.ramRecomendadaGb }))
  if (r.avx2) etiquetas.push(t('req.avx2'))
  return etiquetas
}

/**
 * Versão mais nova do canal para a variante instalada, quando ela é de fato mais nova que a
 * instalada (com versão de teste instalada e o canal estável, a "mais nova" pode ser mais antiga).
 */
export function atualizacaoDisponivel(
  inst: InfoInstalacao,
  resumo: ResumoProjeto | null
): NonNullable<ResumoVariante['versao']> | null {
  const v = resumo?.variantes.find((x) => x.varianteId === inst.varianteId)
  if (!v?.versao || !v.asset) return null
  if (v.versao.tag === inst.tag || v.versao.tag === inst.versaoNoDisco) return null
  if (inst.publicadoEm && v.versao.publicadoEm <= inst.publicadoEm) return null
  return v.versao
}

/** Variante a instalar direto da tela inicial: a recomendada, ou a única. */
export function varianteParaInstalar(
  p: Projeto,
  resumo: ResumoProjeto | null,
  recomendada: string | null
): ResumoVariante | null {
  const id = recomendada ?? (p.variantes.length === 1 ? p.variantes[0]!.id : null)
  const v = resumo?.variantes.find((x) => x.varianteId === id)
  return v?.versao && v.asset ? v : null
}

export function LinksProjeto({ projeto: p }: { projeto: Projeto }): React.JSX.Element {
  const { t } = useI18n()
  return (
    <div className="links">
      <a href={p.links.repo} target="_blank" rel="noreferrer">
        {t('links.repo')}
      </a>
      <a href={p.links.releases} target="_blank" rel="noreferrer">
        {t('links.releases')}
      </a>
      {p.links.discussoes && (
        <a href={p.links.discussoes} target="_blank" rel="noreferrer">
          {t('links.discussoes')}
        </a>
      )}
      {p.links.comunidade && (
        <a href={p.links.comunidade} target="_blank" rel="noreferrer">
          {t('links.comunidade')}
        </a>
      )}
      <span className="licenca">{p.licenca}</span>
    </div>
  )
}
