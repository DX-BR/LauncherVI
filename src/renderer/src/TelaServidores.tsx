import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  filtrarServidores,
  servidorCheio,
  URL_AMERICASM_DOWNLOAD,
  type ListaServidores,
  type Servidor
} from '@shared/servidores'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

/** Página Servidores: a lista pública do AmericasM, com o botão que abre cada servidor nele. */
export function TelaServidores(): React.JSX.Element {
  const { t } = useI18n()
  const { sessoes } = useDados()
  const [lista, setLista] = useState<ListaServidores | null>(null)
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  /** Servidor aberto por último no AmericasM. */
  const [aberto, setAberto] = useState<Servidor | null>(null)

  const carregar = useCallback(
    (forcar = false) =>
      window.launcher
        .getServers({ forcar })
        .then(setLista)
        .catch((e: unknown) => setErro(mensagemErro(e)))
        .finally(() => setCarregando(false)),
    []
  )
  useEffect(() => {
    void carregar()
  }, [carregar])

  const atualizar = (): void => {
    setErro(null)
    setAberto(null)
    setCarregando(true)
    void carregar(true)
  }

  const entrar = (s: Servidor): void => {
    setErro(null)
    setAberto(null)
    window.launcher
      .joinServer(s.id)
      .then(() => setAberto(s))
      .catch((e: unknown) => setErro(mensagemErro(e)))
  }

  const visiveis = useMemo(() => filtrarServidores(lista?.servidores ?? [], busca), [lista, busca])
  const jogando = Object.values(sessoes).some((s) => s.fase === 'rodando')
  const total = lista?.servidores.length ?? 0

  return (
    <div className="tela tela-servidores">
      <header className="cabecalho-inicio">
        <div>
          <h1 className="titulo-tela">{t('servidores.titulo')}</h1>
          <p className="subtitulo">{t('servidores.subtitulo')}</p>
        </div>
        {total > 0 && (
          <span className="contagem">
            {t('servidores.contagem', {
              n: total,
              jogadores: lista!.servidores.reduce((soma, s) => soma + s.jogadores, 0)
            })}
          </span>
        )}
      </header>

      {lista && !lista.instalado && (
        <section className="cartao secao">
          <div className="titulo-secao">
            <h2>{t('servidores.semAmericasM')}</h2>
            <button
              type="button"
              className="primario"
              onClick={() => window.open(URL_AMERICASM_DOWNLOAD, '_blank', 'noreferrer')}
            >
              {t('servidores.baixar')}
            </button>
          </div>
          <p className="suave">{t('servidores.semAmericasMDica')}</p>
        </section>
      )}

      <div className="filtros-mods">
        <input
          type="search"
          placeholder={t('servidores.buscar')}
          aria-label={t('servidores.buscar')}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <button type="button" disabled={carregando} onClick={atualizar}>
          {carregando ? t('servidores.carregando') : t('servidores.atualizar')}
        </button>
      </div>

      {erro && <p className="erro">{erro}</p>}
      {lista?.erro && (
        <p className="alerta">
          {t(lista.erro === 'rede' ? 'servidores.erroRede' : 'servidores.erroResposta')}
          {total > 0 && ` ${t('servidores.listaAntiga')}`}
        </p>
      )}
      {jogando && <p className="alerta">{t('servidores.jogoAberto')}</p>}
      {aberto && (
        <p className="ok" role="status">
          {t('servidores.abrindo', { servidor: aberto.nome })}
        </p>
      )}

      {visiveis.length > 0 && (
        <ul className="cartao lista-servidores">
          {visiveis.map((s) => (
            <li key={s.id}>
              <div
                className={s.jogadores > 0 ? 'lotacao com-gente' : 'lotacao'}
                title={t('servidores.jogadores', { n: s.jogadores, vagas: s.vagas })}
              >
                <strong>{s.jogadores}</strong>
                <span>/ {s.vagas}</span>
              </div>
              <div className="servidor-texto">
                <div className="mod-nome">
                  <strong>{s.nome}</strong>
                  {s.whitelist && (
                    <span className="selo-mod" title={t('servidores.whitelistDica')}>
                      {t('servidores.whitelist')}
                    </span>
                  )}
                  {servidorCheio(s) && <span className="selo-mod">{t('servidores.cheio')}</span>}
                </div>
                {s.descricao && <p className="servidor-descricao">{s.descricao}</p>}
                {s.tags.length > 0 && <p className="servidor-tags">{s.tags.join(' · ')}</p>}
              </div>
              <button
                type="button"
                className="primario"
                aria-label={t('servidores.entrarEm', { servidor: s.nome })}
                disabled={!lista?.instalado || jogando || servidorCheio(s)}
                onClick={() => entrar(s)}
              >
                {t('servidores.entrar')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {lista && !visiveis.length && (total > 0 || !lista.erro) && (
        <p className="suave vazio">
          {t(total > 0 ? 'servidores.nenhumComBusca' : 'servidores.nenhum')}
        </p>
      )}
      {visiveis.length > 0 && <p className="suave observacao">{t('servidores.observacao')}</p>}
    </div>
  )
}
