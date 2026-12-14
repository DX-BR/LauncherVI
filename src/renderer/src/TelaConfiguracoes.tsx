import { useEffect, useState } from 'react'
import type { AppInfo } from '@shared/api'
import type { Configuracoes, Idioma } from '@shared/configuracoes'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { SeletorVisual } from './visual/SeletorVisual'
import { useI18n } from './i18n'
import { SecaoAtualizacao } from './AtualizacaoLauncher'
import { PainelPastaJogo } from './PainelPastaJogo'
import { PainelPc } from './PainelPc'
import { SecaoChecagem } from './SecaoChecagem'
import { SecaoArmazenamento } from './SecaoArmazenamento'

/** Ação de configuração com estado de ocupado, erro e mensagem de sucesso próprios. */
function useAcao(): {
  ocupado: boolean
  erro: string | null
  ok: string | null
  agir: (acao: () => Promise<string | null | void>) => void
} {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const agir = (acao: () => Promise<string | null | void>): void => {
    setErro(null)
    setOk(null)
    setOcupado(true)
    acao()
      .then((m) => m && setOk(m))
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }
  return { ocupado, erro, ok, agir }
}

function Retorno({ erro, ok }: { erro: string | null; ok: string | null }): React.JSX.Element {
  return (
    <>
      {ok && <p className="ok">{ok}</p>}
      {erro && <p className="erro">{erro}</p>}
    </>
  )
}

function PastaInstalacao({
  config,
  definir
}: {
  config: Configuracoes
  definir: (c: Configuracoes) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const { ocupado, erro, ok, agir } = useAcao()
  return (
    <section className="cartao secao">
      <h2>{t('config.pastaInstalacao')}</h2>
      <p className="observacao">{t('config.pastaInstalacaoExplicacao')}</p>
      <div className="pasta pasta-ok">
        <span className="caminho" title={config.pastaInstalacao}>
          {config.pastaInstalacao}
          {config.pastaInstalacaoPadrao && <span className="suave"> ({t('config.padrao')})</span>}
        </span>
      </div>
      <div className="botoes">
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            agir(async () => {
              const r = await window.launcher.chooseInstallFolder()
              definir(r.configuracoes)
              return r.cancelado ? null : t('config.pastaSalva')
            })
          }
        >
          {t('config.trocarPasta')}
        </button>
        {!config.pastaInstalacaoPadrao && (
          <button
            type="button"
            disabled={ocupado}
            onClick={() =>
              agir(async () => {
                definir(await window.launcher.resetInstallFolder())
                return t('config.pastaSalva')
              })
            }
          >
            {t('config.voltarPadrao')}
          </button>
        )}
      </div>
      <Retorno erro={erro} ok={ok} />
    </section>
  )
}

function Preferencias({
  config,
  definir
}: {
  config: Configuracoes
  definir: (c: Configuracoes) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const { consultarTodos } = useDados()
  const { ocupado, erro, agir } = useAcao()
  return (
    <section className="cartao secao">
      <h2>{t('config.preferencias')}</h2>
      <label className="campo">
        <span>{t('config.idioma')}</span>
        <select
          value={config.idioma ?? ''}
          disabled={ocupado}
          onChange={(e) => {
            const idioma = (e.target.value || null) as Idioma | null
            agir(async () => definir(await window.launcher.setLanguage(idioma)))
          }}
        >
          <option value="">{t('config.idiomaSistema')}</option>
          <option value="pt-BR">Português (Brasil)</option>
          <option value="en">English</option>
          <option value="es">Español</option>
        </select>
      </label>
      <p className="observacao">{t('config.idiomaNota')}</p>

      <label className="marcar">
        <input
          type="checkbox"
          checked={config.preReleasePadrao}
          disabled={ocupado}
          onChange={(e) => {
            const ativo = e.target.checked
            agir(async () => {
              definir(await window.launcher.setPreReleaseAll(ativo))
              consultarTodos()
            })
          }}
        />
        {t('config.testeTodos')}
      </label>
      <p className="observacao">{t('config.testeTodosNota')}</p>
      {config.contadorDisponivel && (
        <>
          <label className="marcar">
            <input
              type="checkbox"
              checked={config.contadorOnline}
              disabled={ocupado}
              onChange={(e) => {
                const ativo = e.target.checked
                agir(async () => definir(await window.launcher.setOnlineCounter(ativo)))
              }}
            />
            {t('config.contador')}
          </label>
          <p className="observacao">{t('config.contadorNota')}</p>
        </>
      )}
      <label className="marcar">
        <input
          type="checkbox"
          checked={config.backupAntesDeJogar}
          disabled={ocupado}
          onChange={(e) => {
            const ativo = e.target.checked
            agir(async () => definir(await window.launcher.setBackupBeforePlay(ativo)))
          }}
        />
        {t('config.backupAntes')}
      </label>
      <p className="observacao">{t('config.backupAntesNota')}</p>
      <label className="marcar">
        <input
          type="checkbox"
          checked={config.launcherLeve}
          disabled={ocupado}
          onChange={(e) => {
            const ativo = e.target.checked
            agir(async () => definir(await window.launcher.setLightMode(ativo)))
          }}
        />
        {t('config.leve')}
      </label>
      <p className="observacao">{t('config.leveNota')}</p>
      {config.discordDisponivel && (
        <>
          <label className="marcar">
            <input
              type="checkbox"
              checked={config.discord}
              disabled={ocupado}
              onChange={(e) => {
                const ativo = e.target.checked
                agir(async () => definir(await window.launcher.setDiscord(ativo)))
              }}
            />
            {t('config.discord')}
          </label>
          <p className="observacao">{t('config.discordNota')}</p>
        </>
      )}
      <Retorno erro={erro} ok={null} />
    </section>
  )
}

function Aparencia({
  config,
  definir
}: {
  config: Configuracoes
  definir: (c: Configuracoes) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const { recarregarFundo } = useDados()
  const { ocupado, erro, ok, agir } = useAcao()
  return (
    <section className="cartao secao">
      <h2>{t('config.aparencia')}</h2>
      <h3 className="subtitulo-secao">{t('visual.titulo')}</h3>
      <p className="observacao">{t('visual.explicacao')}</p>
      <SeletorVisual />
      <h3 className="subtitulo-secao">{t('config.fundo')}</h3>
      <p className="observacao">{t('config.fundoExplicacao')}</p>
      <p>
        <strong>{config.temFundo ? t('config.fundoProprio') : t('config.fundoPadrao')}</strong>
      </p>
      <div className="botoes">
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            agir(async () => {
              const r = await window.launcher.chooseBackground()
              definir(r.configuracoes)
              recarregarFundo()
              return r.cancelado ? null : t('config.fundoSalvo')
            })
          }
        >
          {t('config.escolherFundo')}
        </button>
        {config.temFundo && (
          <button
            type="button"
            disabled={ocupado}
            onClick={() =>
              agir(async () => {
                definir(await window.launcher.clearBackground())
                recarregarFundo()
                return t('config.fundoSalvo')
              })
            }
          >
            {t('config.fundoPadraoVoltar')}
          </button>
        )}
      </div>
      <Retorno erro={erro} ok={ok} />
    </section>
  )
}

export function TelaConfiguracoes({ abrirGuia }: { abrirGuia: () => void }): React.JSX.Element {
  const { t } = useI18n()
  const { config, definirConfig, hw } = useDados()
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => {
    void window.launcher.getAppInfo().then(setInfo)
  }, [])

  return (
    <div className="tela">
      <h1 className="titulo-tela">{t('config.titulo')}</h1>
      <div className="colunas">
        <div className="coluna">
          <PainelPastaJogo />
          <section className="cartao secao">
            <h2>{t('guia.titulo')}</h2>
            <p className="observacao">{t('guia.explicacaoConfig')}</p>
            <div className="botoes">
              <button type="button" onClick={abrirGuia}>
                {t('guia.abrir')}
              </button>
            </div>
          </section>
          {config && <PastaInstalacao config={config} definir={definirConfig} />}
          {config && <Preferencias config={config} definir={definirConfig} />}
          {config && <Aparencia config={config} definir={definirConfig} />}
          <SecaoArmazenamento />
        </div>
        <div className="coluna">
          <SecaoAtualizacao />
          <PainelPc hw={hw} />
          <SecaoChecagem />
          {info && (
            <section className="cartao secao">
              <h2>{t('config.sobre')}</h2>
              <p className="observacao">
                LauncherVI v{info.version} · Electron {info.electron} · {info.platform}/{info.arch}
              </p>
              <p className="observacao">{t('config.aviso')}</p>
              <p className="observacao">{t('config.creditos')}</p>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
