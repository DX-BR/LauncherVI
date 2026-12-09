// Auxiliares dos testes de download: um gerador de zip mínimo e um servidor HTTP local.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { crc32, deflateRawSync } from 'node:zlib'

export interface EntradaZip {
  nome: string
  dados?: Buffer | string
  /** Comprime com deflate (padrão: guardado sem compressão). */
  deflate?: boolean
  /** CRC gravado no zip (para simular corrupção). */
  crcFalso?: number
}

/** Monta um zip válido (sem as validações de nome do yazl, para poder criar zips maliciosos). */
export function criarZip(entradas: EntradaZip[]): Buffer {
  const locais: Buffer[] = []
  const centrais: Buffer[] = []
  let offset = 0
  for (const e of entradas) {
    const nome = Buffer.from(e.nome, 'utf8')
    const dados = Buffer.from(e.dados ?? '')
    const comprimido = e.deflate ? deflateRawSync(dados) : dados
    const crc = e.crcFalso ?? crc32(dados)
    const metodo = e.deflate ? 8 : 0

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6) // nomes em UTF-8
    local.writeUInt16LE(metodo, 8)
    local.writeUInt32LE(crc >>> 0, 14)
    local.writeUInt32LE(comprimido.length, 18)
    local.writeUInt32LE(dados.length, 22)
    local.writeUInt16LE(nome.length, 26)
    locais.push(local, nome, comprimido)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(metodo, 10)
    central.writeUInt32LE(crc >>> 0, 16)
    central.writeUInt32LE(comprimido.length, 20)
    central.writeUInt32LE(dados.length, 24)
    central.writeUInt16LE(nome.length, 28)
    central.writeUInt32LE(offset, 42)
    centrais.push(central, nome)

    offset += local.length + nome.length + comprimido.length
  }
  const diretorio = Buffer.concat(centrais)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0)
  fim.writeUInt16LE(entradas.length, 8)
  fim.writeUInt16LE(entradas.length, 10)
  fim.writeUInt32LE(diretorio.length, 12)
  fim.writeUInt32LE(offset, 16)
  return Buffer.concat([...locais, diretorio, fim])
}

export interface OpcoesServidor {
  /** Responde com este status nas primeiras N requisições. */
  falharPrimeiras?: { vezes: number; status: number }
  /** Corta a conexão depois de enviar este número de bytes, nas primeiras N requisições. */
  cortarApos?: { bytes: number; vezes: number }
  /** Ignora o cabeçalho Range (responde 200 com o arquivo inteiro). */
  ignorarRange?: boolean
  /** Envia o conteúdo em pedaços com pausas (para dar tempo de pausar). */
  lento?: boolean
}

export interface ServidorTeste {
  url: string
  requisicoes: { range: string | undefined }[]
  fechar(): Promise<void>
}

/** Servidor HTTP local que entrega `conteudo` com suporte a Range. */
export async function servidorArquivo(
  conteudo: Buffer,
  op: OpcoesServidor = {}
): Promise<ServidorTeste> {
  const requisicoes: { range: string | undefined }[] = []
  const servidor = createServer((req: IncomingMessage, res: ServerResponse) => {
    const n = requisicoes.push({ range: req.headers.range })
    if (op.falharPrimeiras && n <= op.falharPrimeiras.vezes) {
      res.writeHead(op.falharPrimeiras.status).end()
      return
    }
    let inicio = 0
    const m = /^bytes=(\d+)-$/.exec(req.headers.range ?? '')
    if (m && !op.ignorarRange) {
      inicio = Number(m[1])
      if (inicio >= conteudo.length) {
        res.writeHead(416, { 'Content-Range': `bytes */${conteudo.length}` }).end()
        return
      }
      res.writeHead(206, {
        'Content-Length': conteudo.length - inicio,
        'Content-Range': `bytes ${inicio}-${conteudo.length - 1}/${conteudo.length}`
      })
    } else {
      res.writeHead(200, { 'Content-Length': conteudo.length })
    }
    const resto = conteudo.subarray(inicio)
    if (op.cortarApos && n <= op.cortarApos.vezes) {
      res.write(resto.subarray(0, op.cortarApos.bytes), () => setTimeout(() => res.destroy(), 50))
      return
    }
    if (op.lento) {
      let pos = 0
      const enviar = (): void => {
        if (res.destroyed) return
        if (pos >= resto.length) {
          res.end()
          return
        }
        res.write(resto.subarray(pos, pos + 1024))
        pos += 1024
        setTimeout(enviar, 5)
      }
      enviar()
      return
    }
    res.end(resto)
  })
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r))
  const { port } = servidor.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}/arquivo.zip`,
    requisicoes,
    fechar: () =>
      new Promise((r) => {
        servidor.closeAllConnections()
        servidor.close(() => r())
      })
  }
}
