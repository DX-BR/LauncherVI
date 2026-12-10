import { useState } from 'react'
import type { ResultadoPastaJogo } from '@shared/hardware'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

export function PainelPastaJogo(): React.JSX.Element {
  const { t } = useI18n()
  const { pastaJogo: resultado, definirPastaJogo } = useDados()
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
        </div>
      )}
      {resultado === null && !recusada && <p className="alerta">{t('pastaJogo.naoEscolhida')}</p>}
      {erro && <p className="erro">{erro}</p>}

      <div className="botoes">
        <button type="button" onClick={escolher} disabled={ocupado}>
          {resultado ? t('pastaJogo.trocar') : t('pastaJogo.escolher')}
        </button>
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
