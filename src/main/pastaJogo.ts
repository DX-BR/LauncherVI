import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { ResultadoPastaJogo } from '@shared/hardware'

export const EXE_JOGO = 'game_scarlett_master.exe'
/** Banco de texturas que falta em cópias incompletas (citado no README do LarpCity). */
export const ARQUIVO_TTDB = join('data', 'ttdb', 'graphics', 'ttdb_graphics.ttpf')
export const TAMANHO_TTDB = 34_411_776

async function tipo(caminho: string): Promise<'arquivo' | 'pasta' | null> {
  try {
    const s = await stat(caminho)
    return s.isDirectory() ? 'pasta' : 'arquivo'
  } catch {
    return null
  }
}

/** Procura o executável do jogo nas subpastas diretas (o usuário escolheu a pasta de cima). */
async function acharEmSubpasta(pasta: string): Promise<string | undefined> {
  try {
    const itens = await readdir(pasta, { withFileTypes: true })
    for (const item of itens.filter((i) => i.isDirectory()).slice(0, 100)) {
      const sub = join(pasta, item.name)
      if ((await tipo(join(sub, EXE_JOGO))) === 'arquivo') return sub
    }
  } catch {
    // sem permissão de leitura: sem sugestão
  }
  return undefined
}

export async function validarPastaJogo(pasta: string): Promise<ResultadoPastaJogo> {
  const erros: string[] = []
  const avisos: string[] = []
  const resultado = (extra: Partial<ResultadoPastaJogo> = {}): ResultadoPastaJogo => ({
    pasta,
    valida: erros.length === 0,
    erros,
    avisos,
    ...extra
  })

  const t = await tipo(pasta)
  if (t !== 'pasta') {
    erros.push(
      t === null ? 'A pasta não existe ou não pode ser lida.' : 'Isto é um arquivo, não uma pasta.'
    )
    return resultado()
  }

  if ((await tipo(join(pasta, EXE_JOGO))) !== 'arquivo') {
    const sugestao = await acharEmSubpasta(pasta)
    erros.push(
      sugestao
        ? `O ${EXE_JOGO} não está nesta pasta, mas está em "${sugestao}". Use essa pasta.`
        : `Não achei o ${EXE_JOGO} nesta pasta. Escolha a pasta do jogo que tem esse arquivo e os arquivos .rpf.`
    )
    return resultado(sugestao ? { sugestao } : {})
  }

  const itens = await readdir(pasta)
  if (!itens.some((n) => n.toLowerCase().endsWith('.rpf'))) {
    avisos.push('Não há arquivos .rpf nesta pasta: a cópia do jogo pode estar incompleta.')
  }

  try {
    const s = await stat(join(pasta, ARQUIVO_TTDB))
    if (s.size !== TAMANHO_TTDB) {
      avisos.push(
        `O arquivo ${ARQUIVO_TTDB} tem ${s.size.toLocaleString('pt-BR')} bytes, mas deveria ter ${TAMANHO_TTDB.toLocaleString('pt-BR')}. A cópia do jogo pode estar corrompida.`
      )
    }
  } catch {
    avisos.push(
      `Falta o arquivo ${ARQUIVO_TTDB}: a cópia do jogo está incompleta (sem a pasta "graphics") e o jogo costuma fechar depois da tela de título.`
    )
  }

  return resultado()
}
