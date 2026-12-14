import { useMemo, useState } from 'react'
import {
  avaliarPc,
  contarRuins,
  type EstadoItem,
  type IdCorrecao,
  type ItemChecagem
} from '@shared/checagem'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { useI18n, type Chave } from './i18n'

export const ID_SECAO_CHECAGEM = 'checar-pc'

const ORDEM: Record<EstadoItem, number> = { ruim: 0, aviso: 1, info: 2, ok: 3 }
const ROTULO: Record<EstadoItem, Chave> = {
  ok: 'checagem.estado.ok',
  aviso: 'checagem.estado.aviso',
  ruim: 'checagem.estado.ruim',
  info: 'checagem.estado.info'
}

/** Itens da última checagem, no idioma da tela (vazio enquanto ela não volta). */
export function useItensChecagem(): ItemChecagem[] {
  const { checagem } = useDados()
  const { checagem: textos } = useI18n()
  return useMemo(() => (checagem ? avaliarPc(checagem, textos) : []), [checagem, textos])
}

/** Tela "Checar o PC" (em Configurações): cada item com o estado e, se for seguro, a correção. */
export function SecaoChecagem(): React.JSX.Element {
  const { t, fmt, checagem: textos } = useI18n()
  const { checagem, erroChecagem, rechecar } = useDados()
  const itens = useItensChecagem()
  const [ocupado, setOcupado] = useState(false)
  const [retorno, setRetorno] = useState<{ ok: boolean; mensagem: string } | null>(null)

  const ordenados = [...itens].sort((a, b) => ORDEM[a.estado] - ORDEM[b.estado])
  const ruins = contarRuins(itens)
  const avisos = itens.filter((i) => i.estado === 'aviso').length
  const adminPendentes = itens.filter((i) => i.correcao?.admin && !i.reiniciar)

  const corrigir = (ids: IdCorrecao[]): void => {
    setOcupado(true)
    setRetorno(null)
    window.launcher
      .fixPc(ids)
      .then(async (r) => {
        await rechecar(r.leitura)
        setRetorno({ ok: r.ok, mensagem: r.mensagem })
      })
      .catch((e: unknown) => setRetorno({ ok: false, mensagem: mensagemErro(e) }))
      .finally(() => setOcupado(false))
  }

  const checarDeNovo = (): void => {
    setOcupado(true)
    setRetorno(null)
    void rechecar().finally(() => setOcupado(false))
  }

  return (
    <section
      className="cartao secao checagem"
      id={ID_SECAO_CHECAGEM}
      aria-busy={!checagem || ocupado}
    >
      <h2>{t('checagem.titulo')}</h2>
      <p className="observacao">{t('checagem.explicacao')}</p>

      {erroChecagem && <p className="erro">{t('checagem.erro', { erro: erroChecagem })}</p>}
      {!checagem && !erroChecagem && <p className="suave">{t('checagem.lendo')}</p>}

      {checagem && (
        <>
          <p className="checagem-resumo">
            <strong className={ruins ? 'erro' : avisos ? 'alerta' : 'ok'}>
              {ruins || avisos
                ? [
                    ...(ruins ? [t('checagem.ruins', { n: ruins })] : []),
                    ...(avisos ? [t('checagem.avisos', { n: avisos })] : [])
                  ].join(' · ')
                : t('checagem.tudoOk')}
            </strong>{' '}
            <span className="suave">
              {t('checagem.feitaEm', { hora: fmt.hora(checagem.feitaEm) })}
            </span>
          </p>
          <ul className="checagem-itens">
            {ordenados.map((item) => (
              <li key={item.id} className={`checagem-item checagem-${item.estado}`}>
                <div className="checagem-cabeca">
                  <span className={`selo-checagem selo-${item.estado}`}>
                    {t(ROTULO[item.estado])}
                  </span>
                  <strong>{item.titulo}</strong>
                </div>
                <p className="observacao">{item.detalhe}</p>
                {item.reiniciar ? (
                  <p className="alerta checagem-correcao">{textos.reiniciar}</p>
                ) : (
                  item.correcao && (
                    <div className="checagem-correcao">
                      <p className="observacao">
                        {item.correcao.descricao}{' '}
                        <span className="etiqueta-correcao">
                          {t(item.correcao.admin ? 'checagem.admin' : 'checagem.semAdmin')}
                        </span>
                        {item.correcao.reinicio && (
                          <span className="etiqueta-correcao">{t('checagem.reinicio')}</span>
                        )}
                      </p>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => corrigir([item.correcao!.id])}
                      >
                        {t('checagem.corrigir')}
                      </button>
                    </div>
                  )
                )}
              </li>
            ))}
          </ul>
          {adminPendentes.length > 1 && (
            <div className="checagem-admin">
              <p className="observacao">{t('checagem.corrigirAdminNota')}</p>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => corrigir(adminPendentes.map((i) => i.correcao!.id))}
              >
                {t('checagem.corrigirAdmin', { n: adminPendentes.length })}
              </button>
            </div>
          )}
        </>
      )}

      {retorno && <p className={retorno.ok ? 'ok' : 'erro'}>{retorno.mensagem}</p>}
      <div className="botoes">
        <button type="button" disabled={ocupado} onClick={checarDeNovo}>
          {t('checagem.deNovo')}
        </button>
      </div>
    </section>
  )
}

/** Atalho na página do projeto quando a checagem achou algo ruim. */
export function FaixaChecagem({ abrir }: { abrir: () => void }): React.JSX.Element | null {
  const { t } = useI18n()
  const ruins = contarRuins(useItensChecagem())
  if (!ruins) return null
  return (
    <p className="alerta faixa">
      {ruins === 1 ? t('checagem.atalhoUm') : t('checagem.atalhoVarios', { n: ruins })}{' '}
      <button type="button" className="discreto" onClick={abrir}>
        {t('checagem.abrir')}
      </button>
    </p>
  )
}

/** Estado real da paginação, mostrado junto do aviso de RAM do catálogo. */
export function LinhaPaginacao({ abrir }: { abrir: () => void }): React.JSX.Element | null {
  const { t } = useI18n()
  const item = useItensChecagem().find((i) => i.id === 'paginacao')
  if (!item) return null
  return (
    <p className={`linha-paginacao ${item.estado === 'ok' ? 'suave' : 'alerta'}`}>
      {t('checagem.paginacao', { estado: item.detalhe })}{' '}
      <button type="button" className="discreto" onClick={abrir}>
        {t('checagem.abrir')}
      </button>
    </p>
  )
}
