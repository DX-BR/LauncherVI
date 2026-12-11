import { useState } from 'react'
import {
  downloadAtivo,
  type EstadoDownload,
  type FaseDownload,
  type OperacaoDownload
} from '@shared/downloads'
import { mensagemErro } from './erros'
import { useI18n, type Chave, type Formatos, type Traduzir } from './i18n'

const ROTULO_FASE: Record<FaseDownload, Chave> = {
  baixando: 'fase.baixando',
  pausado: 'fase.pausado',
  verificando: 'fase.verificando',
  extraindo: 'fase.extraindo',
  instalando: 'fase.instalando',
  concluido: 'fase.concluido',
  erro: 'fase.erro',
  cancelado: 'fase.cancelado'
}

/** Rótulo da fase; um pacote que não é zip (ex.: MiniXS.exe) é copiado, não extraído. */
function rotuloFase(d: EstadoDownload): Chave {
  if (d.fase === 'extraindo' && !/\.zip$/i.test(d.arquivo)) return 'fase.copiando'
  return ROTULO_FASE[d.fase]
}

const ROTULO_OPERACAO: Record<OperacaoDownload, Chave> = {
  instalar: 'operacao.instalar',
  atualizar: 'operacao.atualizar',
  trocar: 'operacao.trocar',
  reparar: 'operacao.reparar'
}

const pct = (d: EstadoDownload): number => (d.total > 0 ? Math.floor((d.feito / d.total) * 100) : 0)

function detalhe(d: EstadoDownload, t: Traduzir, fmt: Formatos): string {
  if (d.fase === 'instalando') return d.etapa ?? ''
  const partes = [
    `${pct(d)}%`,
    t('download.deTotal', { feito: fmt.tamanho(d.feito), total: fmt.tamanho(d.total) })
  ]
  if (d.fase === 'baixando' && d.velocidade) partes.push(`${fmt.tamanho(d.velocidade)}/s`)
  if (d.tentativa) partes.push(t('download.tentativa', { n: d.tentativa }))
  return partes.join(' · ')
}

/** Linha curta de andamento (cartões da tela inicial). */
export function MiniProgresso({ download: d }: { download: EstadoDownload }): React.JSX.Element {
  const { t } = useI18n()
  return (
    <div className="download mini">
      <div className="linha-download">
        <span className="fase">
          {t(rotuloFase(d))} {d.tag}
        </span>
        {d.fase !== 'instalando' && <span className="detalhe">{pct(d)}%</span>}
      </div>
      {d.fase === 'instalando' ? <progress /> : <progress max={d.total || 1} value={d.feito} />}
    </div>
  )
}

/** Andamento da operação do projeto, com pausar, retomar e cancelar. */
export function ProgressoDownload({ download }: { download: EstadoDownload }): React.JSX.Element {
  const { t, fmt } = useI18n()
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const d = download
  const operacao = t(ROTULO_OPERACAO[d.operacao])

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
              {operacao} {d.tag}: {t(rotuloFase(d))}
            </span>
            <span className="detalhe">{detalhe(d, t, fmt)}</span>
          </div>
          {d.fase === 'instalando' ? <progress /> : <progress max={d.total || 1} value={d.feito} />}
          <div className="botoes">
            {d.fase === 'baixando' && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.pauseDownload(d.id))}
              >
                {t('download.pausar')}
              </button>
            )}
            {d.fase === 'pausado' && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.resumeDownload(d.id))}
              >
                {t('download.retomar')}
              </button>
            )}
            {d.fase !== 'instalando' && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.cancelDownload(d.id))}
              >
                {t('acao.cancelar')}
              </button>
            )}
          </div>
        </>
      )}
      {d.fase === 'concluido' && (
        <p className="ok">{t('download.concluido', { operacao, tag: d.tag })}</p>
      )}
      {d.fase === 'cancelado' && (
        <p className="observacao">{t('download.cancelado', { operacao, tag: d.tag })}</p>
      )}
      {d.avisos?.map((a) => (
        <p key={a} className="alerta">
          {a}
        </p>
      ))}
      {d.fase === 'erro' && (
        <p className="erro">{t('download.falhou', { operacao, tag: d.tag, erro: d.erro ?? '' })}</p>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
