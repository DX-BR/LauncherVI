import { useState } from 'react'
import { VERSAO_JOGO } from '@shared/conferenciaJogo'
import type { ResultadoPastaJogo } from '@shared/hardware'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

export function PainelPastaJogo(): React.JSX.Element {
  const { t } = useI18n()
  const {
    pastaJogo: resultado,
    definirPastaJogo,
    conferencia,
    erroConferencia,
    conferirJogo
  } = useDados()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  // Pasta recusada no seletor: aparece com os erros, mas não fica salva.
  const [recusada, setRecusada] = useState<ResultadoPastaJogo | null>(null)

  const executar = (acao: () => Promise<ResultadoPastaJogo | null>): void => {
    setOcupado(true)
    setErro(null)
    acao()
      .then((r) => {
        if (!r) return
        if (r.valida) {
          definirPastaJogo(r)
          setRecusada(null)
        } else setRecusada(r)
      })
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  const escolher = (): void =>
    executar(async () => {
      const r = await window.launcher.chooseGameFolder()
      return r.cancelado ? null : r.resultado
    })

  const mostrado = recusada ?? resultado
  const ok = mostrado?.valida
  return (
    <section className="cartao secao" aria-busy={ocupado || resultado === undefined}>
      <h2>{t('pastaJogo.titulo')}</h2>
      <p className="observacao">{t('pastaJogo.explicacao')}</p>

      {mostrado && (
        <div className={`pasta ${ok ? 'pasta-ok' : 'pasta-erro'}`}>
          <span className="caminho" title={mostrado.pasta}>
            {ok ? '✓' : '✗'} {mostrado.pasta}
          </span>
          {mostrado.erros.map((m) => (
            <p key={m} className="erro">
              {m}
            </p>
          ))}
          {mostrado.avisos.map((m) => (
            <p key={m} className="alerta">
              {m}
            </p>
          ))}
          {!ok && <p className="nota">{t('pastaJogo.naoSalva')}</p>}
          {ok && !recusada && <ConferenciaArquivos />}
        </div>
      )}
      {erroConferencia && !recusada && (
        <p className="erro">{t('pastaJogo.erroConferir', { erro: erroConferencia })}</p>
      )}
      {resultado === null && !recusada && <p className="alerta">{t('pastaJogo.naoEscolhida')}</p>}
      {erro && <p className="erro">{erro}</p>}

      <div className="botoes">
        <button type="button" onClick={escolher} disabled={ocupado}>
          {resultado ? t('pastaJogo.trocar') : t('pastaJogo.escolher')}
        </button>
        {ok && !recusada && conferencia !== undefined && (
          <button type="button" disabled={ocupado} onClick={conferirJogo}>
            {t('pastaJogo.conferirDeNovo')}
          </button>
        )}
        {mostrado?.sugestao && (
          <button
            type="button"
            disabled={ocupado}
            onClick={() => executar(() => window.launcher.useGameFolder(mostrado.sugestao!))}
          >
            {t('pastaJogo.usarSugerida')}
          </button>
        )}
      </div>
    </section>
  )
}

/** Resultado do SHA-256 dos arquivos da raiz do jogo. Só avisa: nunca bloqueia o Jogar. */
function ConferenciaArquivos(): React.JSX.Element | null {
  const { t } = useI18n()
  const { conferencia: c } = useDados()
  if (c === undefined) return <p className="suave">{t('pastaJogo.conferindo')}</p>
  if (!c) return null
  const versao = VERSAO_JOGO
  return (
    <>
      {c.diferentes.length > 0 && (
        <p className="alerta">
          {t('pastaJogo.diferentes', { versao, lista: c.diferentes.join(', ') })}
        </p>
      )}
      {c.faltando.length > 0 && (
        <p className="alerta">{t('pastaJogo.faltando', { lista: c.faltando.join(', ') })}</p>
      )}
      {c.ilegiveis.length > 0 && (
        <p className="suave">{t('pastaJogo.ilegiveis', { lista: c.ilegiveis.join(', ') })}</p>
      )}
      {!c.diferentes.length && !c.faltando.length && (
        <p className="ok">{t('pastaJogo.conferidos', { versao })}</p>
      )}
    </>
  )
}
