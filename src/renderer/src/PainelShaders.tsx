import { useEffect, useState } from 'react'
import type { ResultadoFechar } from '@shared/jogo'
import type { AndamentoShaders, InfoShaders, ThreadsShaders } from '@shared/shaders'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

/**
 * Estado dos shaders do projeto, atualizado com cada andamento da preparação e recarregado quando
 * a instalação ou a partida muda (`chave`). null: o projeto não prepara shaders.
 */
export function useShaders(
  id: string,
  chave: string
): { info: InfoShaders | null; definir: (i: InfoShaders | null) => void } {
  const [info, setInfo] = useState<InfoShaders | null>(null)
  useEffect(() => {
    let vivo = true
    const ler = (): void => {
      window.launcher
        .getShaders(id)
        .then((i) => vivo && setInfo(i))
        .catch(() => undefined)
    }
    ler()
    const parar = window.launcher.onShadersUpdate((a) => {
      if (a.projetoId !== id) return
      // O fim muda o estado do cache: lê de novo; durante, só troca o andamento.
      if (a.fase !== 'rodando') ler()
      else setInfo((i) => (i ? { ...i, andamento: a } : i))
    })
    return () => {
      vivo = false
      parar()
    }
  }, [id, chave])
  return { info, definir: setInfo }
}

function Andamento({
  a,
  abreJanela
}: {
  a: AndamentoShaders
  abreJanela: boolean
}): React.JSX.Element {
  const { t, idioma } = useI18n()
  const [agora, setAgora] = useState(() => Date.now())
  const rodando = a.fase === 'rodando'
  useEffect(() => {
    if (!rodando) return
    const timer = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [rodando])
  if (!rodando)
    return (
      <div className={a.fase === 'concluido' ? 'ok' : a.fase === 'parado' ? 'observacao' : 'erro'}>
        <p>{a.mensagem}</p>
        {a.final && <pre className="saida">{a.final}</pre>}
        {a.fase === 'falhou' && (
          <p className="observacao">
            {t('jogo.saidaCompleta')} <code>{a.log}</code>
          </p>
        )}
      </div>
    )
  const seg = Math.max(0, Math.round((agora - Date.parse(a.iniciadoEm)) / 1000))
  const tempo = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`
  const comConta = a.feitos !== undefined && !!a.total
  return (
    <div className="andamento-shaders">
      {comConta ? <progress max={a.total} value={a.feitos} /> : <progress />}
      <p className="detalhe">
        {a.etapa ?? t('shaders.preparando')}
        {comConta &&
          ` · ${t('shaders.contagem', {
            feitos: (a.feitos ?? 0).toLocaleString(idioma),
            total: (a.total ?? 0).toLocaleString(idioma)
          })}`}
        {` · ${tempo}`}
      </p>
      {abreJanela && <p className="observacao">{t('shaders.janelaAbre')}</p>}
    </div>
  )
}

/** Preparar shaders (PLANO_RECURSOS etapa 6): estado, botão com progresso, Parar e opções. */
export function PainelShaders({
  id,
  info,
  definir,
  travado
}: {
  id: string
  info: InfoShaders
  definir: (i: InfoShaders | null) => void
  /** Jogo aberto, download, instalação ou outra ação em andamento. */
  travado: boolean
}): React.JSX.Element {
  const { t } = useI18n()
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [naoFechou, setNaoFechou] = useState<ResultadoFechar | null>(null)

  const agir = (rotulo: string, acao: () => Promise<void>): void => {
    setErro(null)
    setAviso(null)
    setOcupado(rotulo)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(null))
  }
  const mudar = (op: Parameters<typeof window.launcher.setShaderOptions>[1]): void =>
    agir('opcoes', async () => definir(await window.launcher.setShaderOptions(id, op)))
  const preparar = (): void =>
    agir('preparar', async () => {
      const a = await window.launcher.prepareShaders(id)
      definir({ ...info, andamento: a, oferecer: false })
    })

  const rodando = info.andamento?.fase === 'rodando'
  const semLista = info.precisaPartida && info.estado === 'frio'
  const estado =
    info.estado === 'quente'
      ? t('shaders.prontos')
      : info.estado === 'parcial'
        ? t('shaders.parcial')
        : info.estado === 'frio'
          ? t(info.precisaPartida ? 'shaders.frioPartida' : 'shaders.frio')
          : null
  const nomeThreads: Record<ThreadsShaders, string> = {
    padrao: t('shaders.threadsPadrao'),
    maximo: t('shaders.threadsMaximo')
  }

  return (
    <div className="shaders">
      {estado && (
        <p className={info.estado === 'quente' ? 'ok' : 'observacao'}>
          <strong>{t('shaders.titulo')}:</strong> {estado}
          {info.modo === 'launcher' && ` ${t('shaders.peloLauncher')}`}
        </p>
      )}

      {info.oferecer && !rodando && (
        <div className="confirmacao">
          <p>{t('shaders.oferta')}</p>
          <div className="botoes">
            <button type="button" disabled={travado || !!ocupado} onClick={preparar}>
              {t('shaders.prepararAgora')}
            </button>
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() => mudar({ dispensarOferta: true })}
            >
              {t('shaders.agoraNao')}
            </button>
          </div>
        </div>
      )}

      {info.modo === 'preparar' && (
        <div className="linha-jogo">
          {rodando ? (
            <button
              type="button"
              disabled={!!ocupado || naoFechou !== null}
              onClick={() =>
                agir('parar', async () => {
                  const r = await window.launcher.stopShaders(id)
                  setNaoFechou(r.fechou ? null : r)
                })
              }
            >
              {ocupado === 'parar' ? t('jogo.fechando') : t('shaders.parar')}
            </button>
          ) : (
            <button
              type="button"
              disabled={travado || !!ocupado || semLista}
              title={t(info.abreJanela ? 'shaders.dicaJanela' : 'shaders.dica')}
              onClick={preparar}
            >
              {ocupado === 'preparar' ? t('jogo.iniciando') : t('shaders.preparar')}
            </button>
          )}
          <div className="escolha" role="radiogroup" aria-label={t('shaders.threads')}>
            {(['padrao', 'maximo'] as const).map((o) => (
              <label key={o} className={info.threads === o ? 'marcado' : undefined}>
                <input
                  type="radio"
                  name={`threads-${id}`}
                  checked={info.threads === o}
                  disabled={!!ocupado || rodando}
                  onChange={() => mudar({ threads: o })}
                />
                {nomeThreads[o]}
              </label>
            ))}
          </div>
          <label className="opcao-shaders" title={t('shaders.antesDica')}>
            <input
              type="checkbox"
              checked={info.prepararAntes}
              disabled={!!ocupado}
              onChange={(e) => mudar({ prepararAntes: e.target.checked })}
            />{' '}
            {t('shaders.antes')}
          </label>
        </div>
      )}

      {naoFechou && rodando && (
        <div className="confirmacao">
          <p>
            {t('shaders.naoFechou', { abertos: naoFechou.abertos.join(', ') })}{' '}
            {t('shaders.forcarExplica')}
          </p>
          <div className="botoes">
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() =>
                agir('forcar', async () => {
                  setAviso((await window.launcher.forceStopShaders(id)).mensagem)
                  setNaoFechou(null)
                })
              }
            >
              {ocupado === 'forcar' ? t('jogo.forcando') : t('jogo.forcar')}
            </button>
            <button type="button" disabled={!!ocupado} onClick={() => setNaoFechou(null)}>
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}

      {info.andamento && <Andamento a={info.andamento} abreJanela={info.abreJanela} />}
      {aviso && <p className="observacao">{aviso}</p>}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
