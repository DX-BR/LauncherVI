import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { EstadoAtualizacao } from '@shared/atualizacao'
import { Atualizador, REPO_LAUNCHER, traduzirErro, type Updater } from './atualizador'

class UpdaterFalso extends EventEmitter implements Updater {
  autoDownload = false
  autoInstallOnAppQuit = false
  allowPrerelease = true
  allowDowngrade = true
  feed: Record<string, unknown> | null = null
  checar = vi.fn(async () => undefined as unknown)
  instalar = vi.fn()
  setFeedURL(
    opcoes: Record<string, unknown> & { provider: 'github'; owner: string; repo: string }
  ): void {
    this.feed = opcoes
  }
  checkForUpdates(): Promise<unknown> {
    return this.checar()
  }
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void {
    this.instalar(isSilent, isForceRunAfter)
  }
}

function criar(extra: { ativo?: boolean; impedimento?: string | null } = {}) {
  const updater = new UpdaterFalso()
  const avisos: EstadoAtualizacao[] = []
  const at = new Atualizador({
    updater,
    versaoAtual: '0.1.1',
    ativo: extra.ativo ?? true,
    notificar: (e) => avisos.push(e),
    impedimento: () => extra.impedimento ?? null,
    agora: () => new Date('2026-12-10T12:00:00Z')
  })
  return { updater, avisos, at }
}

describe('Atualizador', () => {
  it('fora do app instalado fica desativado e não consulta nada', async () => {
    const { updater, at } = criar({ ativo: false })
    expect(at.obter().fase).toBe('desativado')
    await at.verificar()
    expect(updater.checar).not.toHaveBeenCalled()
    expect(updater.feed).toBeNull()
  })

  it('configura download automático, sem versões de teste, e o repo do launcher', () => {
    const { updater } = criar()
    expect(updater.autoDownload).toBe(true)
    expect(updater.autoInstallOnAppQuit).toBe(true)
    expect(updater.allowPrerelease).toBe(false)
    expect(updater.allowDowngrade).toBe(false)
    expect(updater.feed).toEqual({ provider: 'github', owner: 'DX-BR', repo: 'LauncherVI' })
  })

  it('segue os eventos até a versão pronta e reinicia instalando em silêncio', () => {
    const { updater, at, avisos } = criar()
    updater.emit('checking-for-update')
    updater.emit('update-available', { version: '0.1.2' })
    updater.emit('download-progress', { percent: 42.4 })
    updater.emit('update-downloaded', { version: '0.1.2' })
    expect(avisos.map((a) => a.fase)).toEqual(['verificando', 'baixando', 'baixando', 'pronta'])
    expect(avisos[2]!.progresso).toBe(42)
    expect(at.obter()).toMatchObject({ fase: 'pronta', versaoNova: '0.1.2', versaoAtual: '0.1.1' })
    at.reiniciar()
    expect(updater.instalar).toHaveBeenCalledWith(true, true)
  })

  it('não reinicia sem versão pronta nem com algo em andamento', () => {
    const { updater, at } = criar({ impedimento: 'Há downloads em andamento.' })
    expect(() => at.reiniciar()).toThrow(/Nenhuma/)
    updater.emit('update-downloaded', { version: '0.1.2' })
    expect(() => at.reiniciar()).toThrow(/downloads/)
    expect(updater.instalar).not.toHaveBeenCalled()
  })

  it('sem versão nova fica "atualizado"; erro vira mensagem e não apaga a versão pronta', () => {
    const { updater, at } = criar()
    updater.emit('update-not-available', { version: '0.1.1' })
    expect(at.obter()).toMatchObject({
      fase: 'atualizado',
      verificadoEm: '2026-12-10T12:00:00.000Z'
    })
    updater.emit('error', new Error('HttpError: 404 Not Found'))
    expect(at.obter().fase).toBe('erro')
    expect(at.obter().erro).toMatch(/Nenhuma versão/)
    updater.emit('update-downloaded', { version: '0.1.2' })
    updater.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'))
    expect(at.obter().fase).toBe('pronta')
  })

  it('não consulta de novo enquanto baixa ou com a versão pronta, e junta consultas simultâneas', async () => {
    const { updater, at } = criar()
    await Promise.all([at.verificar(), at.verificar()])
    expect(updater.checar).toHaveBeenCalledTimes(1)
    updater.emit('update-available', { version: '0.1.2' })
    await at.verificar()
    expect(updater.checar).toHaveBeenCalledTimes(1)
  })

  it('com o launcher leve, a checagem periódica espera e roda ao voltar', () => {
    vi.useFakeTimers()
    try {
      const { updater, at } = criar()
      at.pausar(true)
      at.iniciar()
      vi.advanceTimersByTime(6 * 60 * 60 * 1000 + 5_000)
      expect(updater.checar).not.toHaveBeenCalled()
      at.pausar(false)
      expect(updater.checar).toHaveBeenCalledTimes(1)
      // Sem checagem perdida, voltar não consulta de novo.
      at.pausar(true)
      at.pausar(false)
      expect(updater.checar).toHaveBeenCalledTimes(1)
      at.parar()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('traduzirErro', () => {
  it('traduz as falhas comuns', () => {
    expect(traduzirErro(new Error('net::ERR_NAME_NOT_RESOLVED'))).toMatch(/Sem conexão/)
    expect(traduzirErro(new Error('HttpError: 403 Forbidden'))).toMatch(/recusou/)
    expect(traduzirErro(new Error('sha512 checksum mismatch, expected x'))).toMatch(/corrompida/)
    expect(traduzirErro(new Error('outra coisa\nstack'))).toBe('outra coisa')
  })
})

describe('electron-builder.yml', () => {
  it('publica no mesmo repo que o atualizador consulta', () => {
    const yml = readFileSync('electron-builder.yml', 'utf8')
    expect(yml).toMatch(new RegExp(`owner: ${REPO_LAUNCHER.owner}\\b`))
    expect(yml).toMatch(new RegExp(`repo: ${REPO_LAUNCHER.repo}\\b`))
  })
})
