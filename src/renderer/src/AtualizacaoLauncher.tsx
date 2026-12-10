import { useEffect, useState } from 'react'
import type { EstadoAtualizacao } from '@shared/atualizacao'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

/** Estado do auto-update do launcher, acompanhando os avisos do main. */
export function useAtualizacaoLauncher(): EstadoAtualizacao | null {
  const [estado, setEstado] = useState<EstadoAtualizacao | null>(null)
  useEffect(() => {
    const parar = window.launcher.onLauncherUpdate(setEstado)
    void window.launcher.getLauncherUpdate().then(setEstado)
    return parar
  }, [])
  return estado
}

/** Reinicia instalando a versão baixada; devolve o erro (ex.: download em andamento). */
function useReiniciar(): { reiniciar: () => void; ocupado: boolean; erro: string | null } {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const reiniciar = (): void => {
    setErro(null)
    setOcupado(true)
    window.launcher
      .installLauncherUpdate()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }
  return { reiniciar, ocupado, erro }
}

/** Faixa no topo de todas as telas quando a versão nova já foi baixada. */
export function FaixaAtualizacao(): React.JSX.Element | null {
  const { t } = useI18n()
  const estado = useAtualizacaoLauncher()
  const { reiniciar, ocupado, erro } = useReiniciar()
  if (estado?.fase !== 'pronta') return null
  return (
    <div className="faixa faixa-atualizacao" role="status">
      <span>{t('atual.faixa', { versao: estado.versaoNova ?? '' })}</span>
      <button type="button" className="primario" disabled={ocupado} onClick={reiniciar}>
        {t('atual.reiniciar')}
      </button>
      {erro && <span className="erro">{erro}</span>}
    </div>
  )
}

/** Seção das Configurações: versão, situação e os botões. */
export function SecaoAtualizacao(): React.JSX.Element | null {
  const { t, fmt } = useI18n()
  const estado = useAtualizacaoLauncher()
  const { reiniciar, ocupado, erro } = useReiniciar()
  const [verificando, setVerificando] = useState(false)
  if (!estado) return null
  const versao = estado.versaoNova ?? ''
  const situacao =
    estado.fase === 'baixando'
      ? t('atual.baixando', { versao, progresso: estado.progresso ?? 0 })
      : estado.fase === 'pronta'
        ? t('atual.pronta', { versao })
        : estado.fase === 'erro'
          ? null
          : t(`atual.${estado.fase}`)
  const podeVerificar =
    estado.fase !== 'desativado' && estado.fase !== 'baixando' && estado.fase !== 'pronta'
  return (
    <section className="cartao secao">
      <h2>{t('atual.titulo')}</h2>
      <p>{t('atual.versao', { versao: estado.versaoAtual })}</p>
      {situacao && <p className={estado.fase === 'pronta' ? 'ok' : 'observacao'}>{situacao}</p>}
      {estado.fase === 'erro' && estado.erro && <p className="erro">{estado.erro}</p>}
      {estado.verificadoEm && (
        <p className="observacao">
          {t('atual.verificadoEm', { quando: fmt.dataHora(estado.verificadoEm) })}
        </p>
      )}
      {estado.fase !== 'desativado' && <p className="observacao">{t('atual.explicacao')}</p>}
      <div className="botoes">
        {podeVerificar && (
          <button
            type="button"
            disabled={verificando || estado.fase === 'verificando'}
            onClick={() => {
              setVerificando(true)
              void window.launcher.checkLauncherUpdate().finally(() => setVerificando(false))
            }}
          >
            {t('atual.verificar')}
          </button>
        )}
        {estado.fase === 'pronta' && (
          <button type="button" className="primario" disabled={ocupado} onClick={reiniciar}>
            {t('atual.reiniciar')}
          </button>
        )}
      </div>
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
