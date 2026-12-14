// Conferência dos arquivos da raiz do jogo (M4 do relatório) contra a versão que os projetos rodam.

/** Versão do jogo que todos os projetos rodam (title id 7952987A). */
export const VERSAO_JOGO = '1.0.2.1'

export interface ArquivoReferencia {
  nome: string
  tamanho: number
  sha256: string
}

/**
 * Arquivos da raiz do jogo 1.0.2.1. A lista veio do `GameHashCheck.cs` do Launcher do Rafa
 * (RParagon/Launcher-do-rafa, MIT, Copyright (c) 2026 RParagon), que a tirou do `known-good.json`
 * do launcher do time Whiplash; em 14/12/2026 os 18 tamanhos e hashes foram conferidos um a um
 * contra um dump 1.0.2.1 (GTA6.Xbox.v1.0.2.1-CYBERLEEK) e bateram todos.
 */
export const REFERENCIA_JOGO: readonly ArquivoReferencia[] = [
  {
    nome: 'game_scarlett_master.exe',
    tamanho: 120181760,
    sha256: 'E95020B2FA4A721DB3DF59FDECF75621730AC559D8835252F6C3B658D5A08993'
  },
  {
    nome: 'MicrosoftGame.Config',
    tamanho: 2542,
    sha256: 'D0D5E4777460045916046619CD0FD433AA251D4A74F4D91E83987588F907F80C'
  },
  {
    nome: 'amd_fidelityfx_loader_xbox.dll',
    tamanho: 13312,
    sha256: '431BDD2E26C0C8214FD7601140EB9FE6D8A249F5000539453A9A9B6A0B7C0EE8'
  },
  {
    nome: 'amd_fidelityfx_upscaler_xbox.dll',
    tamanho: 786432,
    sha256: 'FAFF02F294A7E9149CE079DFFE3DEDBCABE99B1F180AB14222AA8689E00A75FA'
  },
  {
    nome: 'Bink2Scarlett.dll',
    tamanho: 255488,
    sha256: '9EAF045D004CD7D6A8382AAFF0C6EA23A29FEC4EF8BFACD726B54F5BC26FAFD0'
  },
  {
    nome: 'concrt140.dll',
    tamanho: 298992,
    sha256: '554168B99726CBE982B542EC97C493F48483B20A4EA4E54E102BA3A0D098E75F'
  },
  {
    nome: 'libHttpClient.GDK.dll',
    tamanho: 975856,
    sha256: '14D97B3D071E0CE461E758DBCF1511941AE5C0BDD6E32ED33CB87AAAE0414D3A'
  },
  {
    nome: 'msvcp140.dll',
    tamanho: 565232,
    sha256: '6036FDB3EE3A5813EF0B17462219EBCEE5F06B46EF738BACDE07AA797E6D2B75'
  },
  {
    nome: 'msvcp140_1.dll',
    tamanho: 26104,
    sha256: 'C56B530E0894D9C4D11B12D389786FEF40463DBD81D4438B8414F909D6226211'
  },
  {
    nome: 'msvcp140_2.dll',
    tamanho: 187888,
    sha256: '276813083C55C079120E0DB49898088BB0C8D1C912ED59EC0D00FEDF56A694A8'
  },
  {
    nome: 'msvcp140_atomic_wait.dll',
    tamanho: 57312,
    sha256: 'B7F879662095F71DC08EFCBC0D24AC3C0FF2DDE8D475F92F5C5646A39BF8F2C3'
  },
  {
    nome: 'msvcp140_codecvt_ids.dll',
    tamanho: 22008,
    sha256: '89CF5B07B98709277E8511D9A402CE72279E8DF3AE24A8DD641AB0265C799A0C'
  },
  {
    nome: 'vccorlib140.dll',
    tamanho: 336888,
    sha256: '79EE6FA49AA2C6F0DFBC1279273FD619E1A9285995FF53A8BC183000C8895B91'
  },
  {
    nome: 'vcomp140.dll',
    tamanho: 72176,
    sha256: '91E249C0F66F827BCACD0BE4931B1CEC3E4907CC05EA0A5BCD83696C70908963'
  },
  {
    nome: 'vcruntime140.dll',
    tamanho: 97776,
    sha256: '9385104CC3E031DBBCB63F156134A0F6AFFF455E0FF6887F5A9E1C5F7E2706B0'
  },
  {
    nome: 'vcruntime140_1.dll',
    tamanho: 37848,
    sha256: '0DBD6859F825AB8ACAB1FA25B6BD1A091D35CA2DBE3185C1187192F2D2AC8154'
  },
  {
    nome: 'XboxBvhBuilder.dll',
    tamanho: 884224,
    sha256: '99F803AC22C01EF329DDDB1D40BE67238D2A812D01E8D040B3CB5135BC23707E'
  },
  {
    nome: 'XCurl.dll',
    tamanho: 199152,
    sha256: 'D11BA4E4A07F42F8D80C48553C5C2588AB4114ECDBE023305F5F8FA8262131F8'
  }
]

export interface ConferenciaJogo {
  pasta: string
  /** Não batem com a 1.0.2.1: outra versão do jogo ou dump corrompido. */
  diferentes: string[]
  /** Não estão na pasta: dump incompleto. */
  faltando: string[]
  /** Não deu para ler (em uso ou sem permissão): não conta como errado. */
  ilegiveis: string[]
  feitaEm: string
}

export const conferenciaOk = (c: ConferenciaJogo): boolean =>
  c.diferentes.length === 0 && c.faltando.length === 0
