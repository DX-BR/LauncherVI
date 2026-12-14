// Saves falsos para os testes, no formato do jogo (ver lerSaves.ts).
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Arquivo `0` de um save com o cabeçalho ASAV. */
export function arquivoSave(missao: string, porcentagem: number, data: Date): Buffer {
  const buf = Buffer.alloc(0x400)
  buf.write('ASAV', 0, 'latin1')
  buf.writeUInt32LE(2, 4)
  buf.writeUInt32LE(Math.floor(data.getTime() / 1000), 0x20)
  buf.write(missao, 0x28, 'utf16le')
  buf.writeFloatLE(porcentagem, 0x158)
  return buf
}

/** Grava um contêiner `<nome>~<hash>\v<versao>\{0,1,manifest}` em `saves\<usuário>\<guid>`. */
export async function gravarSave(
  pastaSaves: string,
  nome: string,
  versao: number,
  conteudo: Buffer
): Promise<string> {
  const pasta = join(
    pastaSaves,
    '0009000000000001',
    '00000000-0000-0000-0000-00007952987a',
    `${nome}~f3a9b4e1a0576c96`,
    `v${versao}`
  )
  await mkdir(pasta, { recursive: true })
  await writeFile(join(pasta, '0'), conteudo)
  await writeFile(join(pasta, '1'), Buffer.alloc(296))
  await writeFile(join(pasta, 'manifest'), `${nome}Save Game Data`)
  return pasta
}
