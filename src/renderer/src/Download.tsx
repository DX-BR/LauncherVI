import { useState } from 'react'
import { downloadAtivo, type EstadoDownload, type FaseDownload } from '@shared/downloads'
import { mensagemErro } from './erros'
import { tamanho } from './formato'

const ROTULO_FASE: Record<FaseDownload, string> = {
  baixando: 'Baixando',
  pausado: 'Pausado',
  verificando: 'Conferindo SHA-256',
  extraindo: 'Extraindo',
  instalando: 'Instalando',
  concluido: 'Pronto',
  erro: 'Falhou',
  cancelado: 'Cancelado'
}

const ROTULO_OPERACAO = { instalar: 'Instalação', atualizar: 'Atualização' } as const

function detalhe(d: EstadoDownload): string {
  if (d.fase === 'instalando') return d.etapa ?? ''
  const pct = d.total > 0 ? Math.floor((d.feito / d.total) * 100) : 0
  const partes = [`${pct}%`, `${tamanho(d.feito)} de ${tamanho(d.total)}`]
  if (d.fase === 'baixando' && d.velocidade) partes.push(`${tamanho(d.velocidade)}/s`)
  if (d.tentativa) partes.push(`tentativa ${d.tentativa} de 3`)
  return partes.join(' · ')
}

/** Andamento da instalação/atualização do projeto, com pausar, retomar e cancelar. */
export function ProgressoDownload({ download }: { download: EstadoDownload }): React.JSX.Element {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const d = download

  const agir = (acao: () => Promise<unknown>): void => {
    setErro(null)
    setOcupado(true)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  return (
    <div className="download">
      {downloadAtivo(d.fase) && (
        <>
          <div className="linha-download">
            <span className="fase">
              {ROTULO_OPERACAO[d.operacao]} {d.tag}: {ROTULO_FASE[d.fase]}
            </span>
            <span className="detalhe">{detalhe(d)}</span>
          </div>
          {d.fase === 'instalando' ? <progress /> : <progress max={d.total || 1} value={d.feito} />}
          <div className="botoes">
            {d.fase === 'baixando' && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.pauseDownload(d.id))}
              >
                Pausar
              </button>
            )}
            {d.fase === 'pausado' && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.resumeDownload(d.id))}
              >
                Retomar
              </button>
            )}
            {d.fase !== 'instalando' && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.cancelDownload(d.id))}
              >
                Cancelar
              </button>
            )}
          </div>
        </>
      )}
      {d.fase === 'concluido' && (
        <p className="ok">
          {ROTULO_OPERACAO[d.operacao]} de {d.tag} concluída.
        </p>
      )}
      {d.fase === 'cancelado' && (
        <p className="observacao">{ROTULO_OPERACAO[d.operacao]} cancelada.</p>
      )}
      {d.avisos?.map((a) => (
        <p key={a} className="alerta">
          {a}
        </p>
      ))}
      {d.fase === 'erro' && (
        <p className="erro">
          {ROTULO_OPERACAO[d.operacao]} falhou: {d.erro}
        </p>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
