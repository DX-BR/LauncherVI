import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ContaOnline } from '@shared/contador'
import { downloadAtivo } from '@shared/downloads'
import { FaixaAtualizacao } from './AtualizacaoLauncher'
import { CartaoProjeto } from './CartaoProjeto'
import { DadosProvider, useDados } from './dados'
import { I18nProvider, idiomaDoSistema, useI18n } from './i18n'
import { ID_SECAO_CHECAGEM } from './SecaoChecagem'
import { TelaConfiguracoes } from './TelaConfiguracoes'
import { TelaDownloads } from './TelaDownloads'
import { TelaGuia } from './TelaGuia'
import { TelaMods } from './TelaMods'
import { pedirJogar } from './pedidoJogar'
import { TelaProjeto } from './TelaProjeto'
import { TelaServidores } from './TelaServidores'
import { Cenario } from './visual/Cenario'
import { IconeConfig, IconeDownload, IconeJogos, IconeMods, IconeServidores } from './visual/Icones'
import { Notificacoes } from './visual/Notificacoes'
import { AtalhoVisual } from './visual/SeletorVisual'

type Tela =
  | { tipo: 'inicio' }
  | { tipo: 'projeto'; id: string }
  | { tipo: 'downloads' }
  | { tipo: 'mods'; projeto?: string }
  | { tipo: 'servidores' }
  | { tipo: 'config'; foco?: 'checagem' }
  | { tipo: 'guia' }

function TelaInicio({
  abrir,
  irConfiguracoes
}: {
  abrir: (id: string) => void
  irConfiguracoes: () => void
}): React.JSX.Element {
  const { t } = useI18n()
  const { projetos, pastaJogo, instalacoes, config } = useDados()
  const lista = config?.visualProjetos === 'lista'
  // Destaque: o projeto instalado mais recente; sem nenhum instalado, o primeiro do catálogo.
  const instalados = instalacoes ?? []
  const quando = (i: (typeof instalados)[number]): string => i.atualizadoEm ?? i.instaladoEm
  const recente = [...instalados].sort((a, b) => quando(b).localeCompare(quando(a)))[0]
  const destaque = projetos?.find((p) => p.id === recente?.projetoId) ?? projetos?.[0]
  return (
    <div className="tela">
      <header className="cabecalho-inicio">
        <div>
          <h1 className="titulo-tela">{t('inicio.titulo')}</h1>
          <p className="subtitulo">{t('inicio.subtitulo')}</p>
        </div>
        {instalados.length > 0 && (
          <span className="contagem">{t('inicio.instalados', { n: instalados.length })}</span>
        )}
      </header>
      {pastaJogo !== undefined && !pastaJogo?.valida && (
        <p className="alerta faixa">
          {t('inicio.semPastaJogo')}{' '}
          <button type="button" className="discreto" onClick={irConfiguracoes}>
            {t('projeto.escolherPasta')}
          </button>
        </p>
      )}
      {destaque && (
        <section aria-label={t('inicio.destaque')}>
          <h2 className="rotulo-secao">{t('inicio.destaque')}</h2>
          <CartaoProjeto projeto={destaque} abrir={() => abrir(destaque.id)} destaque />
        </section>
      )}
      {projetos && (
        <section aria-label={t('inicio.todos')}>
          <div className="rotulo-com-acao">
            <h2 className="rotulo-secao">{t('inicio.todos')}</h2>
            <AtalhoVisual />
          </div>
          <div className={lista ? 'lista-projetos' : 'grade'}>
            {projetos
              .filter((p) => p.id !== destaque?.id)
              .map((p) => (
                <CartaoProjeto key={p.id} projeto={p} abrir={() => abrir(p.id)} lista={lista} />
              ))}
          </div>
        </section>
      )}
    </div>
  )
}

function Conteudo(): React.JSX.Element {
  const { t } = useI18n()
  const { projetos, downloads, erro, fundo, config, definirConfig, pastaJogo, instalacoes } =
    useDados()
  const [tela, setTela] = useState<Tela>({ tipo: 'inicio' })
  // Primeira execução guiada: abre sozinha uma vez, sem pasta do jogo e sem projeto instalado.
  // Decidido durante o render, assim que os dados chegam (sem effect).
  const [guiaDecidido, setGuiaDecidido] = useState(false)
  if (!guiaDecidido && config && pastaJogo !== undefined && instalacoes) {
    setGuiaDecidido(true)
    if (config.guiaPendente && !pastaJogo?.valida && instalacoes.length === 0)
      setTela({ tipo: 'guia' })
  }
  const fecharGuia = (proxima: Tela): void => {
    setTela(proxima)
    if (config?.guiaPendente) void window.launcher.setGuideDone(true).then(definirConfig)
  }
  const [versao, setVersao] = useState<string>()
  const [online, setOnline] = useState<ContaOnline | null>(null)
  useEffect(() => {
    void window.launcher.getAppInfo().then((info) => setVersao(info.version))
    void window.launcher.getOnlineCount().then(setOnline)
    return window.launcher.onOnlineUpdate(setOnline)
  }, [])
  // Launcher leve durante a partida: a classe no <html> para as animações (styles.css).
  useEffect(() => {
    const aplicar = (leve: boolean): void => {
      document.documentElement.classList.toggle('leve', leve)
    }
    void window.launcher.getLightMode().then(aplicar)
    return window.launcher.onLightMode(aplicar)
  }, [])
  // Jump list e atalhos da área de trabalho: abre o projeto e joga.
  useEffect(() => {
    const pegar = (): void => {
      void window.launcher.takeShortcutPlay().then((id) => {
        if (!id) return
        pedirJogar(id)
        setTela({ tipo: 'projeto', id })
      })
    }
    pegar()
    return window.launcher.onShortcutPlay(pegar)
  }, [])
  const conteudo = useRef<HTMLElement>(null)
  // O conteúdo rola dentro do painel: cada tela nova começa do topo.
  useLayoutEffect(() => {
    if (tela.tipo === 'config' && tela.foco === 'checagem')
      document.getElementById(ID_SECAO_CHECAGEM)?.scrollIntoView({ block: 'start' })
    else conteudo.current?.scrollTo(0, 0)
  }, [tela])
  const ativos = Object.values(downloads).filter((d) => downloadAtivo(d.fase)).length
  const abrir = (id: string): void => setTela({ tipo: 'projeto', id })
  const irConfiguracoes = (): void => setTela({ tipo: 'config' })
  const projeto = tela.tipo === 'projeto' ? projetos?.find((p) => p.id === tela.id) : undefined

  const aba = (
    alvo: Tela['tipo'],
    icone: React.ReactNode,
    rotulo: string,
    extra?: React.ReactNode
  ): React.JSX.Element => {
    const atual = tela.tipo === alvo || (alvo === 'inicio' && tela.tipo === 'projeto')
    return (
      <button
        type="button"
        className={atual ? 'aba atual' : 'aba'}
        aria-current={atual ? 'page' : undefined}
        onClick={() => setTela({ tipo: alvo } as Tela)}
      >
        {icone}
        <span>{rotulo}</span>
        {extra}
      </button>
    )
  }

  return (
    <div className="app">
      <Cenario imagem={fundo} />
      <nav className="lateral">
        <div className="marca" aria-label="LauncherVI">
          <span className="marca-vi">VI</span>
          <span className="marca-texto">{t('nav.marca')}</span>
        </div>
        {aba('inicio', <IconeJogos />, t('nav.projetos'))}
        {aba(
          'downloads',
          <IconeDownload />,
          t('nav.downloads'),
          ativos > 0 && <span className="contador">{ativos}</span>
        )}
        {aba('mods', <IconeMods />, t('nav.mods'))}
        {aba('servidores', <IconeServidores />, t('nav.servidores'))}
        {aba('config', <IconeConfig />, t('nav.configuracoes'))}
        <div className="rodape-lateral">
          {online && (
            <span
              className="online"
              title={
                Object.entries(online.projetos)
                  .map(([id, n]) => `${projetos?.find((p) => p.id === id)?.nome ?? id}: ${n}`)
                  .join('\n') || t('nav.onlineNinguem')
              }
            >
              <span className="online-ponto" aria-hidden="true" />
              {t('nav.online', { n: online.online })} · {t('nav.jogando', { n: online.jogando })}
            </span>
          )}
          {versao && <span className="versao-app">v{versao}</span>}
        </div>
      </nav>
      <main className="conteudo" ref={conteudo}>
        <FaixaAtualizacao />
        {erro && <p className="erro">{erro}</p>}
        {tela.tipo === 'inicio' && <TelaInicio abrir={abrir} irConfiguracoes={irConfiguracoes} />}
        {tela.tipo === 'projeto' && projeto && (
          <TelaProjeto
            key={projeto.id}
            projeto={projeto}
            voltar={() => setTela({ tipo: 'inicio' })}
            irConfiguracoes={irConfiguracoes}
            irChecagem={() => setTela({ tipo: 'config', foco: 'checagem' })}
            irMods={(id) => setTela({ tipo: 'mods', projeto: id })}
          />
        )}
        {tela.tipo === 'downloads' && <TelaDownloads abrir={abrir} />}
        {tela.tipo === 'mods' && (
          <TelaMods key={tela.projeto ?? ''} projetoInicial={tela.projeto} abrirProjeto={abrir} />
        )}
        {tela.tipo === 'servidores' && <TelaServidores />}
        {tela.tipo === 'config' && (
          <TelaConfiguracoes abrirGuia={() => setTela({ tipo: 'guia' })} />
        )}
        {tela.tipo === 'guia' && (
          <TelaGuia
            concluir={() => fecharGuia({ tipo: 'inicio' })}
            abrirProjeto={(id) => fecharGuia({ tipo: 'projeto', id })}
          />
        )}
      </main>
      <Notificacoes />
    </div>
  )
}

function ComIdioma(): React.JSX.Element {
  const { config } = useDados()
  return (
    <I18nProvider idioma={config?.idioma ?? idiomaDoSistema()}>
      <Conteudo />
    </I18nProvider>
  )
}

export default function App(): React.JSX.Element {
  return (
    <DadosProvider>
      <ComIdioma />
    </DadosProvider>
  )
}
