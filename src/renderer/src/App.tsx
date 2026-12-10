import { useState } from 'react'
import { downloadAtivo } from '@shared/downloads'
import { CartaoProjeto } from './CartaoProjeto'
import { DadosProvider, useDados } from './dados'
import { I18nProvider, idiomaDoSistema, useI18n } from './i18n'
import { TelaConfiguracoes } from './TelaConfiguracoes'
import { TelaDownloads } from './TelaDownloads'
import { TelaProjeto } from './TelaProjeto'

type Tela =
  { tipo: 'inicio' } | { tipo: 'projeto'; id: string } | { tipo: 'downloads' } | { tipo: 'config' }

function TelaInicio({
  abrir,
  irConfiguracoes
}: {
  abrir: (id: string) => void
  irConfiguracoes: () => void
}): React.JSX.Element {
  const { t } = useI18n()
  const { projetos, pastaJogo } = useDados()
  return (
    <div className="tela">
      <h1>{t('inicio.titulo')}</h1>
      <p className="subtitulo">{t('inicio.subtitulo')}</p>
      {pastaJogo !== undefined && !pastaJogo?.valida && (
        <p className="alerta faixa">
          {t('inicio.semPastaJogo')}{' '}
          <button type="button" className="discreto" onClick={irConfiguracoes}>
            {t('projeto.escolherPasta')}
          </button>
        </p>
      )}
      {projetos && (
        <section className="grade" aria-label={t('nav.projetos')}>
          {projetos.map((p) => (
            <CartaoProjeto key={p.id} projeto={p} abrir={() => abrir(p.id)} />
          ))}
        </section>
      )}
    </div>
  )
}

function Conteudo(): React.JSX.Element {
  const { t } = useI18n()
  const { projetos, downloads, erro } = useDados()
  const [tela, setTela] = useState<Tela>({ tipo: 'inicio' })
  const ativos = Object.values(downloads).filter((d) => downloadAtivo(d.fase)).length
  const abrir = (id: string): void => setTela({ tipo: 'projeto', id })
  const irConfiguracoes = (): void => setTela({ tipo: 'config' })
  const projeto = tela.tipo === 'projeto' ? projetos?.find((p) => p.id === tela.id) : undefined

  const aba = (alvo: Tela['tipo'], rotulo: string, extra?: React.ReactNode): React.JSX.Element => {
    const atual = tela.tipo === alvo || (alvo === 'inicio' && tela.tipo === 'projeto')
    return (
      <button
        type="button"
        className={atual ? 'aba atual' : 'aba'}
        aria-current={atual ? 'page' : undefined}
        onClick={() => setTela({ tipo: alvo } as Tela)}
      >
        {rotulo}
        {extra}
      </button>
    )
  }

  return (
    <div className="app">
      <nav className="barra">
        <span className="marca">LauncherVI</span>
        {aba('inicio', t('nav.projetos'))}
        {aba(
          'downloads',
          t('nav.downloads'),
          ativos > 0 && <span className="contador">{ativos}</span>
        )}
        {aba('config', t('nav.configuracoes'))}
      </nav>
      <main className="conteudo">
        {erro && <p className="erro">{erro}</p>}
        {tela.tipo === 'inicio' && <TelaInicio abrir={abrir} irConfiguracoes={irConfiguracoes} />}
        {tela.tipo === 'projeto' && projeto && (
          <TelaProjeto
            key={projeto.id}
            projeto={projeto}
            voltar={() => setTela({ tipo: 'inicio' })}
            irConfiguracoes={irConfiguracoes}
          />
        )}
        {tela.tipo === 'downloads' && <TelaDownloads abrir={abrir} />}
        {tela.tipo === 'config' && <TelaConfiguracoes />}
      </main>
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
