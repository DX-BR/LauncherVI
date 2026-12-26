import { useCallback, useEffect, useState } from 'react'
import type { InfoCache, InfoPastaCache, TipoCacheGpu } from '@shared/cache'
import type { Projeto } from '@shared/catalog'
import type { InfoInstalacao } from '@shared/instalacoes'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { useI18n, type Chave } from './i18n'

/** Rótulos que o main manda em português (adaptadores), traduzidos na tela. */
const ROTULOS: Record<string, Chave> = {
  'Shaders e pipelines': 'cache.rotulo.shaders',
  'Cache do larp (compartilhado)': 'cache.rotulo.larp',
  'Cache do Bandaid': 'cache.rotulo.bandaid',
  'Cache do VODKA': 'cache.rotulo.vodka',
  'Cache do Vodka Continued': 'cache.rotulo.vodkaContinued',
  'Cache do Tequila': 'cache.rotulo.tequila'
}

/** Complementos de `Shaders e pipelines (...)`; os outros são nomes de placa ou de pasta. */
const COMPLEMENTOS: Record<string, Chave> = {
  'compartilhado entre versões': 'cache.rotulo.entreVersoes',
  'pasta escolhida no jogo': 'cache.rotulo.escolhidaNoJogo'
}

/** Nome do fabricante da placa nos rótulos. */
const FABRICANTE = { nvidia: 'NVIDIA', amd: 'AMD', intel: 'Intel' } as const

/** Por que limpar está bloqueado agora (null: liberado). */
export type BloqueioCache = 'jogo' | 'operacao' | null

/** Cache do projeto e versão anterior: tamanhos, abrir pasta e limpar (com confirmação). */
export function SecaoCache({
  projeto: p,
  instalacao: inst,
  bloqueio,
  /** Muda quando uma operação termina ou o jogo fecha: mede de novo (se a medição expirou). */
  versao
}: {
  projeto: Projeto
  instalacao: InfoInstalacao | null
  bloqueio: BloqueioCache
  versao: unknown
}): React.JSX.Element | null {
  const { t, fmt } = useI18n()
  const { projetos } = useDados()
  const [info, setInfo] = useState<InfoCache | null>(null)
  const [medindo, setMedindo] = useState(false)
  const [limpando, setLimpando] = useState(false)
  const [confirmando, setConfirmando] = useState<InfoPastaCache | null>(null)
  const [confirmandoGpu, setConfirmandoGpu] = useState<TipoCacheGpu | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ texto: string; avisos: string[] } | null>(null)
  const instalado = !!inst && !inst.pastaAusente

  // O estado só muda nos retornos (o efeito não chama setState direto).
  const buscar = useCallback(
    (forcar: boolean) =>
      window.launcher
        .getCacheInfo(p.id, { forcar })
        .then((i) => {
          setInfo(i)
          setErro(null)
        })
        .catch((e: unknown) => setErro(mensagemErro(e)))
        .finally(() => setMedindo(false)),
    [p.id]
  )
  useEffect(() => {
    if (instalado) void buscar(false)
  }, [instalado, buscar, versao])
  const medir = (forcar = false): Promise<void> => {
    setMedindo(true)
    return buscar(forcar)
  }

  if (!instalado) return null

  const rotulo = (pasta: InfoPastaCache): string => {
    const direto = ROTULOS[pasta.rotulo]
    if (direto) return t(direto)
    const complemento = /^Shaders e pipelines \((.+)\)$/.exec(pasta.rotulo)?.[1]
    if (!complemento) return pasta.rotulo
    const chave = COMPLEMENTOS[complemento]
    return `${t('cache.rotulo.shaders')} (${chave ? t(chave) : complemento})`
  }
  const dicaBloqueio =
    bloqueio === 'jogo'
      ? t('cache.bloqueadoJogo')
      : bloqueio === 'operacao'
        ? t('cache.bloqueadoOperacao')
        : undefined

  const limpar = (pasta: InfoPastaCache): void => {
    setErro(null)
    setResultado(null)
    setLimpando(true)
    window.launcher
      .clearCache(p.id, [pasta.caminho])
      .then((r) => {
        setConfirmando(null)
        setResultado({
          texto:
            r.liberadoBytes > 0
              ? t('cache.limpo', { tamanho: fmt.tamanho(r.liberadoBytes) })
              : t('cache.nadaALimpar'),
          avisos: r.avisos
        })
        return medir(true)
      })
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setLimpando(false))
  }

  const limparGpu = (tipo: TipoCacheGpu): void => {
    setErro(null)
    setResultado(null)
    setLimpando(true)
    window.launcher
      .clearGpuCache(p.id, tipo)
      .then((r) => {
        setConfirmandoGpu(null)
        setResultado({
          texto:
            r.liberadoBytes > 0
              ? t('cache.limpo', { tamanho: fmt.tamanho(r.liberadoBytes) })
              : t('cache.nadaALimpar'),
          avisos: r.avisos
        })
        return medir(true)
      })
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setLimpando(false))
  }
  const nomesProjetos = (ids: string[]): string =>
    ids.map((id) => projetos?.find((x) => x.id === id)?.nome ?? id).join(', ')
  const botaoLimparGpu = (tipo: TipoCacheGpu): React.JSX.Element => (
    <div className="botoes">
      <button
        type="button"
        disabled={!!bloqueio || limpando}
        title={dicaBloqueio}
        onClick={() => {
          setResultado(null)
          setConfirmando(null)
          setConfirmandoGpu(tipo)
        }}
      >
        {t('cache.limpar')}
      </button>
    </div>
  )

  const abrir = (pasta: InfoPastaCache): void => {
    setErro(null)
    window.launcher
      .openCacheFolder(p.id, pasta.caminho)
      .catch((e: unknown) => setErro(mensagemErro(e)))
  }

  return (
    <section className="cartao secao cache">
      <div className="titulo-secao">
        <h2>{t('cache.titulo')}</h2>
        <div className="botoes">
          {info && (
            <span className="suave total-cache">
              {t('cache.total', { tamanho: fmt.tamanho(info.totalBytes) })}
            </span>
          )}
          <button
            type="button"
            className="discreto"
            disabled={medindo || limpando}
            title={info ? t('cache.medidoEm', { hora: fmt.hora(info.medidoEm) }) : undefined}
            onClick={() => void medir(true)}
          >
            {medindo ? t('cache.medindo') : t('cache.medirDeNovo')}
          </button>
        </div>
      </div>
      <p className="observacao">{t('cache.explicacao')}</p>

      {!info && !erro && <p className="suave">{t('cache.medindo')}</p>}
      {info && (
        <ul className="lista-cache">
          {info.pastas.map((pasta) => (
            <li key={pasta.caminho}>
              <div className="nome-cache">
                <strong>{rotulo(pasta)}</strong>
                {pasta.externa && (
                  <span className="selo-instalada" title={t('cache.foraDica')}>
                    {t('cache.fora')}
                  </span>
                )}
                {pasta.compartilhada && (
                  <span className="selo-instalada" title={t('cache.compartilhadoDica')}>
                    {t('cache.compartilhado')}
                  </span>
                )}
                <code className="caminho-cache">{pasta.caminho}</code>
              </div>
              <span className="tamanho-cache">
                {pasta.existe ? (
                  <>
                    {fmt.tamanho(pasta.bytes)}
                    <span className="suave">
                      {pasta.arquivos === 1
                        ? t('cache.arquivo')
                        : t('cache.arquivos', { n: pasta.arquivos })}
                    </span>
                  </>
                ) : (
                  <span className="suave">{t('cache.naoExiste')}</span>
                )}
              </span>
              <div className="botoes">
                <button
                  type="button"
                  className="discreto"
                  disabled={!pasta.existe}
                  onClick={() => abrir(pasta)}
                >
                  {t('cache.abrir')}
                </button>
                <button
                  type="button"
                  disabled={!pasta.existe || pasta.arquivos === 0 || !!bloqueio || limpando}
                  title={dicaBloqueio}
                  onClick={() => {
                    setResultado(null)
                    setConfirmandoGpu(null)
                    setConfirmando(pasta)
                  }}
                >
                  {t('cache.limpar')}
                </button>
              </div>
            </li>
          ))}
          {info.gpu && info.gpu.directx.bytes > 0 && (
            <li>
              <div className="nome-cache" title={t('cache.gpu.directxDica')}>
                <strong>{t('cache.gpu.directx')}</strong>
                <span className="selo-instalada" title={t('cache.gpu.sistemaDica')}>
                  {t('cache.gpu.sistema')}
                </span>
                <code className="caminho-cache">{info.gpu.directx.caminho}</code>
              </div>
              <span className="tamanho-cache">{fmt.tamanho(info.gpu.directx.bytes)}</span>
              {botaoLimparGpu('directx')}
            </li>
          )}
          {info.gpu && info.gpu.placa.bytes > 0 && (
            <li>
              <div className="nome-cache" title={t('cache.gpu.placaDica')}>
                <strong>
                  {t('cache.gpu.placa', { fabricante: FABRICANTE[info.gpu.placa.fabricante] })}
                </strong>
                <span className="selo-instalada" title={t('cache.gpu.sistemaDica')}>
                  {t('cache.gpu.sistema')}
                </span>
                {info.gpu.placa.compartilhadoCom.length > 0 && (
                  <span className="selo-instalada" title={t('cache.gpu.compartilhadoDica')}>
                    {t('cache.gpu.compartilhadoCom', {
                      projetos: nomesProjetos(info.gpu.placa.compartilhadoCom)
                    })}
                  </span>
                )}
                <code className="caminho-cache">{info.gpu.placa.caminho}</code>
              </div>
              <span className="tamanho-cache">{fmt.tamanho(info.gpu.placa.bytes)}</span>
              {botaoLimparGpu('placa')}
            </li>
          )}
          {info.anterior && (
            <li>
              <div className="nome-cache" title={t('cache.anteriorDica')}>
                <span>
                  {t('cache.anterior', {
                    tag: info.anterior.tag,
                    tamanho: fmt.tamanho(info.anterior.bytes)
                  })}
                </span>
                <code className="caminho-cache">{info.anterior.pasta}</code>
              </div>
            </li>
          )}
        </ul>
      )}

      {confirmando && (
        <div className="confirmacao">
          <p>
            {t('cache.confirma', {
              rotulo: rotulo(confirmando),
              tamanho: fmt.tamanho(confirmando.bytes)
            })}
          </p>
          {confirmando.compartilhada && (
            <p className="observacao">{t('cache.confirmaCompartilhado')}</p>
          )}
          <div className="botoes">
            <button
              type="button"
              className="perigo"
              disabled={limpando || !!bloqueio}
              title={dicaBloqueio}
              onClick={() => limpar(confirmando)}
            >
              {limpando ? t('cache.limpando') : t('cache.limpar')}
            </button>
            <button type="button" disabled={limpando} onClick={() => setConfirmando(null)}>
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}

      {confirmandoGpu && info?.gpu && (
        <div className="confirmacao">
          <p>
            {t('cache.gpu.confirma', {
              rotulo:
                confirmandoGpu === 'directx'
                  ? t('cache.gpu.directxNaFrase')
                  : t('cache.gpu.placaNaFrase', {
                      fabricante: FABRICANTE[info.gpu.placa.fabricante]
                    }),
              tamanho: fmt.tamanho(
                confirmandoGpu === 'directx' ? info.gpu.directx.bytes : info.gpu.placa.bytes
              )
            })}
          </p>
          {confirmandoGpu === 'placa' && info.gpu.placa.compartilhadoCom.length > 0 && (
            <p className="alerta">
              {t('cache.gpu.confirmaCompartilhado', {
                projetos: nomesProjetos(info.gpu.placa.compartilhadoCom)
              })}
            </p>
          )}
          <div className="botoes">
            <button
              type="button"
              className="perigo"
              disabled={limpando || !!bloqueio}
              title={dicaBloqueio}
              onClick={() => limparGpu(confirmandoGpu)}
            >
              {limpando ? t('cache.limpando') : t('cache.limpar')}
            </button>
            <button type="button" disabled={limpando} onClick={() => setConfirmandoGpu(null)}>
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}

      {resultado && <p className="ok">{resultado.texto}</p>}
      {resultado?.avisos.map((a) => (
        <p key={a} className="alerta">
          {a}
        </p>
      ))}
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
