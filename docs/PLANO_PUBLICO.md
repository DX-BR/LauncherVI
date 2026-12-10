# Plano: tornar o repositório do LauncherVI público

Abrir o `DX-BR/LauncherVI` para o público, com licença, documentação para quem usa e para quem contribui,
e o auto-update funcionando sem token.

## Análise (10/12/2026)

- **Segredos:** nenhum no código nem no histórico (só exemplos de formato `ghp_…`/`github_pat_…` e `secrets.GITHUB_TOKEN` nos workflows).
- **Dados pessoais:** nenhum. Os 33 commits usam o e-mail noreply do GitHub; caminhos `D:\Jogo` só nos testes.
- **`.gitignore`:** já tira `warpclaude.bat`, `.claude/`, `graphify-out/`, `dist/`, `out/` e `*.tsbuildinfo`.
- **Workflows:** CI com `contents: read`; release só em tag `v*`. Seguros num repo público.
- **Falta:** arquivo `LICENSE` (o GitHub mostra "sem licença"), README sem a seção para quem só quer instalar,
  trecho do README e mensagem do auto-update que falam em repositório privado.

## Decisões do usuário (10/12/2026)

- `docs/logos/` (9 rascunhos, ~10 MB): **sai do repositório e fica na máquina** (vai para o `.gitignore`). O histórico não é reescrito.
- `CLAUDE.md`: **sai do repositório e fica na máquina** (vai para o `.gitignore`).
- README: **em português, com um resumo em inglês** no topo.
- Aviso legal: **seção própria**, em PT e EN (projeto de fãs, sem vínculo com Rockstar Games/Take-Two, é preciso ter o jogo, nenhum arquivo do jogo é distribuído).
- Extras: **configuração do GitHub, `SECURITY.md`, modelos de issue e `CONTRIBUTING.md`**.
- Depois de abrir: **lançar a 0.1.4** e testar o auto-update sem token a partir da 0.1.3 instalada.
- Mudar a visibilidade do repositório para público: **feito pelo usuário** no GitHub.
- Token do GitHub: **sai do app** (campo nas Configurações, token salvo cifrado e token no auto-update), porque com o repositório público não é mais preciso. Fica só a variável `LAUNCHERVI_GITHUB_TOKEN` para desenvolvimento e CI.

### Etapa 1 — Licença e limpeza do repositório — ✅ feita em 10/12/2026

- Criar `LICENSE` com o texto integral da GPL-3.0 (o `package.json` já diz `GPL-3.0-or-later`).
- `git rm -r --cached docs/logos CLAUDE.md` e acrescentar `docs/logos/` e `CLAUDE.md` ao `.gitignore`; conferir que os arquivos continuam no disco.
- Conferir que nada no repositório aponta para `docs/logos/` nem para o `CLAUDE.md`.

**Falta:** nada. Notas: o `LICENSE` veio da API de licenças do GitHub (`gh api licenses/gpl-3.0`), texto integral da GPL-3.0. Os 9 PNGs e o `CLAUDE.md` continuam no disco; nada no código apontava para eles (só o `.prettierignore` cita o `CLAUDE.md`, inofensivo). O `npm run format:check` local acusa 18 arquivos só por CRLF da cópia de trabalho (`core.autocrlf=true`); com `--end-of-line auto` passa, e o CI confere em LF.

### Etapa 2 — Auto-update sem repositório privado e sem token do GitHub — ✅ feita em 10/12/2026

- `src/main/atualizador.ts`: mensagens de 404 e 403 sem falar em repositório privado nem em token ("Nenhuma versão do LauncherVI foi encontrada no GitHub.").
- Tirar o token do app (decisão do usuário): seção "Token do GitHub" das Configurações, token salvo cifrado nas preferências, canal IPC `setGithubToken`, `verificarToken` do cliente e o token do auto-update.
- Manter a variável `LAUNCHERVI_GITHUB_TOKEN` só no cliente da API, para desenvolvimento e para o CI (`maquina-limpa`, que divide o limite de 60 consultas/h com outros no runner).
- `npm run lint`, `typecheck`, `test` e `e2e`.

**Falta:** nada. Notas: removidos `definirToken` (atualizador e cliente), `verificarToken`, `tokenCifrado`/`definirTokenCifrado` e o campo `tokenGithub` das preferências, `temToken`/`tokenDaVariavel`/`ResultadoToken` de `src/shared/configuracoes.ts`, `setGithubToken` da API e do preload, o componente `TokenGithub`, as chaves `config.token*`/`config.salvarToken`/`config.verificando`/`config.removerToken` do i18n e o CSS `.linha-token`. O auto-update usa `setFeedURL({ provider: 'github', owner, repo })` sem token. Quem tinha token salvo não perde nada: o schema das preferências (`z.object`) descarta a chave antiga e ela some do `preferencias.json` no próximo salvamento. Lint com os mesmos 8 avisos de antes (`react-refresh`), typecheck ok, 254 testes unitários e 4 e2e passando (o `instalado.spec.ts` só roda no CI).

### Etapa 3 — README para o público — ✅ feita em 10/12/2026

- Resumo curto em inglês no topo (o que é, como instalar, link para Releases).
- Seção **Aviso / Disclaimer** em PT e EN.
- Seção **Como instalar** para quem só quer usar: baixar `LauncherVI-Setup-<versão>.exe` em Releases, aviso do SmartScreen, requisitos (Windows x64, ter o jogo).
- Tirar o parágrafo "Enquanto o repositório for privado…"; a variável `LAUNCHERVI_GITHUB_TOKEN` aparece só na parte de desenvolvimento.
- Links para `CONTRIBUTING.md`, `SECURITY.md` e `LICENSE`.

**Falta:** nada. Notas: topo novo com resumo em inglês, "Aviso / Disclaimer" em PT e EN (sem vínculo com Rockstar Games/Take-Two, sem arquivos do jogo, é preciso ter o jogo) e "Como instalar" (Releases, SmartScreen, pasta do jogo em Configurações → Pasta do jogo, requisitos, onde reportar problemas). O link para o `docs/PLANO_LAUNCHER.md` foi para "Desenvolvimento", junto do link para o `CONTRIBUTING.md`. O trecho do repositório privado saiu; a `LAUNCHERVI_GITHUB_TOKEN` ficou descrita só como recurso de desenvolvimento e CI. Seção "Licença" no fim. Os links para `CONTRIBUTING.md` e `SECURITY.md` ficam quebrados até a etapa 4.

### Etapa 4 — Arquivos da comunidade — ✅ feita em 10/12/2026

- `SECURITY.md`: reportar falhas pelo "Report a vulnerability" do GitHub (private vulnerability reporting), sem e-mail; o que é do launcher e o que vai para o repositório de cada projeto.
- `CONTRIBUTING.md`: como rodar (`npm install`, `npm run dev`), testes e formatação que o CI confere, commits pequenos, como adicionar um projeto ao catálogo; problemas dos jogos vão para o repositório de cada projeto.
- `.github/ISSUE_TEMPLATE/`: formulário de bug (versão do launcher, projeto e versão, GPU, Windows, trecho do log de `%LOCALAPPDATA%\LauncherVI\logs\`), formulário de sugestão e `config.yml` com links para os repositórios dos projetos.
- `npm run format:check` (o Prettier também confere `.md` e `.yml`).

**Falta:** nada. Notas: `SECURITY.md` (PT com resumo em EN) manda para o formulário privado `security/advisories/new`, que só funciona depois de ligar o private vulnerability reporting na etapa 5. `CONTRIBUTING.md` cobre ambiente, o que o CI confere (com a dica do CRLF), regras de PR (teste junto, textos em `pt.ts` e `en.ts`, renderer só pela API) e o critério para entrar no catálogo. Modelos: `bug.yml` (versão do launcher, projeto, versão/variante, o que aconteceu, PC de Configurações → Seu PC e log de `%LOCALAPPDATA%\LauncherVI\logs\`, com aviso de que o caminho mostra o nome de usuário do Windows), `sugestao.yml` (rótulo `enhancement`, que já existe por padrão) e `config.yml` sem issue em branco e com links para segurança e para as issues dos 7 projetos (todos com issues abertas, conferido pela API).

### Etapa 5 — Abrir o repositório e configurar o GitHub — ✅ feita em 10/12/2026

- Usuário: Settings → General → Change visibility → Public.
- Descrição e tópicos (`gh repo edit`): ex. "Launcher para Windows que instala, atualiza e inicia os projetos baseados no larp" e tópicos `launcher`, `electron`, `windows`, `larp`.
- Ligar Secret scanning, push protection, Dependabot alerts e private vulnerability reporting.
- Proteger a `main` (exigir o CI verde; sem force push).
- Actions: exigir aprovação para workflows de PRs de forks.
- Conferir que o GitHub reconhece a licença GPL-3.0.

**Falta:** nada. Notas: o usuário autorizou e a visibilidade foi trocada pelo `gh repo edit --visibility public` (depois do push dos commits das etapas 3 e 4 e do logo). Descrição em PT/EN, tópicos `launcher`, `electron`, `windows`, `larp`, `game-launcher`, `typescript`, `react` e apagar branch depois do merge. Pela API: secret scanning e push protection, alertas do Dependabot, private vulnerability reporting (o link do `SECURITY.md` funciona), aprovação de workflows para todos os colaboradores de fora e proteção da `main` (checks `testes` e `maquina-limpa` obrigatórios, sem force push nem apagar, `enforce_admins` desligado para o dono continuar enviando direto). O GitHub reconhece a licença como GPL-3.0; o logo e o `latest.yml` da última release abrem sem login. Perfil da comunidade em 71%: faltam código de conduta e modelo de PR (opcionais, fora do plano); o perfil não conta os formulários `.yml` como modelo de issue. Logo horizontal (`docs/logo-horizontal.png`) gerado com o Codex CLI e posto no topo do README, fora do plano original.

### Etapa 6 — Versão 0.1.4 e teste do auto-update sem token — ✅ feita em 10/12/2026

- Subir a versão para 0.1.0, commit e tag `v0.1.0`; acompanhar o workflow de release.
- Na 0.1.3 instalada nesta máquina, **sem token** nas Configurações: "Procurar agora" deve achar a v0.1.0, baixar e instalar ao reiniciar, com `preferencias.json` e `state.json` intactos.
- Riscar em `docs/PLANO_LAUNCHER.md` a pendência "Tornar público o repo do LauncherVI".
- Depois do teste (decisão do usuário, 10/12/2026): apagar do GitHub as releases v0.1.1, v0.1.2 e v0.1.3 **e as tags delas** (no GitHub e na máquina). Fica só a v0.1.4.
- remove versoes antigas a primeira versao inicia agora do projeto publico
**Falta:** nada. Notas: commit `954f31e` com a 0.1.4 e tag `v0.1.4`; o workflow de release publicou `latest.yml`, `LauncherVI-Setup-0.1.4.exe` e o `.blockmap`, e o `latest.yml` abre sem login. Teste na 0.1.3 instalada, sem `tokenGithub` nas preferências e sem a variável: achou a 0.1.4 cerca de 1 s depois de procurar. O download diferencial falhou no SHA-512 (o instalador da 0.1.3 em cache não batia com o `.blockmap` dela) e o electron-updater caiu sozinho no download completo, que passou. "Reiniciar e atualizar" (clicado pelo usuário) instalou em silêncio e reabriu: executável e registro em 0.1.4, nova verificação sem versão mais nova, `preferencias.json` (com a pasta do jogo) e `state.json` intactos. Depois, as releases v0.1.1, v0.1.2 e v0.1.3 e as tags delas saíram do GitHub (`gh release delete --cleanup-tag`); só fica a v0.1.4. Sem as releases antigas, quem ainda tiver uma versão anterior instalada baixa a 0.1.4 inteira (o diferencial precisa do `.blockmap` da versão instalada). Pendência riscada no `docs/PLANO_LAUNCHER.md`.
