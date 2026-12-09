# Plano: LauncherVI — launcher Electron que instala e inicia os projetos larp

Objetivo: um app Electron, distribuído por instalador (`.exe` NSIS), que mostra os projetos abaixo e, para cada um, baixa a release certa do GitHub, instala, atualiza, desinstala e inicia o jogo, sem o usuário ter que mexer em zip, `.cmd` ou PowerShell.

## Levantamento dos projetos (09/12/2026)

Os cinco são variantes do mesmo `larp` (camada de compatibilidade Xbox Series → Windows D3D12), todos GPL-3.0, e todos precisam da **mesma pasta do jogo do usuário** (a que tem `game_scarlett_master.exe` e os `.rpf`). Nenhum traz arquivos do jogo.

| Projeto                           | Repo (canônico)                                                       | Última estável | Assets da release                                                                                                          | Como inicia                                                                                               | Observações                                                                                                                                                                                                                                                                                                                                                                                                      |
| :-------------------------------- | :-------------------------------------------------------------------- | :------------- | :------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **LarpCity**                      | `larpcity/larp`                                                       | v1.3.0         | `larp-vX-windows-FULL.zip`, `-amd-windows-amd-FULL.zip`, `-linux-linux-FULL.zip` (~130 MB) + versões `UPDATE.zip` (~18 MB) | `configure.cmd` (escolhe pasta do jogo) → `series-s.cmd` / `series-x.cmd`                                 | Variante por GPU (NVIDIA / AMD / Intel Arc em pre-release). UPDATE.zip é extraído por cima e preserva saves e cache. NVIDIA: `bin\larp.exe nv-profile --mb 2048` (precisa de admin).                                                                                                                                                                                                                             |
| **Delusion** (ex-DelusionFix)     | `DelusionalWizard/Delusion` (o link antigo `DelusionFix` redireciona) | v1.7.2         | `DelusionFix.zip` (10 GB+ VRAM), `DelusionFix8GB.zip` (8 GB), `LarpGpuFixer.exe`                                           | `configure.cmd` (interativo: pasta, resolução, add-ons, baixa Agility SDK/SDL3/DLSS/FSR) → `series-s.cmd` | Variante por VRAM. `LarpGpuFixer.exe <pasta> --no-pause` faz diagnóstico e reparo sem interação. Já existe a 2.0.0 em pre-release.                                                                                                                                                                                                                                                                               |
| **DropItLikeItsHot** (larp-dilih) | `RicerBoy/DropItLikeItsHot`                                           | v1.2.4.3       | `Larp-dilih-<versão>.zip` (~136 MB)                                                                                        | `larp-launcher.exe` próprio (pergunta o exe do jogo uma vez)                                              | Cada versão vai numa pasta nova; o launcher dele oferece trazer saves e shaders da versão anterior. Config em `%LOCALAPPDATA%\larp-launcher\`.                                                                                                                                                                                                                                                                   |
| **VODKA**                         | `skuza-oss/vodka`                                                     | v0.4.13        | `vodka-win64.zip` (~17 MB) + `SHA256SUMS.txt`                                                                              | `vodka-launcher.exe` (WebView2) ou `vodka.exe run "<exe>" --execute --console series-s`                   | **Só NVIDIA RTX**, CPU com AVX2. Runtimes vêm via `scripts\get-runtimes.ps1`. Dados em `%LOCALAPPDATA%\larp\data` (pasta padrão do larp, pode colidir com outros: isolar com `LARP_DATA_DIR`). Tem auto-update próprio.                                                                                                                                                                                          |
| **Clancy**                        | `ka1qux/clancy-larp`                                                  | v1.6.2         | `Clancy-<versão>.zip` (~22 MB) + `Clancy-<versão>.zip.sha256`                                                              | `Clancy Launcher.exe` (na 1ª abertura baixa Agility SDK, FSR e, em NVIDIA, DLSS)                          | Uma variante só, para qualquer GPU DirectX 12 Ultimate com 8 GB+ (AMD RX 6000+, NVIDIA GTX 16/RTX 20+, Intel Arc); 32 GB de RAM recomendados. Saves, settings e cache (~2 GB) ficam na própria pasta (`data\`), que não pode ficar em `Program Files`. Atualizar = extrair por cima (mantém saves, cache e DLLs); o launcher dele também se atualiza. NVIDIA: rodar `nvidia-shader-heap.cmd` como admin uma vez. |

Consequências para o design:

- O launcher **não substitui** os launchers e scripts de cada projeto: baixa, instala, prepara e chama o ponto de entrada de cada um. A lógica específica fica num "adaptador" por projeto.
- A pasta do jogo é configurada uma vez e vale para todos.
- Releases saem várias vezes por dia: checar sempre na API, com cache.
- A escolha de variante depende do hardware (fabricante da GPU, VRAM, AVX2).

## Decisões de arquitetura

- **Stack:** Electron + TypeScript, `electron-vite` (main / preload / renderer), React no renderer. Instalador com `electron-builder` (alvo NSIS, por usuário, sem precisar de admin). Auto-update do próprio launcher com `electron-updater` publicando no GitHub Releases deste repo.
- **Segurança do renderer:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Tudo que toca disco, rede ou processos fica no main, exposto por uma API IPC tipada no preload.
- **Catálogo:** `catalog/projects.json` embutido no app (e, mais tarde, uma cópia remota para adicionar projetos sem lançar versão nova). Cada entrada traz repo, regras para escolher o asset por variante, requisitos e o adaptador.
- **Pastas:** instalações em `%LOCALAPPDATA%\LauncherVI\apps\<projeto>\<versão>\`, downloads temporários em `%LOCALAPPDATA%\LauncherVI\downloads\`, estado em `state.json` (versão instalada, variante, pasta do jogo, canal estável/pre-release).
- **Fora de escopo:** distribuir arquivos do jogo, compilar os projetos a partir do código-fonte, rodar no Linux (o LarpCity tem build Linux, mas o launcher começa só no Windows).

---

### Etapa 1 — Esqueleto do app e instalador — ✅ feita em 09/12/2026

- Criar o projeto com `electron-vite` + React + TypeScript, ESLint e Prettier.
- Janela principal com a API do preload (`window.launcher`) e o renderer em sandbox.
- `electron-builder.yml`: NSIS `oneClick: false`, `perMachine: false`, escolha de pasta, atalhos, ícone e `appId`.
- Script `npm run dist` gerando `LauncherVI-Setup-<versão>.exe`.
- Pronto quando: o instalador gerado instala, abre o app e desinstala sem deixar sobras.

**Falta:** nada. Notas: TypeScript fixado em 6.0 (o `typescript-eslint` ainda não aceita o 7); o ícone (`build/icon.png`, gerado por `scripts/gerar-icone.mjs`) é provisório; o Electron 45 não baixa mais o binário no `npm install`, por isso o `postinstall` roda `install-electron`; a desinstalação mantém `%APPDATA%\LauncherVI` (cache e configurações) de propósito.

### Etapa 2 — Catálogo de projetos — ✅ feita em 09/12/2026

- Definir o schema (TypeScript + validação com `zod`) de `projects.json`: `id`, `nome`, `repo`, `descricao`, `variantes[]` (regex do asset, requisito de GPU/VRAM), `requisitos` (vendor, AVX2, VRAM mínima), `adaptador`, `links` (repo, discussões, comunidade).
- Preencher as 5 entradas da tabela acima (Delusion já com o repo canônico).
- Pronto quando: o app lista os 5 projetos lendo o catálogo, com teste unitário validando o JSON.

**Falta:** nada. Notas: o schema também tem `licenca` e `checksum.arquivo` (arquivo de hashes publicado pelo projeto); requisitos de variante só usam VRAM mínima (a Etapa 4 escolhe a variante mais exigente que a placa atende); os testes conferem cada regex contra nomes reais de assets coletados em 09/12/2026. Achados para a Etapa 3: no LarpCity, cada GPU pode sair numa release separada (tags `-amd-rc`, `-arc-rc`, `-linux-rc`) e há releases só com UPDATE, sem FULL, então a busca precisa olhar várias releases até achar o asset da variante; o Delusion 2.0 (pre-release) trocou o arquivo para `Delusion.zip` + `.sha256` e não tem versão 8 GB; o LarpCity v1.3.0 não publica `SHA256SUMS.txt`, só as pre-releases mais novas.

### Etapa 3 — Cliente de GitHub Releases — ✅ feita em 09/12/2026

- Serviço no main usando `GET /repos/{repo}/releases` com cache em disco e `ETag`/`If-None-Match`, para respeitar o limite de 60 req/h sem token.
- Separar estável de pre-release, com opção por projeto de "mostrar versões de teste".
- Escolher o asset pela variante e expor notas da release (markdown), tamanho e data.
- Usar o `digest` (SHA-256) do asset quando a API trouxer; no VODKA, ler o `SHA256SUMS.txt`; no Clancy, o `.zip.sha256`.
- Pronto quando: para cada projeto, o app mostra a última versão, o asset escolhido e o hash; funciona offline com o cache.

**Falta:** nada. Notas: cache em `%LOCALAPPDATA%\LauncherVI\cache\github\` com validade de 5 min (depois disso consulta com `If-None-Match`); "Verificar agora" ignora a validade; consultas simultâneas ao mesmo repo viram uma só; a API traz `digest` em todos os 5 projetos hoje, então o arquivo de hashes só é baixado quando falta o digest; a escolha da versão de teste fica em `%APPDATA%\LauncherVI\preferencias.json`; as notas aparecem como texto puro (markdown formatado fica para a etapa 8); token opcional pela variável `LAUNCHERVI_GITHUB_TOKEN` até existir a tela de configurações. Testado no app empacotado com a API real, com as versões de teste ligadas e sem internet (proxy inválido).

### Etapa 4 — Detecção de hardware e pasta do jogo — ✅ feita em 09/12/2026

- Detectar GPU (fabricante e VRAM) via `systeminformation` ou `Win32_VideoController` + DXGI; detectar AVX2.
- Recomendar a variante (ex.: Delusion 8 GB vs 10 GB+, LarpCity NVIDIA vs AMD vs Arc) e marcar projetos incompatíveis (VODKA fora de NVIDIA RTX), sem bloquear e com aviso.
- Tela "Pasta do jogo": seletor de pasta, validar `game_scarlett_master.exe` e checar `data\ttdb\graphics\ttdb_graphics.ttpf` (erro comum de dump incompleto, citado no README do LarpCity).
- Pronto quando: em máquinas NVIDIA e AMD (ou com valores simulados) a recomendação sai certa e uma pasta inválida é recusada com a mensagem certa.

**Falta:** nada. Notas: a detecção usa um script PowerShell embutido (`src/main/hardware/detectar.ps1`, passado por `-EncodedCommand`, leva ~4 s e roda uma vez por sessão em segundo plano). As GPUs vêm do WMI (só as instaladas) e a VRAM do registro (`HardwareInformation.qwMemorySize`), porque o registro guarda placas já removidas e o WMI corta a VRAM em 4 GB; o casamento entre os dois é por `VEN`/`DEV`. AVX2 via `IsProcessorFeaturePresent(40)`. O catálogo ganhou `requisitos.gpuModelo` (VODKA exige RTX). VRAM tem folga de 0,5 GB (placas de 8 GB reportam 7,98). Projeto incompatível não tem variante recomendada. Pasta sem o executável é recusada (com sugestão quando o jogo está numa subpasta); sem `.rpf` ou sem o `ttdb_graphics.ttpf` (ou com tamanho diferente de 34.411.776 bytes) é aceita com aviso. Simulação de hardware pela variável `LAUNCHERVI_SIMULAR_HW`. Testado no app empacotado com o hardware real (RTX 3060), com AMD RX 7600 simulada e com uma pasta de jogo real escolhida no seletor.

### Etapa 5 — Download, verificação e extração — ✅ feita em 09/12/2026

- Download com progresso, pausa/retomada (HTTP Range), cancelamento e até 3 tentativas.
- Conferir o SHA-256 antes de extrair; se falhar, apagar e avisar.
- Extrair com `yauzl` (streaming), bloqueando zip-slip (caminhos com `..` ou absolutos).
- Tirar o `Zone.Identifier` dos arquivos extraídos (o equivalente ao `Unblock-File`) para evitar bloqueios do SmartScreen nos `.exe` e `.cmd`.
- Pronto quando: baixar e extrair cada um dos 5 projetos funciona, e um zip corrompido ou com hash errado é rejeitado.

**Falta:** nada. Notas: código em `src/main/download/` (`baixar.ts`, `extrair.ts`, `gerenciador.ts`); um download por projeto. O renderer só manda projeto e variante: URL (tem que ser `https://github.com/<repo>/releases/download/`), hash e pastas são resolvidos no main. O zip vai para `downloads\<projeto>\<tag>\` como `.part` (pausa e falha mantêm o `.part`, e o próximo "Baixar" continua dele, inclusive depois de fechar o app; cancelar apaga). Tentativas: até 3 falhas seguidas sem passar do ponto mais longe já alcançado, com espera de 1 s e 2 s; HTTP 4xx (fora 408/429) não repete. Release sem SHA-256 é aceita com aviso (só confere o CRC). A extração lê o índice inteiro antes e recusa o pacote todo se houver caminho inseguro (`..`, absoluto, `C:`, `:` de fluxo NTFS), confere CRC-32 e tamanho de cada arquivo, checa espaço em disco, extrai numa pasta `.<tag>.parcial` e só renomeia no fim; o zip é apagado depois. Destino provisório: `apps\<projeto>\<tag>\` (com `-<variante>` quando o projeto tem mais de uma); se a pasta já existe, o download é recusado — a etapa 6 decide atualização por cima e o `state.json`. O `Zone.Identifier` é removido do zip e de cada arquivo, mas na prática ele nunca aparece, porque o launcher grava os arquivos por conta própria (só navegadores marcam). Achado para a etapa 6: os zips do LarpCity (pasta `Larp\`) e do DropItLikeItsHot (`larp-dilih-<hash>\`) têm uma pasta raiz única; os outros três extraem direto. Testado no app empacotado com a API real: as 6 variantes estáveis dos 5 projetos baixadas e extraídas, pausa e retomada (continuou do byte 61.022.976 por Range), cancelamento, hash adulterado no cache (rejeitado e apagado) e zip corrompido com hash certo (rejeitado, sem pasta).

### Etapa 6 — Instalar, atualizar e desinstalar (adaptadores) — ✅ feita em 09/12/2026

- Interface `Adapter` com `install`, `update`, `configure`, `launch`, `uninstall`, `dataPaths`.
- **LarpCity:** instala o FULL; nas atualizações usa o UPDATE.zip por cima quando a instalação for compatível, senão FULL numa pasta nova e cópia de `data\`, `cache\` e `settings.ini`.
- **Delusion:** instala a variante escolhida e roda `LarpGpuFixer.exe <pasta> --no-pause` após instalar.
- **DropItLikeItsHot:** cada versão numa pasta nova ao lado da anterior (o próprio launcher dele faz a migração de saves).
- **VODKA:** extrai e roda `scripts\get-runtimes.ps1 -Components D3D12,SDL3` (outros componentes como opção); define `LARP_DATA_DIR` por projeto para não misturar saves com outros forks.
- **Clancy:** extrai o zip; nas atualizações extrai por cima na mesma pasta (preserva `data\`, settings, cache e DLLs). Os DLLs de terceiros ficam a cargo do `Clancy Launcher.exe` na primeira abertura.
- Antes de qualquer atualização ou desinstalação, fazer backup dos saves em `%LOCALAPPDATA%\LauncherVI\backups\<projeto>\<data>\`.
- Desinstalar remove a pasta do projeto e pergunta se apaga também os saves.
- Pronto quando: instalar → atualizar → desinstalar funciona nos 5 sem perder saves.

**Falta:** nada. Notas: código em `src/main/adaptadores/` (um arquivo por projeto, interface `Adapter` em `tipos.ts`) e `src/main/instalacao/` (`instalador.ts`, `estado.ts`, `backup.ts`, `pastas.ts`, `processos.ts`). O `state.json` (`%LOCALAPPDATA%\LauncherVI\state.json`) guarda só as instalações (projeto, variante, versão, pasta, pasta anterior, componentes); pasta do jogo e canal de teste continuam no `preferencias.json` da etapa 3/4. A instalação passa pelo gerenciador da etapa 5, que ganhou a fase "instalando" (passo final do adaptador, sem cancelamento; o zip só é apagado depois dele, então uma falha não obriga a baixar de novo) e a opção `subpasta` na extração (LarpCity usa `Larp\`, ignorando o `INSTALL-UPDATE.txt` do UPDATE.zip; DropItLikeItsHot tira a pasta raiz). A pasta de instalação leva o nome da versão instalada primeiro; nas atualizações por cima ela mantém esse nome e a versão real fica no `state.json`. `configure` grava a pasta do jogo direto (`game-dir.txt` no LarpCity e no DropItLikeItsHot, `game_dir` do `options.ini` no Delusion, em UTF-8 com BOM e CRLF como o PowerShell); o resto do `configure.cmd` fica para a etapa 7. `launch` já devolve o comando de cada projeto, mas quem executa é a etapa 7. Por projeto: LarpCity atualiza com o UPDATE.zip por cima quando a versão instalada é da mesma série (maior.menor), senão FULL numa pasta nova rodando o `bin\update-from-old-folder.ps1 -From <antiga> -Mode Move -Yes` do próprio pacote (com cópia própria de reserva); Delusion atualiza por cima preservando `options.ini` e roda o `LarpGpuFixer.exe <pasta> --no-pause` após instalar e atualizar (ele grava a preferência de GPU de alto desempenho do `bin\larp.exe` no registro do usuário e, na primeira instalação, aponta SDL3/Agility SDK faltando, o que vira aviso na tela); DropItLikeItsHot vai sempre para pasta nova e o LauncherVI já copia `data\`, `controls.ini` e `game-dir.txt` (o cache fica para o launcher dele); VODKA atualiza por cima (preserva `settings.ini`, `launcher-config.json`, `bindings.ini`) e roda o `get-runtimes.ps1` com D3D12 e SDL3 mais os extras marcados no card, de novo a cada atualização (o script pula o que já está verificado); `launch` dele define `LARP_DATA_DIR`/`LARP_CACHE_DIR` na pasta da instalação (o `vodka-launcher.exe` também tem essas variáveis no binário, conferir na etapa 7 se ele mesmo já isola); Clancy atualiza por cima e a versão real vem do arquivo `VERSION` (o launcher dele se atualiza sozinho; a tela mostra quando difere). Decisões do usuário: das pastas antigas fica só a imediatamente anterior; ao desinstalar mantendo os saves, eles ficam em `backups\<projeto>\<data>\` e voltam sozinhos ao instalar de novo. Backup: copia os `dataPaths` de cada pasta (sem subpastas com "cache", `logs` e `crashdumps`), com `backup.json`, no máximo 10 por projeto. Atualizar e desinstalar são recusados com o jogo aberto (processo rodando de dentro da pasta). Scripts `.ps1` rodam por `-Command` (com `-File` uma lista como `D3D12,SDL3` chega como texto), sem janela, com log em `%LOCALAPPDATA%\LauncherVI\logs\`. Achado: o `get-runtimes.ps1` do VODKA quebra quando há dois `curl.exe` no PATH (ex.: Git\mingw64\bin), porque o `Get-Command` devolve uma lista; com o PATH normal do Windows funciona. Versão específica pela API: `installProject(id, variante, { tag })` (a tela de versões é da etapa 8). Testado no app empacotado com a API real: Clancy 1.6.1→1.6.2 (por cima, desinstalar com backup, reinstalar restaurando, desinstalar apagando), DropItLikeItsHot 1.2.4.2→1.2.4.3 (pasta nova, saves copiados, backup das duas pastas), VODKA 0.4.12→0.4.13 (runtimes baixados, `settings.ini` e saves mantidos, restauração), Delusion 8 GB 1.7.1→1.7.2 (fixer real, `options.ini` do usuário mantido), LarpCity NVIDIA 1.3.0→1.3.1-rc.3 (UPDATE.zip por cima) e 1.2.6-rc.2→1.3.1-rc.3 (FULL em pasta nova com o script do LarpCity trazendo saves, cache, controls e pasta do jogo).

### Etapa 7 — Configuração inicial e lançamento

- `configure.cmd` (LarpCity, Delusion) é interativo: na primeira versão, abrir num terminal visível, já com `-GameDir` quando o script aceitar; depois, avaliar gerar `settings.ini`/`options.ini` direto para pular o terminal.
- Botão **Jogar** por projeto, com escolha `series-s` / `series-x` quando houver:
  - LarpCity / Delusion: `series-s.cmd` ou `series-x.cmd`.
  - DropItLikeItsHot: `larp-launcher.exe`.
  - VODKA: `vodka-launcher.exe` (padrão) ou `vodka.exe run ... --execute --console <preset>` (modo direto).
  - Clancy: `Clancy Launcher.exe`.
- Acompanhar o processo (rodando ou encerrado, código de saída) e traduzir os códigos conhecidos dos READMEs (`-2005270523`, `-1073741819`, `-1073740791`, `-2147483645`) em mensagens com a correção sugerida.
- Ação "Ajuste NVIDIA (shader heap)": roda `larp.exe nv-profile --mb 2048|1024` elevado (UAC), com o valor definido pela VRAM; no Clancy, roda `nvidia-shader-heap.cmd` elevado.
- Atalho "Abrir pasta de logs" e "Gerar zip de logs" (`larp.exe zip-logs`).
- Pronto quando: os 5 iniciam o jogo pelo launcher e um código de erro conhecido mostra a mensagem certa.

### Etapa 8 — Interface

- Tela inicial: cards dos projetos (nome, versão instalada e mais nova, compatibilidade, botão Instalar / Atualizar / Jogar).
- Página do projeto: notas da release, seletor de variante e versão (incluindo pre-releases), links do repo e da comunidade, ações (reparar, abrir pasta, backup, desinstalar).
- Fila de downloads com progresso.
- Configurações: pasta do jogo, pasta de instalação, canal de pre-release, idioma (pt-BR e en), token do GitHub opcional.
- Pronto quando: todo o fluxo das etapas 3 a 7 roda pela interface, sem usar a linha de comando.

### Etapa 9 — Auto-update do launcher e publicação

- `electron-updater` com provider GitHub neste repo e checagem ao abrir.
- Workflow do GitHub Actions (`windows-latest`) que faz build e anexa o instalador à release quando sai uma tag `v*`.
- Assinatura de código: sem certificado o SmartScreen avisa. Decidir entre certificado (OV/EV ou Azure Trusted Signing) e documentar o aviso.
- Pronto quando: publicar a tag gera o instalador e uma versão instalada se atualiza sozinha.

### Etapa 10 — Testes e acabamento

- Testes unitários: catálogo, seleção de asset e variante, verificação de hash, proteção contra zip-slip.
- Teste ponta a ponta (Playwright para Electron) com releases simuladas (servidor local fazendo o papel da API).
- Teste manual numa VM Windows limpa: instalar o launcher, instalar os 5 projetos, jogar e desinstalar.
- README do LauncherVI com créditos e links para cada projeto (todos GPL-3.0) e aviso de que o launcher não distribui arquivos do jogo.
- Pronto quando: os testes passam no CI e a checagem na VM limpa termina sem erros.

---

## Decisões em aberto

- Assinar o instalador (custo do certificado) ou aceitar o aviso do SmartScreen.
- Linux/Proton: só o LarpCity tem build; fica para depois?
- Catálogo remoto (para adicionar forks sem lançar versão nova): entra na etapa 2 ou depois da 9?
- Aviso legal e créditos: falar com os autores dos projetos antes de divulgar o launcher.
