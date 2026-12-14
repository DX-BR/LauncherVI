// Estado compartilhado pelas telas: catálogo, hardware, instalações, downloads, sessões de jogo,
// versões mais novas de cada projeto, pasta do jogo e configurações.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Projeto } from '@shared/catalog'
import type { LeituraPc } from '@shared/checagem'
import type { ConferenciaJogo } from '@shared/conferenciaJogo'
import type { Configuracoes } from '@shared/configuracoes'
import type { EstadoDownload } from '@shared/downloads'
import type { InfoHardware, ResultadoPastaJogo } from '@shared/hardware'
import type { InfoInstalacao } from '@shared/instalacoes'
import type { SessaoJogo } from '@shared/jogo'
import type { ResumoProjeto } from '@shared/releases'
import { mensagemErro } from './erros'

/** Versões do projeto; ausente enquanto a primeira consulta não volta. */
export interface EstadoResumo {
  resumo: ResumoProjeto | null
  erro: string | null
  carregando: boolean
}

/** Aviso que aparece como notificação de celular no canto da tela. */
export interface Notificacao {
  id: number
  projetoId: string
  tipo: 'download-ok' | 'download-erro' | 'jogo-erro'
  operacao?: EstadoDownload['operacao']
  tag?: string
  /** Detalhe do erro (vem do main, em português). */
  detalhe?: string
}

interface Dados {
  projetos: Projeto[] | null
  hw: InfoHardware | null
  instalacoes: InfoInstalacao[] | null
  recarregarInstalacoes(): void
  downloads: Record<string, EstadoDownload>
  sessoes: Record<string, SessaoJogo>
  resumos: Record<string, EstadoResumo>
  /** Roda a consulta de versões do projeto e guarda o resultado. */
  consultarResumo(projetoId: string, acao?: () => Promise<ResumoProjeto>): void
  /** Consulta de novo as versões de todos os projetos. */
  consultarTodos(): void
  /** undefined: ainda carregando; null: não escolhida. */
  pastaJogo: ResultadoPastaJogo | null | undefined
  definirPastaJogo(r: ResultadoPastaJogo): void
  config: Configuracoes | null
  definirConfig(c: Configuracoes): void
  /** Imagem de fundo do usuário (data URL); null: a foto padrão. */
  fundo: string | null
  recarregarFundo(): void
  notificacoes: Notificacao[]
  dispensar(id: number): void
  /** Conferência dos arquivos da pasta do jogo; undefined enquanto confere, null sem pasta. */
  conferencia: ConferenciaJogo | null | undefined
  erroConferencia: string | null
  conferirJogo(): void
  /** Última checagem do PC (roda ao abrir o launcher); null enquanto não volta. */
  checagem: LeituraPc | null
  erroChecagem: string | null
  /** Lê o PC de novo (`forcar`) ou guarda uma leitura que já veio (depois de corrigir). */
  rechecar(leitura?: LeituraPc): Promise<void>
  erro: string | null
}

const Contexto = createContext<Dados | null>(null)

export function DadosProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [projetos, setProjetos] = useState<Projeto[] | null>(null)
  const [hw, setHw] = useState<InfoHardware | null>(null)
  const [instalacoes, setInstalacoes] = useState<InfoInstalacao[] | null>(null)
  const [versaoInst, setVersaoInst] = useState(0)
  const [downloads, setDownloads] = useState<Record<string, EstadoDownload>>({})
  const [sessoes, setSessoes] = useState<Record<string, SessaoJogo>>({})
  const [resumos, setResumos] = useState<Record<string, EstadoResumo>>({})
  const [pastaJogo, setPastaJogo] = useState<ResultadoPastaJogo | null | undefined>(undefined)
  const [config, setConfig] = useState<Configuracoes | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [fundo, setFundo] = useState<string | null>(null)
  const [versaoFundo, setVersaoFundo] = useState(0)
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([])
  const [checagem, setChecagem] = useState<LeituraPc | null>(null)
  // Resultado de cada rodada (pasta + "Conferir de novo"); a rodada atual sem resultado é "conferindo".
  const [conferida, setConferida] = useState<{
    chave: string
    c: ConferenciaJogo | null
    erro: string | null
  } | null>(null)
  const [versaoConferencia, setVersaoConferencia] = useState(0)
  const conferirJogo = useCallback(() => setVersaoConferencia((v) => v + 1), [])
  const [erroChecagem, setErroChecagem] = useState<string | null>(null)
  const rechecar = useCallback(async (leitura?: LeituraPc) => {
    setErroChecagem(null)
    try {
      setChecagem(leitura ?? (await window.launcher.checkPc({ forcar: true })))
    } catch (e) {
      setErroChecagem(mensagemErro(e))
    }
  }, [])
  const dispensar = useCallback(
    (id: number) => setNotificacoes((l) => l.filter((n) => n.id !== id)),
    []
  )
  const recarregarFundo = useCallback(() => setVersaoFundo((v) => v + 1), [])

  const recarregarInstalacoes = useCallback(() => setVersaoInst((v) => v + 1), [])

  // Guarda o resultado da consulta (só nos callbacks: pode ser chamado de dentro de effects).
  const aplicarResumo = useCallback((id: string, p: Promise<ResumoProjeto>) => {
    p.then((resumo) =>
      setResumos((r) => ({ ...r, [id]: { resumo, erro: null, carregando: false } }))
    ).catch((e: unknown) =>
      setResumos((r) => ({
        ...r,
        [id]: { resumo: r[id]?.resumo ?? null, erro: mensagemErro(e), carregando: false }
      }))
    )
  }, [])

  const consultarResumo = useCallback(
    (id: string, acao: () => Promise<ResumoProjeto> = () => window.launcher.getReleases(id)) => {
      setResumos((r) => ({
        ...r,
        [id]: { resumo: r[id]?.resumo ?? null, erro: null, carregando: true }
      }))
      aplicarResumo(id, acao())
    },
    [aplicarResumo]
  )

  const consultarTodos = useCallback(() => {
    for (const p of projetos ?? []) consultarResumo(p.id)
  }, [projetos, consultarResumo])

  // Carga inicial e inscrições nos avisos do main.
  useEffect(() => {
    const falhou = (e: unknown): void => setErro(mensagemErro(e))
    window.launcher.listProjects().then(setProjetos).catch(falhou)
    window.launcher.getHardware().then(setHw).catch(falhou)
    window.launcher.getSettings().then(setConfig).catch(falhou)
    window.launcher
      .checkPc()
      .then(setChecagem)
      .catch((e: unknown) => setErroChecagem(mensagemErro(e)))
    window.launcher
      .getGameFolder()
      .then(setPastaJogo)
      .catch((e: unknown) => {
        setPastaJogo(null)
        falhou(e)
      })
    void window.launcher.listDownloads().then((lista) =>
      setDownloads((atual) => {
        const novo = { ...atual }
        for (const d of lista) novo[d.projetoId] ??= d
        return novo
      })
    )
    void window.launcher.listPlaySessions().then((lista) =>
      setSessoes((atual) => {
        const novo = { ...atual }
        for (const s of lista) novo[s.projetoId] ??= s
        return novo
      })
    )
    let proxima = 1
    const notificar = (n: Omit<Notificacao, 'id'>): void => {
      const id = proxima++
      setNotificacoes((l) => [...l.slice(-3), { ...n, id }])
      setTimeout(() => setNotificacoes((l) => l.filter((x) => x.id !== id)), 7000)
    }
    const fases = new Map<string, EstadoDownload['fase']>()
    const pararDownloads = window.launcher.onDownloadUpdate((d) => {
      const antes = fases.get(d.projetoId)
      fases.set(d.projetoId, d.fase)
      if (antes !== d.fase && (d.fase === 'concluido' || d.fase === 'erro')) {
        notificar({
          projetoId: d.projetoId,
          tipo: d.fase === 'concluido' ? 'download-ok' : 'download-erro',
          operacao: d.operacao,
          tag: d.tag,
          ...(d.erro && { detalhe: d.erro })
        })
        setVersaoInst((v) => v + 1)
      }
      setDownloads((atual) => ({ ...atual, [d.projetoId]: d }))
    })
    const pararJogo = window.launcher.onPlayUpdate((s) => {
      const falhou = s.fase === 'falhou' || (s.fase === 'encerrado' && !!s.codigo)
      if (falhou)
        notificar({
          projetoId: s.projetoId,
          tipo: 'jogo-erro',
          detalhe: s.diagnostico?.titulo ?? s.erro ?? `${s.codigo ?? ''} ${s.codigoHex ?? ''}`
        })
      setSessoes((atual) => ({ ...atual, [s.projetoId]: s }))
    })
    return () => {
      pararDownloads()
      pararJogo()
    }
  }, [])

  // Versões mais novas de cada projeto (o main guarda em cache por 5 minutos).
  // Sem resultado ainda, a tela trata o projeto como "consultando".
  useEffect(() => {
    if (projetos) for (const p of projetos) aplicarResumo(p.id, window.launcher.getReleases(p.id))
  }, [projetos, aplicarResumo])

  useEffect(() => {
    let vivo = true
    window.launcher
      .getBackground()
      .then((f) => vivo && setFundo(f))
      .catch(() => vivo && setFundo(null))
    return () => {
      vivo = false
    }
  }, [versaoFundo])

  // Confere os arquivos do jogo ao abrir, ao trocar de pasta e no "Conferir de novo" (o main só relê
  // os arquivos que mudaram).
  const pastaConferir = pastaJogo?.valida ? pastaJogo.pasta : null
  const chaveConferencia = pastaConferir ? `${pastaConferir}|${versaoConferencia}` : null
  useEffect(() => {
    if (!chaveConferencia) return
    let vivo = true
    window.launcher
      .checkGameFiles()
      .then((c) => vivo && setConferida({ chave: chaveConferencia, c, erro: null }))
      .catch(
        (e: unknown) =>
          vivo && setConferida({ chave: chaveConferencia, c: null, erro: mensagemErro(e) })
      )
    return () => {
      vivo = false
    }
  }, [chaveConferencia])
  const atual = conferida?.chave === chaveConferencia ? conferida : null
  const conferencia = !chaveConferencia ? null : atual ? atual.c : undefined
  const erroConferencia = atual?.erro ?? null

  useEffect(() => {
    let vivo = true
    window.launcher
      .listInstalls()
      .then((l) => vivo && setInstalacoes(l))
      .catch((e: unknown) => vivo && setErro(mensagemErro(e)))
    return () => {
      vivo = false
    }
  }, [versaoInst])

  const valor = useMemo<Dados>(
    () => ({
      projetos,
      hw,
      instalacoes,
      recarregarInstalacoes,
      downloads,
      sessoes,
      resumos,
      consultarResumo,
      consultarTodos,
      pastaJogo,
      definirPastaJogo: setPastaJogo,
      config,
      definirConfig: setConfig,
      fundo,
      recarregarFundo,
      notificacoes,
      dispensar,
      checagem,
      erroChecagem,
      rechecar,
      conferencia,
      erroConferencia,
      conferirJogo,
      erro
    }),
    [
      projetos,
      hw,
      instalacoes,
      recarregarInstalacoes,
      downloads,
      sessoes,
      resumos,
      consultarResumo,
      consultarTodos,
      pastaJogo,
      config,
      fundo,
      recarregarFundo,
      notificacoes,
      dispensar,
      checagem,
      erroChecagem,
      rechecar,
      conferencia,
      erroConferencia,
      conferirJogo,
      erro
    ]
  )
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useDados(): Dados {
  const d = useContext(Contexto)
  if (!d) throw new Error('useDados fora do DadosProvider')
  return d
}

/** O que a tela precisa de um projeto: instalação, download, sessão e versões. */
export function useProjeto(projetoId: string): {
  instalacao: InfoInstalacao | null
  download: EstadoDownload | null
  sessao: SessaoJogo | null
  resumo: EstadoResumo | null
} {
  const d = useDados()
  return {
    instalacao: d.instalacoes?.find((i) => i.projetoId === projetoId) ?? null,
    download: d.downloads[projetoId] ?? null,
    sessao: d.sessoes[projetoId] ?? null,
    resumo: d.resumos[projetoId] ?? null
  }
}
