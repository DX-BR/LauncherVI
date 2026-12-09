import { describe, expect, it } from 'vitest'
import { hashDaApi, hashParaAsset, lerArquivoHashes } from './hashes'

// Conteúdo real dos arquivos de hashes publicados nas releases (09/12/2026).
const LARPCITY =
  '6B5BE4D99D7417928E1667678C722D9A23BF4DD73391468C13592BBF9C0DDCA3  larp-v1.3.1-rc.2-windows-FULL.zip\r\n' +
  '58BA896CC95F29B0E616B10F69C75ADF41B7B6751548F90CAEE950FD73DC5811  larp-v1.3.1-rc.2-windows-UPDATE.zip\r\n' +
  'C91DC36A493C487F9C0F6CA17238051F5DDC4BA54823AB0F1BD200DBA6668C5F  larp.exe (inside both zips)\r\n'
const VODKA = 'f34f1bce2cd7d70593319d167e9b0dd4cc19ceaefa3571d49d6287328d90371e  vodka-win64.zip\n'
const CLANCY = '6d757844754bc31a6aed142b90c292b3a52c310da9b44ec29063e9bd49ace4f5  Clancy-1.6.2.zip'

describe('lerArquivoHashes', () => {
  it('lê o formato do LarpCity (maiúsculas, CRLF, texto depois do nome)', () => {
    const h = lerArquivoHashes(LARPCITY)
    expect(hashParaAsset(h, 'larp-v1.3.1-rc.2-windows-FULL.zip')).toBe(
      '6b5be4d99d7417928e1667678c722d9a23bf4dd73391468c13592bbf9c0ddca3'
    )
    expect(hashParaAsset(h, 'larp-v1.3.1-rc.2-windows-UPDATE.zip')).toBe(
      '58ba896cc95f29b0e616b10f69c75adf41b7b6751548f90caee950fd73dc5811'
    )
  })

  it('lê VODKA e Clancy (com e sem quebra de linha no fim)', () => {
    expect(hashParaAsset(lerArquivoHashes(VODKA), 'vodka-win64.zip')).toMatch(/^f34f1bce/)
    expect(hashParaAsset(lerArquivoHashes(CLANCY), 'Clancy-1.6.2.zip')).toMatch(/^6d757844/)
  })

  it('aceita o marcador binário "*" e arquivo só com o hash', () => {
    const h = lerArquivoHashes(`${'a'.repeat(64)} *pacote.zip`)
    expect(hashParaAsset(h, 'pacote.zip')).toBe('a'.repeat(64))
    expect(hashParaAsset(lerArquivoHashes(`${'B'.repeat(64)}\n`), 'qualquer.zip')).toBe(
      'b'.repeat(64)
    )
  })

  it('não inventa hash para arquivo ausente nem lê linhas inválidas', () => {
    expect(hashParaAsset(lerArquivoHashes(VODKA), 'outro.zip')).toBeNull()
    expect(lerArquivoHashes('abc123  x.zip\nlixo').size).toBe(0)
  })
})

describe('hashDaApi', () => {
  const asset = (digest: string | null) => ({ nome: 'a.zip', tamanho: 1, url: 'u', digest })

  it('extrai o sha256 do campo digest', () => {
    expect(hashDaApi(asset(`sha256:${'C'.repeat(64)}`))).toBe('c'.repeat(64))
  })

  it('ignora digest ausente ou de outro algoritmo', () => {
    expect(hashDaApi(asset(null))).toBeNull()
    expect(hashDaApi(asset(`sha512:${'a'.repeat(128)}`))).toBeNull()
  })
})
