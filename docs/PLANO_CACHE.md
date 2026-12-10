# Plano: Gerenciar o cache dos projetos

Objetivo: mostrar na página de cada projeto onde está o cache dele, quanto espaço ocupa e permitir limpar com segurança. Também mostrar o espaço que sobra no disco (versão anterior guardada como volta, downloads incompletos) e não deixar cache esquecido no disco ao desinstalar.

## Situação atual (10/12/2026)

Hoje o launcher não tem tela nem API de cache. Ele só decide o que fazer com o cache ao atualizar, e cada adaptador decide de um jeito:

| Projeto          | Onde fica o cache                                                                                       | Ao atualizar                                                                                                  |
| :--------------- | :------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------ |
| LarpCity         | `cache\` na pasta da instalação                                                                         | Por cima: fica. Em pasta nova: **movido** pelo `update-from-old-folder` (ou pelo próprio launcher se o script falhar). |
| LarpCity Neo     | `cache\` na pasta da instalação                                                                         | Sempre pasta nova: **movido** da versão anterior.                                                             |
| Delusion         | `cache\` na pasta da instalação (confirmado na etapa 1)                                                  | Por cima: fica. Em pasta nova (voltar de versão): não vai junto.                                              |
| VODKA            | Fora da instalação: `cacheDir` do `%APPDATA%\app.skuza.vodka\launcher-config.json` (padrão `...\cache`) | Por cima, e o cache não é tocado.                                                                             |
| Clancy           | `cache\` na pasta da instalação, ao lado de `data\` (confirmado na etapa 1: `data\` só tem saves)        | Por cima, e o cache não é tocado.                                                                             |
| Bandaid          | Fora da instalação: `%LOCALAPPDATA%\LauncherVI\dados\bandaid\cache` (`cache_dir` do `options.ini`)       | Pasta nova, e o cache externo continua.                                                                       |
| DropItLikeItsHot | `cache\` na pasta da instalação (confirmado na etapa 1; não usa o `%LOCALAPPDATA%\larp`)                 | Pasta nova; o cache fica a cargo do larp-launcher dele.                                                       |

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

### Etapa 1 — Levantamento e contrato do adaptador — ✅ feita em 10/12/2026

**Levantamento (10/12/2026, nos pacotes instalados):**

- LarpCity v1.3.0, Delusion v1.7.2, DropItLikeItsHot v1.2.4.3: o `bin\launch.ps1` fixa `LARP_CACHE_DIR = <instalação>\cache` e `LARP_DATA_DIR = <instalação>\data`, sem opção no `options.ini`. O cache tem `dstorage\`, `images\`, `pipelines\` e `shaders\` (285–356 MB aqui).
- DropItLikeItsHot: o larp-launcher passa o mesmo `LARP_CACHE_DIR` da instalação (visto no log dele em `%LOCALAPPDATA%\larp-launcher\logs`). O `%LOCALAPPDATA%\larp\cache` (3,1 GB aqui) é do larp original (ou do Bandaid sem `cache_dir`), não do DILIH.
- Clancy v1.6.2: o cache fica em `cache\` na instalação, **fora** de `data\`; `data\` só tem os saves (`7952987A\`). A anotação da situação atual estava errada; a decisão "Saves nunca entram" fica simples: só `cache\`.
- LarpCity Neo: não instalado aqui; usa os mesmos scripts do LarpCity e o adaptador já move `cache\` entre versões: `cache\` na instalação.
- Só o **Bandaid** lê `cache_dir` do `options.ini`. Com `default` (ou sem a chave/arquivo), o `launch.ps1` deixa o larp usar o padrão dele, `%LOCALAPPDATA%\larp\cache`, compartilhado com o larp original; o `configure` do LauncherVI troca para `dados\bandaid\cache`.
- VODKA: `paths.cacheDir` do `launcher-config.json`; sem ele (ou com o arquivo quebrado), `%APPDATA%\app.skuza.vodka\cache`.

**Contrato:** `PastaCache` e `Adapter.pastasCache` em `tipos.ts`; `cacheNaInstalacao` em `comum.ts` (LarpCity, Neo, Delusion, DILIH, Clancy); `cacheBandaid` (externa; `compartilhada` quando cai no cache do larp); VODKA externa e `compartilhada`. Testes em `adaptadores.test.ts` (`pastas de cache`), com `LOCALAPPDATA`/`APPDATA` temporários.

**Falta:** nada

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

### Etapa 2 — Medir o espaço (main + IPC) — ✅ feita em 10/12/2026

**Feito:** `medirPasta` em `pastas.ts` (assíncrona, não segue links nem junções de dentro, ignora o que não dá para ler); `MedidorCache` em `src/main/instalacao/cache.ts` guarda a medição por 5 min, junta pedidos simultâneos, mede de novo quando a instalação muda (pasta, tag, variante ou versão anterior) e tem `invalidar` (chamado ao desinstalar; a etapa 3 chama depois de limpar). `InfoCache` ganhou `medidoEm`. `getCacheInfo` na API, no preload e no main. No app empacotado (10/12/2026), os 6 projetos instalados foram medidos; o maior, o VODKA (6,8 GB, 147 mil arquivos), levou 4,4 s, e a interface respondeu em até 59 ms durante a medição. O cache do Clancy (5,07 GB, 95 mil arquivos) bate byte a byte com o `Get-ChildItem` do PowerShell.

**Falta:** nada

- Função `medirPasta(caminho)` em `src/main/instalacao/pastas.ts`: soma o tamanho e a quantidade de arquivos, de forma assíncrona e sem seguir links/junções. Ignora arquivos sem permissão e devolve `null` se a pasta não existir.
- Medir em segundo plano, sem travar o main. Guardar o resultado por alguns minutos e medir de novo depois de limpar, atualizar ou desinstalar.
- Tipos em `src/shared/cache.ts`: `InfoCache { projetoId, pastas: { caminho, rotulo, externa, bytes, arquivos, existe }[], totalBytes, anterior?: { tag, pasta, bytes } }`.
- O tamanho da **versão anterior** (pasta inteira) entra junto, para mostrar quanto espaço ela ocupa.
- API: `getCacheInfo(projetoId, opcoes?: { forcar?: boolean })` em `api.ts`, no preload e no handler do main.
- Testes: medir uma árvore temporária, pasta inexistente, junção que aponta para fora (não pode ser contada).

Pronto quando: `getCacheInfo` devolve os tamanhos certos para um projeto instalado, sem travar a interface.

### Etapa 3 — Limpar o cache (main + IPC) — ✅ feita em 10/12/2026

**Feito:** em `cache.ts`, `motivoRecusa` (validação pura do texto do caminho), `esvaziarPasta` (apaga arquivo por arquivo, em lotes de 32; links e junções de dentro saem sem tocar no destino; o que está em uso fica e é listado) e `limparPastasCache` (confere todas as pastas antes de apagar, de novo pelo caminho real se a pasta for link/junção, e só limpa as que existem). `Instalador.limparCache` usa a trava de operação do projeto e recusa com o jogo aberto pelo launcher (`jogoAberto`, das sessões do `Jogador`) ou por fora (`processosNaPasta` na instalação e na versão anterior). Protegidas (nem iguais nem acima): a pasta do launcher, a pasta do projeto em `apps\`, o perfil do usuário, `LOCALAPPDATA` e `APPDATA`; a pasta limpa também não pode ficar dentro dos backups, da pasta do jogo nem da versão anterior. **Pasta externa só com "cache" no nome** (o `cacheDir` do VODKA e o `cache_dir` do Bandaid vêm da configuração do usuário); pastas `compartilhada` podem ser limpas (a etapa 4 avisa). `clearCache` na API, no preload e no main (invalida a medição); o log vai para `logs\launcher.log`. No app empacotado (10/12/2026, `LOCALAPPDATA` isolado, instalações falsas do LarpCity e do Bandaid): recusou caminho não declarado, argumento inválido e o jogo aberto (`xenia_canary.exe` na pasta); depois limpou 4,8 MB e 1,4 MB, manteve as pastas, o save e a versão anterior, e o `getCacheInfo` seguinte já veio zerado. Arquivo travado de verdade (`FileShare.None`) foi pulado e o resto apagado.

**Falta:** nada

- `clearCache(projetoId, caminhos?: string[])`: sem `caminhos`, limpa todas as pastas do projeto; com eles, só as escolhidas (que precisam estar entre as que o adaptador declarou).
- Validação antes de apagar (função pura, testada): caminho absoluto, normalizado, dentro da instalação ou igual a uma pasta externa declarada, e nunca a raiz, a pasta do jogo, a instalação, `data\` inteira nem a pasta de backups.
- Recusa com uma mensagem clara se o jogo estiver aberto (`jogador.ts`) ou se houver operação em andamento no projeto.
- Apaga o conteúdo arquivo por arquivo. Arquivo em uso: pula, junta num aviso e continua. Devolve `{ liberadoBytes, avisos }`.
- Registra no log do launcher o que foi apagado e quanto foi liberado.
- Testes: validação dos caminhos (incluindo `..`, junções e maiúsculas/minúsculas no Windows), limpeza com arquivo travado e recusa com o jogo aberto.

Pronto quando: limpar o cache de um projeto de teste libera o espaço, mantém a pasta vazia e não toca em saves.

### Etapa 4 — Seção "Cache e espaço" na página do projeto — ✅ feita em 10/12/2026

**Feito:** `SecaoCache.tsx` na `TelaProjeto`, depois dos backups (só com o projeto instalado e a pasta no disco). Mostra o total, cada pasta (rótulo traduzido, caminho, tamanho e quantidade de arquivos, selos "fora da instalação" e "compartilhado" com dica), a versão anterior com o tamanho e o botão **Medir de novo** (a hora da medição fica na dica). **Limpar** pede confirmação com o aviso dos shaders e dos saves; numa pasta compartilhada, avisa que fora do LauncherVI a próxima partida também vai demorar. Depois mostra o espaço liberado, os avisos de arquivos em uso e mede de novo. Botão desabilitado, com dica, com o jogo aberto pelo launcher ou com download/operação em andamento; o jogo aberto por fora é recusado pelo main e a mensagem aparece na seção. Novo IPC `openCacheFolder` (só abre pastas declaradas pelo adaptador). Textos em `pt.ts` e `en.ts`. No app empacotado (10/12/2026, `LOCALAPPDATA` isolado): LarpCity com 329 MB de cache e a v1.2.0 guardada (1,3 GB) apareceram certos; limpar liberou 329 MB, a pasta e o save ficaram e a seção passou a mostrar 0 KB; no Bandaid com `cache_dir = default`, os dois selos e o aviso de compartilhada apareceram, e com `larp.exe` aberto na pasta a limpeza foi recusada com a mensagem na tela. O inglês não foi visto no app (trocar o idioma grava nas preferências reais); o `en.ts` é `Record<Chave, string>`, então o typecheck garante que não falta texto.

**Falta:** nada

- Novo componente `SecaoCache.tsx`, na `TelaProjeto` depois de `SecaoBackups` (só aparece com o projeto instalado).
- Mostra o total e cada pasta (rótulo, tamanho, selo "fora da instalação" quando for externa), com os botões **Abrir pasta** e **Limpar**.
- Mostra a versão anterior guardada ("v1.2.0 guardada como volta — 1,4 GB").
- A confirmação de limpar explica: "a próxima partida vai demorar mais para abrir, porque os shaders são recompilados; os saves não são apagados".
- Mostra o resultado: espaço liberado e avisos de arquivos em uso.
- Botões desabilitados, com dica, com o jogo aberto ou com uma operação em andamento.
- Textos em `i18n/pt.ts` e `i18n/en.ts`.

Pronto quando: dá para ver e limpar o cache de cada projeto pela página dele, em pt e en.

### Etapa 5 — Caches externos na desinstalação — ✅ feita em 10/12/2026

**Feito:** `OpcoesDesinstalar.apagarCache` e `ResultadoDesinstalar.cacheApagadoBytes`. No `Adapter`, `cacheFicaAoDesinstalar` (por que um cache externo fica) e `savesExternos` (saves fora da instalação, com `doLauncher` para os que ficam em `dados\`). Ao desinstalar com a caixa marcada, o instalador decide antes do `uninstall` do adaptador quais caches externos saem, apaga com as mesmas conferências de `limparPastasCache` (`limitesCache`, agora compartilhado com `limparCache`) e remove as pastas vazias; o que fica vira aviso. **VODKA:** o cache fica se o `launcher-config.json` aponta o `larpExe` para um `vodka.exe` que existe fora das pastas que vão sair, ou se o arquivo existe e não dá para ler. **Bandaid:** sai só o cache dentro de `dados\bandaid\`; o do larp (`cache_dir = default`) e um `cache_dir` escolhido pelo usuário ficam. **Saves do Bandaid** (`data_dir`): antes não entravam no backup nem saíam com "apagar os saves". Agora entram em todo backup (pasta `bandaid-data` dentro dele, papel `externo` no `backup.json`), saem com `apagarSaves` quando estão em `dados\bandaid\` e, ao reinstalar, são restaurados do backup se a pasta estiver vazia ou faltando (`restaurarExternos`). A tela de backups deixou de dizer que os do Bandaid não entram. Na tela, o diálogo de desinstalar usa o `getCacheInfo` (novo `ficaAoDesinstalar` em cada pasta): mostra a caixa "Apagar também o cache fora da instalação (X)", marcada por padrão, só quando há cache externo que sai, e um aviso para o que fica; depois mostra o espaço liberado. Testes do instalador com `LOCALAPPDATA`/`APPDATA` temporários (Bandaid com as duas caixas, cache do larp, VODKA com outra instalação, config ilegível e apontando para a própria). Teste ao vivo (10/12/2026) com `LOCALAPPDATA`/`APPDATA` isolados e instalações falsas. Como o LauncherVI instalado estava aberto (a trava de instância única usa a pasta real do Windows), rodei o mesmo build `out/` pelo Electron do projeto no modo E2E (`LAUNCHERVI_E2E_DADOS`), e não o `dist\win-unpacked`. Resultados: VODKA com outra instalação mostrou só o aviso; apontando para a própria, a caixa veio marcada com 3 MB, o cache saiu e os saves e o `launcher-config.json` ficaram. Bandaid com a caixa marcada apagou 5 MB de cache, manteve o save e o copiou para o backup; com a caixa desmarcada e os saves marcados, o cache ficou e `data\` e os backups saíram. O log registrou cada caso.

**Falta:** nada

- Na desinstalação, listar os caches externos do projeto (VODKA e Bandaid) com o tamanho de cada um.
- Novo `OpcoesDesinstalar.apagarCache` (caixa marcada por padrão): "Apagar também o cache fora da instalação (X GB)".
- VODKA: só apaga o `cacheDir` se ele não estiver sendo usado por outra instalação do vodka-launcher fora do LauncherVI. Se houver dúvida, mantém e avisa.
- Bandaid: apaga `%LOCALAPPDATA%\LauncherVI\dados\bandaid\cache`. Os saves externos (`dados\bandaid\data`) seguem a regra que já existe para `apagarSaves`; verificar se hoje eles vão para o backup e corrigir se não forem.
- Testes do instalador com as pastas externas num `LOCALAPPDATA`/`APPDATA` temporário.

Pronto quando: desinstalar o VODKA ou o Bandaid com a caixa marcada não deixa cache para trás; desmarcada, deixa.

### Etapa 6 — Visão geral do armazenamento nas Configurações — ✅ feita em 10/12/2026

**Feito:** `SecaoArmazenamento.tsx` nas Configurações (coluna da esquerda, depois de Aparência). Uma linha por projeto instalado com instalação, cache e versão anterior (o `InfoCache` ganhou `instalacaoBytes`, a pasta da instalação sem as pastas de cache de dentro dela) e os itens do launcher: downloads incompletos ou abandonados, cache da API do GitHub (`cache\`, com `github\` e `espelho\`) e backups (tamanho e quantidade; antes não havia tamanho). O total não conta duas vezes um cache compartilhado por dois projetos. Ações, todas com confirmação: **Limpar cache** (o `clearCache` da etapa 3), **Apagar vX** (a versão anterior) e **Apagar** os downloads abandonados; os botões do projeto ficam desabilitados, com dica, com o jogo aberto ou download/operação em andamento. Botão para abrir a pasta do launcher. Main: `armazenamento.ts` (`medirArmazenamento`, `apagarDownloadsAbandonados`) e, no `Instalador`, `armazenamento`, `apagarDownloadsAbandonados` e `apagarVersaoAnterior`. Novos IPC: `getStorageInfo`, `deleteAbandonedDownloads`, `deletePreviousVersion` e `openLauncherFolder`. Decisões: **downloads abandonados** são tudo o que está em `downloads\` de projetos sem download ativo, pausado ou outra operação (cada pasta é apagada com a trava do projeto, então nenhum download começa no meio). O **cache da API** só aparece com o tamanho: é pequeno, serve para abrir sem internet e guarda os hashes do GitHub que o espelho usa. **Apagar a versão anterior** usa a trava do projeto, recusa com processo aberto na pasta, só apaga uma pasta `<...>\<id do projeto>\<versão>` que não seja nem contenha a instalação atual, a pasta do jogo, a do launcher nem o perfil do usuário, faz antes o backup dos saves dela e a tira do registro (se a pasta já tinha sumido, só tira do registro). Tudo vai para o `launcher.log`. Testes do instalador: apagar a anterior (com backup, recusa com o jogo aberto, sem anterior, caminhos perigosos) e medir/apagar os downloads mantendo os de um projeto ocupado. No app empacotado (10/12/2026, `LOCALAPPDATA` isolado, LarpCity com anterior e Clancy falsos): os tamanhos bateram; apagar a v1.2.0 com um processo aberto na pasta foi recusado com a mensagem na tela; depois apagou, fez o backup e a linha sumiu; limpar o cache do Clancy liberou 3 MB mantendo a pasta e o save; os downloads abandonados (10 MB) saíram. O inglês foi conferido na tela. Cuidado para a etapa 7: mudar `APPDATA` no ambiente não isola o `preferencias.json` (o Electron acha a pasta Roaming pelo Windows); trocar o idioma no teste gravou nas preferências reais, e voltei para "idioma do sistema".

**Falta:** nada

- Bloco "Armazenamento" em `TelaConfiguracoes.tsx`, com uma linha por projeto instalado (instalação, cache, versão anterior) e o total.
- Também entram os itens do próprio launcher: downloads incompletos ou abandonados (`downloads\`, arquivos `.part` sem download ativo), o cache da API do GitHub e os backups (já existe o tamanho?).
- Ações: limpar o cache de um projeto, apagar downloads abandonados e **apagar a versão anterior** de um projeto (com confirmação: depois disso não dá mais para voltar sem baixar de novo).
- `apagarVersaoAnterior(projetoId)` no instalador, reaproveitando o que já existe em `instalador.ts`, faz o backup dos saves dela antes.

Pronto quando: a tela mostra para onde foi o espaço em disco e libera cada item com um clique.

### Etapa 7 — Testes no app e acabamento — ✅ feita em 10/12/2026

**Feito:** teste do fluxo completo no app empacotado (10/12/2026), com `LOCALAPPDATA`/`APPDATA` isolados, API real e o jogo de verdade (o usuário fechava o jogo a cada partida). LarpCity v1.3.0 NVIDIA e Bandaid 1.0.7 instalados pelo cartão; antes da primeira partida, as pastas de cache apareceram como "ainda não existe". **LarpCity:** com o jogo aberto, o cache foi de 0 a ~260 MB, o **Limpar cache** das Configurações ficou desabilitado com a dica e o `clearCache` chamado direto foi recusado ("LarpCity está aberto…"); fechado o jogo, a limpeza pela tela liberou 274,7 MB, a pasta `cache\` ficou vazia e o save (`data\7952987A\settings.ini`) continuou idêntico (hash); a partida seguinte refez o cache (286 MB, 1.780 arquivos) e o save continuou igual. **Bandaid** (modo direto): cache criado fora da instalação, em `dados\bandaid\cache`; a limpeza pela tela liberou 280,5 MB, com os saves de `dados\bandaid\data` intactos (hash). **Desinstalar:** Bandaid com a caixa do cache marcada e os saves mantidos apagou o cache externo (5 MB de teste), manteve `dados\bandaid\data` e guardou os saves no backup (`bandaid-data`); o LarpCity (sem cache externo, sem a caixa) foi para o backup com o save idêntico. `launcher.log` registrou cada limpeza e desinstalação. As preferências reais (`%APPDATA%\LauncherVI\preferencias.json`, que o `APPDATA` do ambiente não isola) foram comparadas com uma cópia de antes do teste e ficaram iguais. **Corrigido no teste:** a confirmação de desinstalar mostrava o cache externo com o tamanho da medição guardada (5 min), anterior à partida; agora cada mudança de sessão de jogo invalida a medição do projeto (`notificar` do `Jogador` em `index.ts`). Essa correção passou no typecheck e nos testes, mas não foi vista no app. README: nova seção "Onde ficam os arquivos" (pastas de instalação, cache, dados do Bandaid, VODKA, backups, downloads, cache da API, logs e preferências, e o que as telas de Armazenamento e de Cache fazem). `PLANO_LAUNCHER.md`: nota na etapa 11 sobre os saves e o cache do Bandaid (mudaram na etapa 5 deste plano). `npm run lint` (só os 8 avisos antigos), `npm run typecheck` e `npm test` (255) passando; o `format:check` local só acusa o CRLF da cópia do Windows (com `--end-of-line auto`, tudo formatado).

**Falta:** nada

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
- Saves do VODKA (`%APPDATA%\app.skuza.vodka\data`): continuam fora do backup e não saem com "apagar os saves". Ficaram fora da etapa 5 (decisão de 10/12/2026), porque o vodka-launcher de fora do LauncherVI também os usa. Incluir no backup, e apagar só quando nenhuma outra instalação usar?
- ~~DropItLikeItsHot: se o cache dele ficar no `%LOCALAPPDATA%\larp` (compartilhado com o larp original), o launcher deve mexer nele?~~ Não fica (etapa 1). A mesma pergunta vale para o Bandaid com `cache_dir = default`: a pasta vem marcada como `compartilhada`.
