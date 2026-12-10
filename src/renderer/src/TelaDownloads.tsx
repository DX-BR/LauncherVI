import { downloadAtivo } from '@shared/downloads'
import { useDados } from './dados'
import { ProgressoDownload } from './Download'
import { useI18n } from './i18n'

/** Fila de downloads: um por projeto, os em andamento primeiro. */
export function TelaDownloads({
  abrir
}: {
  abrir: (projetoId: string) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const { downloads, projetos } = useDados()
  const lista = Object.values(downloads).sort(
    (a, b) => Number(downloadAtivo(b.fase)) - Number(downloadAtivo(a.fase))
  )
  const nome = (id: string): string => projetos?.find((p) => p.id === id)?.nome ?? id

  return (
    <div className="tela">
      <h1 className="titulo-tela">{t('downloads.titulo')}</h1>
      <p className="subtitulo">{t('downloads.explicacao')}</p>
      {lista.length === 0 && <p className="suave vazio">{t('downloads.vazio')}</p>}
      {lista.map((d) => (
        <section key={d.id} className="cartao secao item-download">
          <header className="titulo-secao">
            <button type="button" className="nome-projeto" onClick={() => abrir(d.projetoId)}>
              {nome(d.projetoId)}
            </button>
            <span className="suave nome-asset" title={d.arquivo}>
              {d.arquivo}
            </span>
          </header>
          <ProgressoDownload key={d.tag + d.operacao} download={d} />
        </section>
      ))}
    </div>
  )
}
