import { useCallback, useEffect, useMemo, useState } from 'react'
import { downloadAtivo } from '@shared/downloads'
import type { Projeto } from '@shared/catalog'
import type { InfoInstalacao } from '@shared/instalacoes'
import {
  CATEGORIAS_MOD,
  type CategoriaMod,
  type InfoMods,
  type ModDoCatalogo,
  type ModListado,
  type ProjetoComMods,
  type VisaoMods
} from '@shared/mods'
import { useDados } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

type Traduzir = ReturnType<typeof useI18n>['t']

/**
 * Página Mods: o catálogo por categoria, e para cada mod em que projeto instalar. Cada projeto
 * instalado que aceita mods tem a pasta `mods` dele; os mods de um não aparecem no outro.
 */
export function TelaMods({
  projetoInicial,
  abrirProjeto
}: {
  /** Já filtra a página por este projeto (vindo do "Gerenciar mods" da página do projeto). */
  projetoInicial?: string
  abrirProjeto: (id: string) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const { sessoes, downloads } = useDados()
  const [visao, setVisao] = useState<VisaoMods | undefined>(undefined)
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState<CategoriaMod | null>(null)
  /** Aba aberta: 'catalogo' ou o id do port (projeto) que está sendo gerenciado. */
  const [aba, setAba] = useState<string>(projetoInicial ?? 'catalogo')
  /** Filtro de projeto do catálogo (o "Ver mods para..." de um port já o escolhe). */
  const [filtro, setFiltro] = useState<string | null>(null)
  /** Projeto escolhido no "Instalar em" de cada mod. */
  const [destino, setDestino] = useState<Record<string, string>>({})
  /** `projeto:mod` em operação, ou 'verificar'. */
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [confirmarRemover, setConfirmarRemover] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string[]>([])

  const carregar = useCallback(
    (forcar = false) =>
      window.launcher
        .getModsOverview({ forcar })
        .then(setVisao)
        .catch((e: unknown) => setErro(mensagemErro(e))),
    []
  )
  useEffect(() => {
    void carregar()
  }, [carregar])

  // O filtro aponta para um projeto que não aceita mods (ou foi desinstalado): mostra todos.
  const projetos = visao?.projetos ?? []
  const port = projetos.find((p) => p.id === aba)
  const filtroValido = filtro && projetos.some((p) => p.id === filtro) ? filtro : null
  const visiveis = filtroValido ? projetos.filter((p) => p.id === filtroValido) : projetos

  /** Por que não dá para mexer nos mods do projeto agora (jogo aberto, download). */
  const travado = (projetoId: string): string | null =>
    sessoes[projetoId]?.fase === 'rodando'
      ? t('mods.jogoAberto')
      : Object.values(downloads).some((d) => d.projetoId === projetoId && downloadAtivo(d.fase))
        ? t('mods.operacao')
        : null

  const agir = (chave: string, acao: () => Promise<string[] | void>): void => {
    setErro(null)
    setOk([])
    setOcupado(chave)
    acao()
      .then(async (msgs) => {
        if (msgs) setOk(msgs)
        await carregar()
      })
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(null))
  }

  const instalar = (p: ProjetoComMods, m: { id: string }): void =>
    agir(`${p.id}:${m.id}`, async () => {
      const r = await window.launcher.installMod(p.id, m.id)
      return [
        `${p.nome}: ${r.mensagem}`,
        ...(r.mantidos?.length ? [t('mods.mantidos', { arquivos: r.mantidos.join(', ') })] : [])
      ]
    })

  const termo = busca.trim().toLowerCase()
  const mods = useMemo(
    () =>
      (visao?.mods ?? []).filter(
        (m) =>
          (!categoria || m.categoria === categoria) &&
          (!filtroValido || m.projetos.some((p) => p.id === filtroValido)) &&
          (!termo || [m.nome, m.descricao, m.repo].some((x) => x.toLowerCase().includes(termo)))
      ),
    [visao, categoria, filtroValido, termo]
  )
  const categorias = CATEGORIAS_MOD.filter((c) => visao?.mods.some((m) => m.categoria === c))

  return (
    <div className="tela tela-mods">
      <h1 className="titulo-tela">{t('mods.titulo')}</h1>
      <p className="subtitulo">
        {t('mods.subtitulo')}{' '}
        <a href="https://portwatch-vi.xyz/mods/" target="_blank" rel="noreferrer">
          {t('mods.maisNoPortwatch')}
        </a>
      </p>

      <div className="abas-projeto abas-mods" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={!port}
          className={port ? undefined : 'atual'}
          onClick={() => setAba('catalogo')}
        >
          {t('mods.abaCatalogo')}
        </button>
        {projetos.map((p) => {
          const n =
            p.info.mods.filter((m) => m.instalado).length +
            p.info.manuais.filter((m) => m.daInstalacao).length
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={port?.id === p.id}
              className={port?.id === p.id ? 'atual' : undefined}
              onClick={() => setAba(p.id)}
            >
              {p.nome}
              {n > 0 && <span className="contador-aba">{n}</span>}
            </button>
          )
        })}
      </div>

      {visao === undefined && !erro && <p className="suave">{t('mods.carregando')}</p>}
      {visao?.aviso && <p className="alerta">{visao.aviso}</p>}
      {ok.map((m) => (
        <p key={m} className="ok">
          {m}
        </p>
      ))}
      {erro && <p className="erro">{erro}</p>}
      {visao && !projetos.length && <p className="alerta">{t('mods.nenhumProjeto')}</p>}

      {port && (
        <PainelPort
          projeto={port}
          catalogo={visao?.mods ?? []}
          ocupado={ocupado}
          travado={travado(port.id)}
          confirmarRemover={confirmarRemover}
          setConfirmarRemover={setConfirmarRemover}
          instalar={instalar}
          agir={agir}
          verificar={() => {
            setErro(null)
            setOcupado('verificar')
            void carregar(true).finally(() => setOcupado(null))
          }}
          verCatalogo={() => {
            setFiltro(port.id)
            setAba('catalogo')
          }}
          abrirProjeto={abrirProjeto}
          t={t}
        />
      )}

      {!port && visao && (
        <>
          <div className="filtros-mods">
            <input
              type="search"
              placeholder={t('mods.buscar')}
              aria-label={t('mods.buscar')}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
            <label className="filtro-projeto">
              <span>{t('mods.projeto')}</span>
              <select
                value={filtroValido ?? ''}
                onChange={(e) => setFiltro(e.target.value || null)}
                disabled={!projetos.length}
              >
                <option value="">{t('mods.todosProjetos')}</option>
                {projetos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() => {
                setErro(null)
                setOcupado('verificar')
                void carregar(true).finally(() => setOcupado(null))
              }}
            >
              {ocupado === 'verificar' ? t('mods.carregando') : t('mods.verificar')}
            </button>
          </div>

          <div className="categorias-mods" role="group" aria-label={t('mods.categoria')}>
            {[null, ...categorias].map((c) => (
              <button
                key={c ?? 'todas'}
                type="button"
                className={categoria === c ? 'atual' : undefined}
                aria-pressed={categoria === c}
                onClick={() => setCategoria(c)}
              >
                {c ? t(`mods.cat.${c}`) : t('mods.todas')}
              </button>
            ))}
          </div>

          <div className="grade-mods">
            {mods.length === 0 && <p className="suave vazio">{t('mods.nenhumMod')}</p>}
            {mods.map((m) => (
              <CartaoMod
                key={m.id}
                mod={m}
                projetos={visiveis}
                destino={destino[m.id]}
                escolherDestino={(id) => setDestino((d) => ({ ...d, [m.id]: id }))}
                ocupado={ocupado}
                travado={travado}
                confirmarRemover={confirmarRemover}
                setConfirmarRemover={setConfirmarRemover}
                instalar={instalar}
                agir={agir}
                abrirPort={setAba}
                t={t}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function CartaoMod({
  mod: m,
  projetos,
  destino,
  escolherDestino,
  ocupado,
  travado,
  confirmarRemover,
  setConfirmarRemover,
  instalar,
  agir,
  abrirPort,
  t
}: {
  mod: ModDoCatalogo
  /** Projetos instalados que aceitam mods (já filtrados pelo seletor de projeto). */
  projetos: ProjetoComMods[]
  destino: string | undefined
  escolherDestino: (id: string) => void
  ocupado: string | null
  travado: (projetoId: string) => string | null
  confirmarRemover: string | null
  setConfirmarRemover: (chave: string | null) => void
  instalar: (p: ProjetoComMods, m: { id: string }) => void
  agir: (chave: string, acao: () => Promise<string[] | void>) => void
  /** Abre a aba do port. */
  abrirPort: (id: string) => void
  t: Traduzir
}): React.JSX.Element {
  // O estado do mod em cada projeto (só os projetos em que ele funciona).
  const nos = projetos.flatMap((p) => {
    const l = p.info.mods.find((x) => x.id === m.id)
    return l ? [{ p, l }] : []
  })
  const instalados = nos.filter((x) => x.l.instalado)
  const candidatos = nos.filter((x) => !x.l.instalado)
  const alvo = candidatos.find((x) => x.p.id === destino) ?? candidatos[0]
  const instaladosEm = new Set(projetos.map((p) => p.id))

  return (
    <article className="cartao cartao-mod">
      <CapaMod mod={m} />
      <header className="mod-topo">
        <div className="mod-nome">
          <strong>{m.nome}</strong>
          {m.ultima && <span className="suave">{t('mods.versao', { tag: m.ultima.tag })}</span>}
        </div>
        <span className={`selo-categoria cat-${m.categoria}`}>{t(`mods.cat.${m.categoria}`)}</span>
      </header>
      <p className="mod-descricao">{m.descricao}</p>
      <p className="suave mod-detalhes">
        <a href={m.links.repo} target="_blank" rel="noreferrer">
          {m.repo}
        </a>
        {' · '}
        {t('mods.licenca', { licenca: m.licenca })}
        {m.requer.length > 0 && <> · {t('mods.requer', { mods: m.requer.join(', ') })}</>}
        {m.incompativel.length > 0 && (
          <> · {t('mods.incompativel', { mods: m.incompativel.join(', ') })}</>
        )}
      </p>
      <p className="funciona-em">
        <span className="suave">{t('mods.funcionaEm')}</span>
        {m.projetos.map((p) => (
          <span
            key={p.id}
            className={`projeto-mod${instaladosEm.has(p.id) ? ' tenho' : ''}`}
            title={p.testado ? undefined : t('mods.semTesteDica')}
          >
            {p.nome}
            {!p.testado && <em> · {t('mods.semTeste')}</em>}
          </span>
        ))}
      </p>

      {instalados.length > 0 && (
        <ul className="mod-instalacoes">
          {instalados.map(({ p, l }) => (
            <LinhaInstalado
              key={p.id}
              projeto={p}
              mod={l}
              ocupado={ocupado}
              travado={travado(p.id)}
              confirmar={confirmarRemover === `${p.id}:${m.id}`}
              setConfirmar={(sim) => setConfirmarRemover(sim ? `${p.id}:${m.id}` : null)}
              instalar={() => instalar(p, m)}
              agir={agir}
              titulo={
                <button type="button" className="link-projeto" onClick={() => abrirPort(p.id)}>
                  {p.nome}
                </button>
              }
              t={t}
            />
          ))}
        </ul>
      )}

      {alvo ? (
        <div className="mod-instalar">
          {candidatos.length > 1 ? (
            <label>
              <span>{t('mods.instalarEm')}</span>
              <select value={alvo.p.id} onChange={(e) => escolherDestino(e.target.value)}>
                {candidatos.map(({ p }) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="suave">{t('mods.instalarEm')}</span>
          )}
          {candidatos.length === 1 && <strong>{alvo.p.nome}</strong>}
          <button
            type="button"
            className="primario"
            disabled={!!ocupado || !!travado(alvo.p.id) || !!alvo.l.bloqueio}
            title={alvo.l.bloqueio ?? travado(alvo.p.id) ?? undefined}
            onClick={() => instalar(alvo.p, m)}
          >
            {ocupado === `${alvo.p.id}:${m.id}` ? t('mods.instalando') : t('mods.instalar')}
          </button>
          {alvo.l.bloqueio && <p className="suave">{alvo.l.bloqueio}</p>}
          {!alvo.l.bloqueio && travado(alvo.p.id) && <p className="suave">{travado(alvo.p.id)}</p>}
          {alvo.l.semTeste && (
            <p className="alerta">
              {t('mods.avisoSemTeste', { mod: m.nome, projeto: alvo.p.nome })}
            </p>
          )}
        </div>
      ) : (
        instalados.length === 0 && (
          <p className="suave">
            {projetos.length
              ? t('mods.nenhumDestino')
              : t('mods.instaleUmProjeto', { projetos: m.projetos.map((p) => p.nome).join(', ') })}
          </p>
        )
      )}
    </article>
  )
}

/** A imagem do mod (do repositório do autor); sem ela, ou se não carregar, a inicial do nome. */
function CapaMod({ mod: m }: { mod: ModDoCatalogo }): React.JSX.Element {
  const [falhou, setFalhou] = useState(false)
  return (
    <div className={`capa-mod cat-${m.categoria}`}>
      {m.imagem && !falhou ? (
        <img
          src={m.imagem}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFalhou(true)}
        />
      ) : (
        <span aria-hidden="true">{m.nome.charAt(0)}</span>
      )}
    </div>
  )
}

function LinhaInstalado({
  projeto: p,
  mod: m,
  ocupado,
  travado,
  confirmar,
  setConfirmar,
  instalar,
  agir,
  titulo,
  t
}: {
  projeto: ProjetoComMods
  mod: ModListado
  ocupado: string | null
  travado: string | null
  confirmar: boolean
  setConfirmar: (sim: boolean) => void
  instalar: () => void
  agir: (chave: string, acao: () => Promise<string[] | void>) => void
  /** O que identifica a linha: o projeto (no catálogo) ou o mod (na aba do port). */
  titulo: React.ReactNode
  t: Traduzir
}): React.JSX.Element | null {
  const i = m.instalado
  if (!i) return null
  const chave = `${p.id}:${m.id}`
  const bloqueado = !!ocupado || !!travado
  const novaVersao = m.ultima && m.ultima.tag !== i.tag ? m.ultima.tag : null
  return (
    <li className={i.ligado ? undefined : 'desligado'}>
      <div className="mod-topo">
        <div className="mod-nome">
          {titulo}
          <span className={`selo-mod ${i.ligado ? 'ligado' : ''}`}>
            {t(i.ligado ? 'mods.ligado' : 'mods.desligado')}
          </span>
          <span className="suave">{t('mods.versao', { tag: i.tag })}</span>
        </div>
        <div className="botoes">
          {(novaVersao || i.faltando.length > 0) && (
            <button type="button" className="primario" disabled={bloqueado} onClick={instalar}>
              {ocupado === chave
                ? t('mods.instalando')
                : novaVersao
                  ? t('mods.atualizarPara', { tag: novaVersao })
                  : t('mods.reinstalar')}
            </button>
          )}
          <button
            type="button"
            disabled={bloqueado}
            onClick={() =>
              agir(chave, async () => [
                `${p.nome}: ${(await window.launcher.setModEnabled(p.id, m.id, !i.ligado)).mensagem}`
              ])
            }
          >
            {t(i.ligado ? 'mods.desligar' : 'mods.ligar')}
          </button>
          <button
            type="button"
            disabled={bloqueado || confirmar}
            onClick={() => setConfirmar(true)}
          >
            {t('mods.remover')}
          </button>
        </div>
      </div>
      {travado && <p className="suave">{travado}</p>}
      {m.aviso && <p className="alerta">{m.aviso}</p>}
      {i.faltando.length > 0 && (
        <p className="alerta">{t('mods.faltando', { arquivos: i.faltando.join(', ') })}</p>
      )}
      {i.editados.length > 0 && (
        <p className="suave">{t('mods.editados', { arquivos: i.editados.join(', ') })}</p>
      )}
      {confirmar && (
        <div className="aviso-troca">
          <p>{t('mods.removerConfirma', { mod: m.nome })}</p>
          <div className="botoes">
            <button
              type="button"
              className="primario"
              disabled={bloqueado}
              onClick={() =>
                agir(chave, async () => {
                  const r = await window.launcher.removeMod(p.id, m.id)
                  setConfirmar(false)
                  return [`${p.nome}: ${r.mensagem}`]
                })
              }
            >
              {t('mods.remover')}
            </button>
            <button type="button" disabled={!!ocupado} onClick={() => setConfirmar(false)}>
              {t('acao.cancelar')}
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

/** Aba de um port: os mods instalados nele, os arquivos postos à mão e a pasta `mods`. */
function PainelPort({
  projeto: p,
  catalogo,
  ocupado,
  travado,
  confirmarRemover,
  setConfirmarRemover,
  instalar,
  agir,
  verificar,
  verCatalogo,
  abrirProjeto,
  t
}: {
  projeto: ProjetoComMods
  catalogo: ModDoCatalogo[]
  ocupado: string | null
  travado: string | null
  confirmarRemover: string | null
  setConfirmarRemover: (chave: string | null) => void
  instalar: (p: ProjetoComMods, m: { id: string }) => void
  agir: (chave: string, acao: () => Promise<string[] | void>) => void
  verificar: () => void
  verCatalogo: () => void
  abrirProjeto: (id: string) => void
  t: Traduzir
}): React.JSX.Element {
  const instalados = p.info.mods.filter((m) => m.instalado)
  const ligados = instalados.filter((m) => m.instalado?.ligado).length
  const manuais = p.info.manuais.filter((m) => m.daInstalacao)
  const compartilhadas = new Map<string, string[]>()
  for (const m of p.info.manuais.filter((x) => !x.daInstalacao))
    compartilhadas.set(m.pasta, [...(compartilhadas.get(m.pasta) ?? []), m.nome])
  const capa = (id: string): ModDoCatalogo | undefined => catalogo.find((m) => m.id === id)

  return (
    <div className="painel-port">
      <section className="cartao secao">
        <div className="titulo-secao">
          <h2>{t('mods.modsDo', { projeto: p.nome })}</h2>
          <div className="botoes">
            <button type="button" className="primario" onClick={verCatalogo}>
              {t('mods.adicionar')}
            </button>
            <button type="button" disabled={!!ocupado} onClick={verificar}>
              {ocupado === 'verificar' ? t('mods.carregando') : t('mods.verificar')}
            </button>
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() => agir(`${p.id}:pasta`, () => window.launcher.openModsFolder(p.id))}
            >
              {t('mods.abrirPasta')}
            </button>
            <button type="button" onClick={() => abrirProjeto(p.id)}>
              {t('mods.abrirProjeto')}
            </button>
          </div>
        </div>
        <p className="suave">
          {t('mods.resumoPort', {
            n: instalados.length,
            ligados,
            manuais: manuais.length
          })}
        </p>
        <p className="suave caminho-mods">
          <code>{p.info.pasta}</code>
        </p>
        {travado && <p className="alerta">{travado}</p>}
      </section>

      <section className="cartao secao">
        <h2>{t('mods.instaladosPeloLauncher')}</h2>
        {instalados.length === 0 ? (
          <p className="suave">
            {t('mods.nenhumInstaladoPort', { projeto: p.nome })}{' '}
            <button type="button" className="link-projeto" onClick={verCatalogo}>
              {t('mods.verCatalogoPara', { projeto: p.nome })}
            </button>
          </p>
        ) : (
          <ul className="mod-instalacoes lista-port">
            {instalados.map((m) => {
              const c = capa(m.id)
              return (
                <LinhaInstalado
                  key={m.id}
                  projeto={p}
                  mod={m}
                  ocupado={ocupado}
                  travado={travado}
                  confirmar={confirmarRemover === `${p.id}:${m.id}`}
                  setConfirmar={(sim) => setConfirmarRemover(sim ? `${p.id}:${m.id}` : null)}
                  instalar={() => instalar(p, m)}
                  agir={agir}
                  titulo={
                    <>
                      {c && <MiniaturaMod mod={c} />}
                      <strong>{m.nome}</strong>
                      <span className={`selo-categoria cat-${m.categoria}`}>
                        {t(`mods.cat.${m.categoria}`)}
                      </span>
                    </>
                  }
                  t={t}
                />
              )
            })}
          </ul>
        )}
      </section>

      <section className="cartao secao">
        <h2>{t('mods.postosAMao')}</h2>
        <p className="suave">{t('mods.postosAMaoDica')}</p>
        {manuais.length === 0 ? (
          <p className="suave">{t('mods.nenhumManual')}</p>
        ) : (
          <ul className="lista-manuais">
            {manuais.map((m) => (
              <li key={`${m.pasta}:${m.nome}`}>
                <code>{m.nome}</code>
                <span className={`selo-mod ${m.desligado ? '' : 'ligado'}`}>
                  {m.desligado ? t('mods.desligadoPeloLauncher') : t('mods.ligado')}
                </span>
              </li>
            ))}
          </ul>
        )}
        {[...compartilhadas].map(([pasta, nomes]) => (
          <p key={pasta} className="suave">
            {t('mods.manuaisCompartilhada', { pasta, arquivos: nomes.join(', ') })}
          </p>
        ))}
      </section>
    </div>
  )
}

/** A imagem do mod em tamanho pequeno, para as listas. */
function MiniaturaMod({ mod: m }: { mod: ModDoCatalogo }): React.JSX.Element {
  const [falhou, setFalhou] = useState(false)
  return (
    <span className={`miniatura-mod cat-${m.categoria}`} aria-hidden="true">
      {m.imagem && !falhou ? (
        <img
          src={m.imagem}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFalhou(true)}
        />
      ) : (
        m.nome.charAt(0)
      )}
    </span>
  )
}

/** Resumo dos mods na página do projeto, com o atalho para a página Mods. */
export function ResumoMods({
  projeto: p,
  instalacao: inst,
  versao,
  gerenciar
}: {
  projeto: Projeto
  instalacao: InfoInstalacao | null
  /** Muda quando uma operação do projeto termina (a pasta da instalação pode ter mudado). */
  versao: unknown
  gerenciar: () => void
}): React.JSX.Element | null {
  const { t } = useI18n()
  const [info, setInfo] = useState<InfoMods | null | undefined>(undefined)
  useEffect(() => {
    let vivo = true
    window.launcher
      .getMods(p.id)
      .then((r) => vivo && setInfo(r))
      .catch(() => vivo && setInfo(null))
    return () => {
      vivo = false
    }
  }, [p.id, versao, inst?.pasta])

  if (!inst || inst.pastaAusente || !info) return null
  const instalados = info.mods.filter((m) => m.instalado)
  const ligados = instalados.filter((m) => m.instalado?.ligado)
  const manuais = info.manuais.filter((m) => m.daInstalacao)
  return (
    <section className="cartao secao resumo-mods">
      <div className="titulo-secao">
        <h2>{t('mods.titulo')}</h2>
        <button type="button" className="primario" onClick={gerenciar}>
          {t('mods.gerenciar')}
        </button>
      </div>
      <p>
        {instalados.length
          ? t('mods.resumo', {
              mods: instalados
                .map((m) => (m.instalado?.ligado ? m.nome : `${m.nome} (${t('mods.desligado')})`))
                .join(', '),
              ligados: ligados.length,
              n: instalados.length
            })
          : t('mods.resumoNenhum')}
        {manuais.length > 0 && <> {t('mods.resumoManuais', { n: manuais.length })}</>}
      </p>
    </section>
  )
}
