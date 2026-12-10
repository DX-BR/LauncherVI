# Plano: Gerenciar o cache dos projetos

Objetivo: mostrar na página de cada projeto onde está o cache dele, quanto espaço ocupa e permitir limpar com segurança. Também mostrar o espaço que sobra no disco (versão anterior guardada como volta, downloads incompletos) e não deixar cache esquecido no disco ao desinstalar.

## Situação atual (10/12/2026)

Hoje o launcher não tem tela nem API de cache. Ele só decide o que fazer com o cache ao atualizar, e cada adaptador decide de um jeito:

| Projeto          | Onde fica o cache                                                                                       | Ao atualizar                                                                                                  |
| :--------------- | :------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------ |
| LarpCity         | `cache\` na pasta da instalação                                                                         | Por cima: fica. Em pasta nova: **movido** pelo `update-from-old-folder` (ou pelo próprio launcher se o script falhar). |
| LarpCity Neo     | `cache\` na pasta da instalação                                                                         | Sempre pasta nova: **movido** da versão anterior.                                                             |
| Delusion         | A confirmar (provavelmente `cache\` na instalação)                                                       | Por cima: fica. Em pasta nova (voltar de versão): não vai junto.                                              |
| VODKA            | Fora da instalação: `cacheDir` do `%APPDATA%\app.skuza.vodka\launcher-config.json` (padrão `...\cache`) | Por cima, e o cache não é tocado.                                                                             |
| Clancy           | Dentro de `data\` na instalação (~2 GB), **junto com os saves**                                          | Por cima, e o cache não é tocado.                                                                             |
| Bandaid          | Fora da instalação: `%LOCALAPPDATA%\LauncherVI\dados\bandaid\cache` (`cache_dir` do `options.ini`)       | Pasta nova, e o cache externo continua.                                                                       |
| DropItLikeItsHot | A confirmar (o larp-launcher dele oferece trazer "shaders" da pasta antiga)                              | Pasta nova; o cache fica a cargo do larp-launcher dele.                                                       |

Problemas:

- Não há como ver o tamanho do cache nem limpar um cache corrompido (o usuário precisa achar a pasta e apagar na mão).
- Os caches externos (VODKA e Bandaid) ficam no disco depois de desinstalar.
- A versão anterior (guardada como volta) ocupa espaço sem aparecer em lugar nenhum.
- O backup já ignora pastas com "cache" no nome (`backup.ts`, `ficaNoBackup`); isso continua.

## Decisões

- **Limpar apaga o conteúdo, não a pasta.** A pasta continua (vazia), porque alguns `options.ini` apontam para ela.
- **Só apaga caminhos que o adaptador declarou**, depois de validar: o caminho tem que estar dentro da pasta da instalação ou ser uma pasta externa conhecida do projeto. Nunca a raiz de um disco, a pasta do jogo, `data\` inteira ou a própria pasta da instalação.
- **Bloqueado com o jogo aberto** ou com uma operação em andamento no projeto (instalar, atualizar, reparar, trocar de versão, desinstalar).
- **Sempre pede confirmação**, explicando que a primeira partida depois vai ser mais lenta (os shaders são recompilados).
- **Saves nunca entram.** No Clancy, onde o cache fica dentro de `data\`, só entram as subpastas de cache confirmadas na etapa 1.
- Nos testes, usar `LOCALAPPDATA`/`APPDATA` isolados. Nunca apagar o `%LOCALAPPDATA%\LauncherVI` real.

---

### Etapa 1 — Levantamento e contrato do adaptador

Confirmar onde cada projeto guarda o cache e descrever isso no `Adapter`.

- Confirmar, nos pacotes reais (ou nos repos), a pasta de cache do **Delusion**, do **DropItLikeItsHot** (dentro da instalação ou no `%LOCALAPPDATA%\larp`?) e do **Clancy** (quais subpastas de `data\` são cache e quais são saves). Anotar no plano.
- Ver se algum projeto lê `cache_dir` do `options.ini`; se ler, a pasta vem de lá, e não de um caminho fixo.
- Novo campo no `Adapter` (`src/main/adaptadores/tipos.ts`): `pastasCache(pasta: string): Promise<PastaCache[]>`, com
  - `caminho` (absoluto),
  - `rotulo` (ex.: "Shaders", "Cache do VODKA"),
  - `externa` (fica fora da instalação; sobrevive à desinstalação),
  - `compartilhada?` (usada por mais de uma coisa, ex.: o vodka-launcher e o modo direto).
- Implementar nos 7 adaptadores, reaproveitando o que já existe (`pastasDadosVodka()`, `pastaDadosBandaid()`).
- Testes unitários: os caminhos de cada adaptador, incluindo o `cache_dir` customizado e o `launcher-config.json` do VODKA ausente.

Pronto quando: cada adaptador devolve as pastas de cache certas e os testes passam.

### Etapa 2 — Medir o espaço (main + IPC)

- Função `medirPasta(caminho)` em `src/main/instalacao/pastas.ts`: soma o tamanho e a quantidade de arquivos, de forma assíncrona e sem seguir links/junções. Ignora arquivos sem permissão e devolve `null` se a pasta não existir.
- Medir em segundo plano, sem travar o main. Guardar o resultado por alguns minutos e medir de novo depois de limpar, atualizar ou desinstalar.
- Tipos em `src/shared/cache.ts`: `InfoCache { projetoId, pastas: { caminho, rotulo, externa, bytes, arquivos, existe }[], totalBytes, anterior?: { tag, pasta, bytes } }`.
- O tamanho da **versão anterior** (pasta inteira) entra junto, para mostrar quanto espaço ela ocupa.
- API: `getCacheInfo(projetoId, opcoes?: { forcar?: boolean })` em `api.ts`, no preload e no handler do main.
- Testes: medir uma árvore temporária, pasta inexistente, junção que aponta para fora (não pode ser contada).

Pronto quando: `getCacheInfo` devolve os tamanhos certos para um projeto instalado, sem travar a interface.

### Etapa 3 — Limpar o cache (main + IPC)

- `clearCache(projetoId, caminhos?: string[])`: sem `caminhos`, limpa todas as pastas do projeto; com eles, só as escolhidas (que precisam estar entre as que o adaptador declarou).
- Validação antes de apagar (função pura, testada): caminho absoluto, normalizado, dentro da instalação ou igual a uma pasta externa declarada, e nunca a raiz, a pasta do jogo, a instalação, `data\` inteira nem a pasta de backups.
- Recusa com uma mensagem clara se o jogo estiver aberto (`jogador.ts`) ou se houver operação em andamento no projeto.
- Apaga o conteúdo arquivo por arquivo. Arquivo em uso: pula, junta num aviso e continua. Devolve `{ liberadoBytes, avisos }`.
- Registra no log do launcher o que foi apagado e quanto foi liberado.
- Testes: validação dos caminhos (incluindo `..`, junções e maiúsculas/minúsculas no Windows), limpeza com arquivo travado e recusa com o jogo aberto.

Pronto quando: limpar o cache de um projeto de teste libera o espaço, mantém a pasta vazia e não toca em saves.

### Etapa 4 — Seção "Cache e espaço" na página do projeto

- Novo componente `SecaoCache.tsx`, na `TelaProjeto` depois de `SecaoBackups` (só aparece com o projeto instalado).
- Mostra o total e cada pasta (rótulo, tamanho, selo "fora da instalação" quando for externa), com os botões **Abrir pasta** e **Limpar**.
- Mostra a versão anterior guardada ("v1.2.0 guardada como volta — 1,4 GB").
- A confirmação de limpar explica: "a próxima partida vai demorar mais para abrir, porque os shaders são recompilados; os saves não são apagados".
- Mostra o resultado: espaço liberado e avisos de arquivos em uso.
- Botões desabilitados, com dica, com o jogo aberto ou com uma operação em andamento.
- Textos em `i18n/pt.ts` e `i18n/en.ts`.

Pronto quando: dá para ver e limpar o cache de cada projeto pela página dele, em pt e en.

### Etapa 5 — Caches externos na desinstalação

- Na desinstalação, listar os caches externos do projeto (VODKA e Bandaid) com o tamanho de cada um.
- Novo `OpcoesDesinstalar.apagarCache` (caixa marcada por padrão): "Apagar também o cache fora da instalação (X GB)".
- VODKA: só apaga o `cacheDir` se ele não estiver sendo usado por outra instalação do vodka-launcher fora do LauncherVI. Se houver dúvida, mantém e avisa.
- Bandaid: apaga `%LOCALAPPDATA%\LauncherVI\dados\bandaid\cache`. Os saves externos (`dados\bandaid\data`) seguem a regra que já existe para `apagarSaves`; verificar se hoje eles vão para o backup e corrigir se não forem.
- Testes do instalador com as pastas externas num `LOCALAPPDATA`/`APPDATA` temporário.

Pronto quando: desinstalar o VODKA ou o Bandaid com a caixa marcada não deixa cache para trás; desmarcada, deixa.

### Etapa 6 — Visão geral do armazenamento nas Configurações

- Bloco "Armazenamento" em `TelaConfiguracoes.tsx`, com uma linha por projeto instalado (instalação, cache, versão anterior) e o total.
- Também entram os itens do próprio launcher: downloads incompletos ou abandonados (`downloads\`, arquivos `.part` sem download ativo), o cache da API do GitHub e os backups (já existe o tamanho?).
- Ações: limpar o cache de um projeto, apagar downloads abandonados e **apagar a versão anterior** de um projeto (com confirmação: depois disso não dá mais para voltar sem baixar de novo).
- `apagarVersaoAnterior(projetoId)` no instalador, reaproveitando o que já existe em `instalador.ts`, faz o backup dos saves dela antes.

Pronto quando: a tela mostra para onde foi o espaço em disco e libera cada item com um clique.

### Etapa 7 — Testes no app e acabamento

- Testar no app empacotado (`npm run dist:dir`) com `LOCALAPPDATA`/`APPDATA` isolados: instalar dois projetos (um com cache dentro, LarpCity; outro com cache fora, Bandaid ou VODKA), jogar para criar cache, ver os tamanhos, limpar, jogar de novo (o cache é refeito) e desinstalar.
- Conferir que os saves continuam depois de cada limpeza.
- Conferir que limpar com o jogo aberto é recusado.
- `npm run lint`, `npm run typecheck` e `npm test` passando.
- Atualizar o README (seção sobre pastas) e o `PLANO_LAUNCHER.md` se algo mudou nas decisões.

Pronto quando: o fluxo completo funciona no app empacotado sem perder saves.

---

## Decisões em aberto

- Limpar tudo de uma vez ou deixar escolher só os shaders (onde o projeto separa shaders de outros caches)?
- Avisar quando o cache passar de um tamanho (ex.: 10 GB), ou só mostrar?
- Ao trocar de variante (ex.: NVIDIA → AMD), o cache antigo não serve: limpar automaticamente ou só sugerir?
- DropItLikeItsHot: se o cache dele ficar no `%LOCALAPPDATA%\larp` (compartilhado com o larp original), o launcher deve mexer nele?
