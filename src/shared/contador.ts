// Contador de jogadores online (servidor em servidor-online/online.php).

export interface ContaOnline {
  /** Launchers abertos agora. */
  online: number
  /** Desses, quantos estão com um jogo aberto. */
  jogando: number
  /** Jogando em cada projeto (id do projeto → quantos). */
  projetos: Record<string, number>
}
