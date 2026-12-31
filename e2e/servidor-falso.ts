// Servidor local que faz o papel do GitHub nos testes ponta a ponta (etapa 10).
// O app, com LAUNCHERVI_E2E_SERVIDOR, manda cada consulta como <servidor>/<host>/<caminho>:
//   /api.github.com/repos/<dono>/<repo>/releases   → lista de releases (formato da API real)
//   /americasm.tech/v1/directory → lista de servidores do AmericasM
//   /github.com/<dono>/<repo>/releases/download/<tag>/<arquivo> → o pacote (aceita Range)
// Qualquer outro endereço (inclusive o espelho) responde 404.
import { createHash } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criarZip, type EntradaZip } from '../src/main/download/fixtures'

export interface PacoteFalso {
  nome: string
  arquivos: EntradaZip[]
  /** Publica um SHA-256 que não bate com o arquivo (para testar a recusa). */
  hashErrado?: boolean
}

export interface ReleaseFalsa {
  tag: string
  publicadoEm: string
  preRelease?: boolean
  pacotes: PacoteFalso[]
}

export class ServidorFalso {
  private readonly releases = new Map<string, ReleaseFalsa[]>()
  private readonly arquivos = new Map<string, Buffer>()
  /** Caminhos pedidos (para conferir o que o app consultou). */
  readonly pedidos: string[] = []
  /** Resposta da lista de servidores do AmericasM (null: 404). */
  servidoresAmericasM: unknown[] | null = null
  private servidor: Server | null = null
  endereco = ''

  /** Publica uma release no repo (a mais nova fica no começo, como na API). */
  publicar(repo: string, r: ReleaseFalsa): void {
    const lista = this.releases.get(repo.toLowerCase()) ?? []
    lista.unshift(r)
    this.releases.set(repo.toLowerCase(), lista)
    for (const p of r.pacotes) {
      this.arquivos.set(this.chave(repo, r.tag, p.nome), criarZip(p.arquivos))
    }
  }

  private chave(repo: string, tag: string, nome: string): string {
    return `${repo.toLowerCase()}/${tag}/${nome}`
  }

  private urlDownload(repo: string, tag: string, nome: string): string {
    return `https://github.com/${repo}/releases/download/${tag}/${nome}`
  }

  private respostaApi(repo: string): unknown[] {
    return (this.releases.get(repo.toLowerCase()) ?? []).map((r) => ({
      tag_name: r.tag,
      name: r.tag,
      draft: false,
      prerelease: r.preRelease ?? false,
      published_at: r.publicadoEm,
      created_at: r.publicadoEm,
      body: `Notas da ${r.tag} (servidor de teste).`,
      html_url: `https://github.com/${repo}/releases/tag/${r.tag}`,
      assets: r.pacotes.map((p) => {
        const dados = this.arquivos.get(this.chave(repo, r.tag, p.nome))!
        const hash = createHash('sha256')
          .update(p.hashErrado ? Buffer.concat([dados, Buffer.from('x')]) : dados)
          .digest('hex')
        return {
          name: p.nome,
          size: dados.length,
          browser_download_url: this.urlDownload(repo, r.tag, p.nome),
          digest: `sha256:${hash}`
        }
      })
    }))
  }

  async iniciar(): Promise<string> {
    this.servidor = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://local')
      this.pedidos.push(url.pathname)
      const api = /^\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/releases$/.exec(url.pathname)
      if (api) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(this.respostaApi(decodeURIComponent(api[1]!))))
        return
      }
      if (url.pathname === '/americasm.tech/v1/directory' && this.servidoresAmericasM) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(this.servidoresAmericasM))
        return
      }
      if (url.pathname === '/api.github.com/rate_limit') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end('{"resources":{"core":{"limit":5000,"remaining":5000,"reset":0}}}')
        return
      }
      const dl = /^\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/([^/]+)$/.exec(
        url.pathname
      )
      const dados = dl
        ? this.arquivos.get(
            this.chave(
              decodeURIComponent(dl[1]!),
              decodeURIComponent(dl[2]!),
              decodeURIComponent(dl[3]!)
            )
          )
        : undefined
      if (!dados) {
        res.writeHead(404).end()
        return
      }
      const range = /^bytes=(\d+)-$/.exec(req.headers.range ?? '')
      if (range) {
        const inicio = Number(range[1])
        res.writeHead(206, {
          'Content-Length': dados.length - inicio,
          'Content-Range': `bytes ${inicio}-${dados.length - 1}/${dados.length}`
        })
        res.end(dados.subarray(inicio))
        return
      }
      res.writeHead(200, { 'Content-Length': dados.length })
      res.end(dados)
    })
    await new Promise<void>((ok) => this.servidor!.listen(0, '127.0.0.1', ok))
    this.endereco = `http://127.0.0.1:${(this.servidor.address() as AddressInfo).port}`
    return this.endereco
  }

  async parar(): Promise<void> {
    await new Promise<void>((ok) => (this.servidor ? this.servidor.close(() => ok()) : ok()))
  }
}
