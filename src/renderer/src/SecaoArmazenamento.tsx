import { useCallback, useEffect, useMemo, useState } from 'react'
import type { InfoArmazenamento, InfoCache } from '@shared/cache'
import type { Projeto } from '@shared/catalog'
import { downloadAtivo } from '@shared/downloads'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

/** O que está sendo confirmado: limpar o cache ou apagar a versão anterior de um projeto, ou os downloads. */
type Confirmacao =
  | { tipo: 'cache'; projeto: Projeto; bytes: number }
  | { tipo: 'anterior'; projeto: Projeto; tag: string; bytes: number }
  | { tipo: 'downloads'; bytes: number }

/** Medição de um projeto: ainda medindo, medida ou com erro. */
type Medicao = { info: InfoCache } | { erro: string } | null

/**
 * Visão geral do espaço em disco: cada projeto instalado (instalação, cache, versão anterior) e os
 * itens do próprio launcher (downloads abandonados, cache da API, backups), com as ações de liberar.
 */
export function SecaoArmazenamento(): React.JSX.Element {
  const { t, fmt } = useI18n()
  const { projetos, instalacoes, downloads, sessoes, recarregarInstalacoes } = useDados()
  const [launcher, setLauncher] = useState<InfoArmazenamento | null>(null)
  const [medicoes, setMedicoes] = useState<Record<string, Medicao>>({})
  const [medindo, setMedindo] = useState(false)
  const [confirmando, setConfirmando] = useState<Confirmacao | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ texto: string; avisos: string[] } | null>(null)

  const instalados = (instalacoes ?? [])
    .filter((i) => !i.pastaAusente)
    .map((i) => ({ inst: i, projeto: projetos?.find((p) => p.id === i.projetoId) }))
    .filter((x): x is { inst: typeof x.inst; projeto: Projeto } => !!x.projeto)
  // Muda quando um projeto é instalado, desinstalado, atualizado ou troca de pasta: mede de novo.
  const ids = useMemo(
    () =>
      (instalacoes ?? [])
        .filter((i) => !i.pastaAusente)
        .map((i) => `${i.projetoId}\n${i.pasta}\n${i.tag}`)
        .join('|'),
    [instalacoes]
  )

  // O estado só muda nos retornos (o efeito não chama setState direto).
  const medir = useCallback(
    (forcar: boolean): Promise<void> => {
      const doLauncher = window.launcher
        .getStorageInfo()
        .then(setLauncher)
        .catch((e: unknown) => setErro(mensagemErro(e)))
      const porProjeto = ids
        .split('|')
        .filter(Boolean)
        .map((chave) => {
          const id = chave.split('\n')[0]!
          return window.launcher
            .getCacheInfo(id, { forcar })
            .then((info) => setMedicoes((m) => ({ ...m, [id]: { info } })))
            .catch((e: unknown) => setMedicoes((m) => ({ ...m, [id]: { erro: mensagemErro(e) } })))
        })
      return Promise.all([doLauncher, ...porProjeto]).then(() => setMedindo(false))
    },
    [ids]
  )
  useEffect(() => {
    void medir(false)
  }, [medir])
  const medirDeNovo = (): Promise<void> => {
    setMedindo(true)
    return medir(true)
  }

  const bloqueio = (id: string): string | undefined => {
    if (sessoes[id]?.fase === 'rodando') return t('cache.bloqueadoJogo')
    const d = downloads[id]
    if (d && downloadAtivo(d.fase)) return t('cache.bloqueadoOperacao')
    return undefined
  }

  // Total sem contar duas vezes uma pasta de cache compartilhada por dois projetos.
  const vistas = new Set<string>()
  let total = 0
  for (const { projeto } of instalados) {
    const m = medicoes[projeto.id]
    if (!m || !('info' in m)) continue
    total += m.info.instalacaoBytes + (m.info.anterior?.bytes ?? 0)
    for (const p of m.info.pastas) {
      const chave = p.caminho.toLowerCase()
      if (vistas.has(chave)) continue
      vistas.add(chave)
      total += p.bytes
    }
  }
  if (launcher)
    total +=
      launcher.downloadsAbandonados.bytes +
      launcher.downloadsEmUsoBytes +
      launcher.cacheApi.bytes +
      launcher.backups.bytes +
      (launcher.cachesGpu ? launcher.cachesGpu.directxBytes + launcher.cachesGpu.placaBytes : 0)

  const executar = (c: Confirmacao): void => {
    setErro(null)
    setResultado(null)
    setOcupado(true)
    const acao =
      c.tipo === 'cache'
        ? window.launcher.clearCache(c.projeto.id).then((r) => ({
            liberadoBytes: r.liberadoBytes,
            avisos: r.avisos
          }))
        : c.tipo === 'anterior'
          ? window.launcher.deletePreviousVersion(c.projeto.id)
          : window.launcher.deleteAbandonedDownloads()
    acao
      .then((r) => {
        setConfirmando(null)
        setResultado({
          texto:
            r.liberadoBytes > 0
              ? t('cache.limpo', { tamanho: fmt.tamanho(r.liberadoBytes) })
              : t('cache.nadaALimpar'),
          avisos: r.avisos
        })
        if (c.tipo === 'anterior') recarregarInstalacoes()
        return medirDeNovo()
      })
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  const abrirPasta = (): void => {
    setErro(null)
    window.launcher.openLauncherFolder().catch((e: unknown) => setErro(mensagemErro(e)))
  }

  return (
    <section className="cartao secao cache armazenamento">
      <div className="titulo-secao">
        <h2>{t('armazenamento.titulo')}</h2>
        <div className="botoes">
          {launcher && (
            <span className="suave total-cache">
              {t('cache.total', { tamanho: fmt.tamanho(total) })}
            </span>
          )}
          <button
            type="button"
            className="discreto"
            disabled={medindo || ocupado}
            title={
              launcher ? t('cache.medidoEm', { hora: fmt.hora(launcher.medidoEm) }) : undefined
            }
            onClick={() => void medirDeNovo()}
          >
            {medindo ? t('cache.medindo') : t('cache.medirDeNovo')}
          </button>
        </div>
      </div>
      <p className="observacao">{t('armazenamento.explicacao')}</p>

      <ul className="lista-cache">
        {instalados.length === 0 && (
          <li>
            <span className="suave">{t('armazenamento.nenhum')}</span>
          </li>
        )}
        {instalados.map(({ projeto, inst }) => {
          const m = medicoes[projeto.id]
          const info = m && 'info' in m ? m.info : null
          const motivo = bloqueio(projeto.id)
          const cache = info?.totalBytes ?? 0
          return (
            <li key={projeto.id}>
              <div className="nome-cache">
                <strong>{projeto.nome}</strong>
                <span className="suave">{inst.tag}</span>
                {info && (
                  <span className="partes-armazenamento">
                    {t('armazenamento.partes', {
                      instalacao: fmt.tamanho(info.instalacaoBytes),
                      cache: fmt.tamanho(cache)
                    })}
                    {info.anterior &&
                      ' · ' +
                        t('armazenamento.anterior', {
                          tag: info.anterior.tag,
                          tamanho: fmt.tamanho(info.anterior.bytes)
                        })}
                  </span>
                )}
                {m && 'erro' in m && <span className="erro">{m.erro}</span>}
              </div>
              <span className="tamanho-cache">
                {info ? (
                  fmt.tamanho(info.instalacaoBytes + cache + (info.anterior?.bytes ?? 0))
                ) : (
                  <span className="suave">{m ? '—' : t('cache.medindo')}</span>
                )}
              </span>
              <div className="botoes">
                <button
                  type="button"
                  disabled={!info || cache === 0 || !!motivo || ocupado}
                  title={motivo}
                  onClick={() => {
                    setResultado(null)
                    setConfirmando({ tipo: 'cache', projeto, bytes: cache })
                  }}
                >
                  {t('armazenamento.limparCache')}
                </button>
                {info?.anterior && (
                  <button
                    type="button"
                    disabled={!!motivo || ocupado}
                    title={motivo ?? t('cache.anteriorDica')}
                    onClick={() => {
                      setResultado(null)
                      setConfirmando({
                        tipo: 'anterior',
                        projeto,
                        tag: info.anterior!.tag,
                        bytes: info.anterior!.bytes
                      })
                    }}
                  >
                    {t('armazenamento.apagarAnterior', { tag: info.anterior.tag })}
                  </button>
                )}
              </div>
            </li>
          )
        })}

        {launcher && (
          <>
            <li>
              <div className="nome-cache" title={t('armazenamento.downloadsDica')}>
                <strong>{t('armazenamento.downloads')}</strong>
                {launcher.downloadsEmUsoBytes > 0 && (
                  <span className="suave">
                    {t('armazenamento.downloadsEmUso', {
                      tamanho: fmt.tamanho(launcher.downloadsEmUsoBytes)
                    })}
                  </span>
                )}
              </div>
              <span className="tamanho-cache">
                {fmt.tamanho(launcher.downloadsAbandonados.bytes)}
                <span className="suave">
                  {launcher.downloadsAbandonados.arquivos === 1
                    ? t('cache.arquivo')
                    : t('cache.arquivos', { n: launcher.downloadsAbandonados.arquivos })}
                </span>
              </span>
              <div className="botoes">
                <button
                  type="button"
                  disabled={launcher.downloadsAbandonados.arquivos === 0 || ocupado}
                  onClick={() => {
                    setResultado(null)
                    setConfirmando({
                      tipo: 'downloads',
                      bytes: launcher.downloadsAbandonados.bytes
                    })
                  }}
                >
                  {t('armazenamento.apagar')}
                </button>
              </div>
            </li>
            <li>
              <div className="nome-cache" title={t('armazenamento.cacheApiDica')}>
                <strong>{t('armazenamento.cacheApi')}</strong>
              </div>
              <span className="tamanho-cache">{fmt.tamanho(launcher.cacheApi.bytes)}</span>
              <span />
            </li>
            <li>
              <div className="nome-cache" title={t('armazenamento.backupsDica')}>
                <strong>{t('armazenamento.backups')}</strong>
                <span className="suave">
                  {launcher.backups.quantidade === 1
                    ? t('armazenamento.umBackup')
                    : t('armazenamento.backupsQuantidade', { n: launcher.backups.quantidade })}
                </span>
              </div>
              <span className="tamanho-cache">{fmt.tamanho(launcher.backups.bytes)}</span>
              <span />
            </li>
            {launcher.cachesGpu &&
              launcher.cachesGpu.directxBytes + launcher.cachesGpu.placaBytes > 0 && (
                <li>
                  <div className="nome-cache" title={t('armazenamento.cachesGpuDica')}>
                    <strong>{t('armazenamento.cachesGpu')}</strong>
                    <span className="suave">
                      {t('armazenamento.cachesGpuPartes', {
                        directx: fmt.tamanho(launcher.cachesGpu.directxBytes),
                        placa: fmt.tamanho(launcher.cachesGpu.placaBytes)
                      })}
                    </span>
                    {launcher.cachesGpu.directxSobraBytes > 0 && (
                      <span className="suave">
                        {t('armazenamento.cachesGpuSobra', {
                          tamanho: fmt.tamanho(launcher.cachesGpu.directxSobraBytes)
                        })}
                      </span>
                    )}
                  </div>
                  <span className="tamanho-cache">
                    {fmt.tamanho(launcher.cachesGpu.directxBytes + launcher.cachesGpu.placaBytes)}
                  </span>
                  <span />
                </li>
              )}
          </>
        )}
      </ul>

      {confirmando && (
        <div className="confirmacao">
          <p>
            {confirmando.tipo === 'cache'
              ? t('armazenamento.confirmaCache', {
                  projeto: confirmando.projeto.nome,
                  tamanho: fmt.tamanho(confirmando.bytes)
                })
              : confirmando.tipo === 'anterior'
                ? t('armazenamento.confirmaAnterior', {
                    tag: confirmando.tag,
                    projeto: confirmando.projeto.nome,
                    tamanho: fmt.tamanho(confirmando.bytes)
                  })
                : t('armazenamento.confirmaDownloads', {
                    tamanho: fmt.tamanho(confirmando.bytes)
                  })}
          </p>
          <div className="botoes">
            <button
              type="button"
              className="perigo"
              disabled={ocupado}
              onClick={() => executar(confirmando)}
            >
              {ocupado
                ? t('armazenamento.apagando')
                : confirmando.tipo === 'cache'
                  ? t('cache.limpar')
                  : t('armazenamento.apagar')}
            </button>
            <button type="button" disabled={ocupado} onClick={() => setConfirmando(null)}>
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}

      <div className="botoes">
        <button type="button" className="discreto" onClick={abrirPasta}>
          {t('armazenamento.abrirPasta')}
        </button>
      </div>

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
