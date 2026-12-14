import { useEffect, useMemo, useState } from 'react'
import {
  mudancasPreset,
  PRESETS_JOGO,
  presetRecomendado,
  valorAceito,
  type InfoConfigJogo,
  type MudancaJogo,
  type OpcaoJogo,
  type PresetJogo,
  type ResultadoConfigJogo
} from '@shared/settingsJogo'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

const chaveDe = (m: Pick<MudancaJogo, 'secao' | 'chave'>): string =>
  `${(m.secao ?? '').toLowerCase()}\n${m.chave.toLowerCase()}`

/**
 * settings.ini do projeto, lido de novo quando a instalação ou a partida muda (`chave`) e quando o
 * main grava o que estava guardado. null: o projeto configura pelo launcher próprio ou não está
 * instalado.
 */
export function useConfigJogo(
  id: string,
  chave: string
): { info: InfoConfigJogo | null; definir: (i: InfoConfigJogo | null) => void } {
  const [info, setInfo] = useState<InfoConfigJogo | null>(null)
  useEffect(() => {
    let vivo = true
    const ler = (): void => {
      window.launcher
        .getGameSettings(id)
        .then((i) => vivo && setInfo(i))
        .catch(() => undefined)
    }
    ler()
    const parar = window.launcher.onGameSettingsUpdate((p) => p === id && ler())
    return () => {
      vivo = false
      parar()
    }
  }, [id, chave])
  return { info, definir: setInfo }
}

/** Valores para escolher: a lista e, nas faixas pequenas de inteiros, cada número. */
function escolhas(o: OpcaoJogo): string[] | null {
  const v = o.valores
  if (!v || v.livre) return null
  const r = [...v.lista]
  for (const f of v.faixas) {
    if (!Number.isInteger(f.min) || !Number.isInteger(f.max) || f.max - f.min > 100) return null
    for (let n = f.min; n <= f.max; n++) r.push(String(n))
  }
  return r
}

function CampoTexto({
  valor,
  desabilitado,
  aceito,
  gravar,
  rotulo
}: {
  valor: string
  desabilitado: boolean
  aceito: (v: string) => boolean
  gravar: (v: string) => void
  rotulo: string
}): React.JSX.Element {
  // Novo valor de fora (gravado, guardado ou desfeito): o `key` do campo recria o estado.
  const [texto, setTexto] = useState(valor)
  const valido = aceito(texto.trim())
  const confirmar = (): void => {
    const v = texto.trim()
    if (v !== valor && aceito(v)) gravar(v)
  }
  return (
    <input
      type="text"
      aria-label={rotulo}
      value={texto}
      disabled={desabilitado}
      aria-invalid={!valido}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') confirmar()
        if (e.key === 'Escape') setTexto(valor)
      }}
    />
  )
}

function LinhaOpcao({
  o,
  valor,
  guardado,
  ocupado,
  gravar
}: {
  o: OpcaoJogo
  /** Valor mostrado: o guardado (jogo aberto) ou o do arquivo. */
  valor: string
  guardado: boolean
  ocupado: boolean
  gravar: (valor: string) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const lista = escolhas(o)
  const rotulo = o.rotulo ?? o.chave
  const temPadrao = o.valores?.lista.includes('default') ?? false
  const foraDaLista = lista !== null && !lista.some((v) => v.toLowerCase() === valor.toLowerCase())
  const dica = [o.descricao, o.variavel && t('configJogo.variavel', { variavel: o.variavel })]
    .filter(Boolean)
    .join(' ')

  return (
    <li className="opcao-jogo">
      <div className="opcao-texto">
        <span className="opcao-rotulo">
          {o.rotulo && `${o.rotulo} `}
          <code>{o.chave}</code>
          {o.reinicio && <span className="selo">{t('configJogo.reinicio')}</span>}
          {guardado && <span className="selo guardado">{t('configJogo.guardado')}</span>}
        </span>
        {dica && <span className="detalhe">{dica}</span>}
        {o.padrao && (
          <span className="detalhe">{t('configJogo.padraoVale', { valor: o.padrao })}</span>
        )}
      </div>
      <div className="opcao-controle">
        {lista ? (
          <select
            aria-label={rotulo}
            value={
              foraDaLista
                ? `\0${valor}`
                : (lista.find((v) => v.toLowerCase() === valor.toLowerCase()) ?? valor)
            }
            disabled={ocupado}
            onChange={(e) => gravar(e.target.value)}
          >
            {foraDaLista && (
              <option value={`\0${valor}`} disabled>
                {t('configJogo.foraDaLista', { valor })}
              </option>
            )}
            {lista.map((v) => (
              <option key={v} value={v}>
                {v === 'default' ? t('configJogo.padrao') : v}
              </option>
            ))}
          </select>
        ) : (
          <CampoTexto
            key={valor}
            valor={valor}
            rotulo={rotulo}
            desabilitado={ocupado}
            aceito={(v) => valorAceito(o, v)}
            gravar={gravar}
          />
        )}
        {temPadrao && valor !== 'default' && (
          <button
            type="button"
            className="discreto"
            disabled={ocupado}
            title={t('configJogo.voltarPadraoDica')}
            onClick={() => gravar('default')}
          >
            {t('configJogo.voltarPadrao')}
          </button>
        )}
      </div>
    </li>
  )
}

/** Aba Configurações da página do projeto (PLANO_RECURSOS etapa 7): settings.ini e presets. */
export function AbaConfigJogo({
  id,
  info,
  definir,
  presetInicial = null
}: {
  id: string
  info: InfoConfigJogo
  definir: (i: InfoConfigJogo | null) => void
  /** Preset já escolhido ao abrir (o aviso de crash pede o Desempenho); só mostra, não aplica. */
  presetInicial?: PresetJogo | null
}): React.JSX.Element {
  const { t, fmt } = useI18n()
  const { hw } = useDados()
  const [busca, setBusca] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [preset, setPreset] = useState<PresetJogo | null>(presetInicial)

  const vram = hw?.gpuPrincipal?.vramGb ?? null
  const sugerido = hw ? presetRecomendado(vram, hw.ramGb) : null
  const pendentes = useMemo(
    () => new Map(info.pendentes.map((m) => [chaveDe(m), m.valor])),
    [info.pendentes]
  )
  // O preset parte do que vai ficar no arquivo (com o que está guardado).
  const secoesAtuais = useMemo(
    () =>
      info.secoes.map((s) => ({
        ...s,
        opcoes: s.opcoes.map((o) => ({ ...o, valor: pendentes.get(chaveDe(o)) ?? o.valor }))
      })),
    [info.secoes, pendentes]
  )
  const previa = useMemo(
    () => (preset ? mudancasPreset(secoesAtuais, preset, vram) : []),
    [preset, secoesAtuais, vram]
  )

  const tratar = (r: ResultadoConfigJogo, ok: string): void => {
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    if (r.info) definir(r.info)
    setAviso(r.adiado ? t('configJogo.adiado') : ok)
  }
  const agir = (acao: () => Promise<void>): void => {
    setErro(null)
    setAviso(null)
    setOcupado(true)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }
  const gravar = (o: OpcaoJogo, valor: string): void =>
    agir(async () =>
      tratar(
        await window.launcher.setGameSettings(id, [{ secao: o.secao, chave: o.chave, valor }]),
        t('configJogo.gravado', { opcao: o.rotulo ?? o.chave })
      )
    )

  const termo = busca.trim().toLowerCase()
  const secoes = secoesAtuais
    .map((s) => ({
      ...s,
      opcoes: termo
        ? s.opcoes.filter((o) =>
            [o.chave, o.rotulo, o.descricao, o.valor].some((x) => x?.toLowerCase().includes(termo))
          )
        : s.opcoes
    }))
    .filter((s) => s.opcoes.length > 0)
  const nomePreset = (p: PresetJogo): string => t(`configJogo.preset.${p}`)

  if (!info.existe)
    return (
      <section className="cartao secao">
        <h2>{t('configJogo.titulo')}</h2>
        <p className="observacao">{t('configJogo.naoExiste')}</p>
        <p className="detalhe">
          <code>{info.caminho}</code>
        </p>
      </section>
    )

  return (
    <div className="config-jogo">
      <section className="cartao secao">
        <div className="titulo-secao">
          <h2>{t('configJogo.presets')}</h2>
        </div>
        <p className="observacao">{t('configJogo.presetsExplica')}</p>
        <div className="escolha-variante" role="radiogroup" aria-label={t('configJogo.presets')}>
          {PRESETS_JOGO.map((p) => (
            <label key={p} className={preset === p ? 'marcado' : undefined}>
              <input
                type="radio"
                name={`preset-${id}`}
                checked={preset === p}
                disabled={ocupado}
                onChange={() => setPreset(p)}
              />
              {nomePreset(p)}
              {sugerido === p && <span className="selo">{t('configJogo.sugerido')}</span>}
            </label>
          ))}
        </div>
        {preset && (
          <div className="confirmacao">
            {previa.length === 0 ? (
              <p>{t('configJogo.presetNada', { preset: nomePreset(preset) })}</p>
            ) : (
              <>
                <p>
                  {t('configJogo.presetMuda', { preset: nomePreset(preset), n: previa.length })}
                </p>
                <ul className="previa-preset">
                  {previa.map((m) => (
                    <li key={chaveDe(m)}>
                      {m.rotulo ?? m.chave}: <code>{m.de}</code> → <code>{m.valor}</code>
                    </li>
                  ))}
                </ul>
                <p className="detalhe">{t('configJogo.presetBackup')}</p>
              </>
            )}
            <div className="botoes">
              {previa.length > 0 && (
                <button
                  type="button"
                  className="primario"
                  disabled={ocupado}
                  onClick={() =>
                    agir(async () => {
                      tratar(
                        await window.launcher.setGameSettings(
                          id,
                          previa.map(({ secao, chave, valor }) => ({ secao, chave, valor })),
                          preset
                        ),
                        t('configJogo.presetAplicado', { preset: nomePreset(preset) })
                      )
                      setPreset(null)
                    })
                  }
                >
                  {t('configJogo.aplicar')}
                </button>
              )}
              <button type="button" disabled={ocupado} onClick={() => setPreset(null)}>
                {t('acao.cancelar')}
              </button>
            </div>
          </div>
        )}
        {info.backup && (
          <p className="detalhe">
            {t(info.backup.preset ? 'configJogo.backupPreset' : 'configJogo.backup', {
              preset: info.backup.preset ? nomePreset(info.backup.preset) : '',
              quando: fmt.dataHora(info.backup.quando)
            })}{' '}
            <button
              type="button"
              className="discreto"
              disabled={ocupado || info.jogando}
              title={info.jogando ? t('configJogo.desfazerJogando') : undefined}
              onClick={() =>
                agir(async () =>
                  tratar(await window.launcher.undoGameSettingsPreset(id), t('configJogo.desfeito'))
                )
              }
            >
              {t('configJogo.desfazer')}
            </button>
          </p>
        )}
      </section>

      {info.jogando && (
        <p className="alerta faixa">
          {t('configJogo.jogando')}
          {info.pendentes.length > 0 && (
            <>
              {' '}
              {t('configJogo.pendentes', { n: info.pendentes.length })}{' '}
              <button
                type="button"
                className="discreto"
                disabled={ocupado}
                onClick={() =>
                  agir(async () => {
                    definir(await window.launcher.discardGameSettings(id))
                  })
                }
              >
                {t('configJogo.descartar')}
              </button>
            </>
          )}
        </p>
      )}
      {aviso && <p className="ok">{aviso}</p>}
      {erro && <p className="erro">{erro}</p>}

      <div className="busca-config">
        <input
          type="search"
          placeholder={t('configJogo.buscar')}
          aria-label={t('configJogo.buscar')}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <span className="detalhe">
          <code>{info.caminho}</code>
        </span>
      </div>

      {secoes.length === 0 && <p className="observacao">{t('configJogo.nadaAchado')}</p>}
      {secoes.map((s) => (
        <section key={s.nome ?? ''} className="cartao secao">
          <h2>{s.nome ? `[${s.nome}]` : t('configJogo.semSecao')}</h2>
          {s.descricao && <p className="observacao">{s.descricao}</p>}
          <ul className="opcoes-jogo">
            {s.opcoes.map((o) => (
              <LinhaOpcao
                key={chaveDe(o)}
                o={o}
                valor={o.valor}
                guardado={pendentes.has(chaveDe(o))}
                ocupado={ocupado}
                gravar={(v) => gravar(o, v)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
