import { useState } from 'react'
import { downloadAtivo, type EstadoDownload, type FaseDownload } from '@shared/downloads'
import { mensagemErro } from './erros'
import { tamanho } from './formato'

const ROTULO_FASE: Record<FaseDownload, string> = {
  baixando: 'Baixando',
  pausado: 'Pausado',
  verificando: 'Conferindo SHA-256',
  extraindo: 'Extraindo',
  concluido: 'Pronto',
  erro: 'Falhou',
  cancelado: 'Cancelado'
}

function detalhe(d: EstadoDownload): string {
  const pct = d.total > 0 ? Math.floor((d.feito / d.total) * 100) : 0
  const partes = [`${pct}%`, `${tamanho(d.feito)} de ${tamanho(d.total)}`]
  if (d.fase === 'baixando' && d.velocidade) partes.push(`${tamanho(d.velocidade)}/s`)
  if (d.tentativa) partes.push(`tentativa ${d.tentativa} de 3`)
  return partes.join(' · ')
}

/** Botão de baixar e, durante o download, progresso e ações (pausar, retomar, cancelar). */
export function AcoesDownload({
  projetoId,
  varianteId,
  download
}: {
  projetoId: string
  varianteId: string
  download: EstadoDownload | null
}): React.JSX.Element {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const agir = (acao: () => Promise<unknown>): void => {
    setErro(null)
    setOcupado(true)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  const meu = download?.varianteId === varianteId ? download : null
  const outroAtivo = !!download && !meu && downloadAtivo(download.fase)
  const ativo = meu && downloadAtivo(meu.fase)

  return (
    <div className="download">
      {ativo ? (
        <>
          <div className="linha-download">
            <span className="fase">{ROTULO_FASE[meu.fase]}</span>
            <span className="detalhe">{detalhe(meu)}</span>
          </div>
          <progress max={meu.total || 1} value={meu.feito} />
          <div className="botoes">
            {meu.fase === 'baixando' && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.pauseDownload(meu.id))}
              >
                Pausar
              </button>
            )}
            {meu.fase === 'pausado' && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.resumeDownload(meu.id))}
              >
                Retomar
              </button>
            )}
            <button
              type="button"
              disabled={ocupado}
              onClick={() => agir(() => window.launcher.cancelDownload(meu.id))}
            >
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <div className="botoes">
          {meu?.fase !== 'concluido' && (
            <button
              type="button"
              disabled={ocupado || outroAtivo}
              title={outroAtivo ? 'Já há um download deste projeto em andamento.' : undefined}
              onClick={() => agir(() => window.launcher.startDownload(projetoId, varianteId))}
            >
              {meu?.fase === 'erro' || meu?.fase === 'cancelado'
                ? 'Baixar de novo'
                : 'Baixar e extrair'}
            </button>
          )}
          {meu?.fase === 'concluido' && (
            <button
              type="button"
              onClick={() => agir(() => window.launcher.openDownloadFolder(meu.id))}
            >
              Abrir pasta
            </button>
          )}
        </div>
      )}
      {meu?.fase === 'concluido' && (
        <p className="ok">
          Extraído em <code>{meu.pasta}</code>
        </p>
      )}
      {meu?.aviso && <p className="alerta">{meu.aviso}</p>}
      {meu?.fase === 'erro' && <p className="erro">{meu.erro}</p>}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
