# Como contribuir

Obrigado pelo interesse! Issues e pull requests são bem-vindos, em português ou inglês.

## Antes de começar

- **Problema num jogo** (não abre, trava, gráficos, desempenho): vai para o repositório do projeto, não para cá.
  Os links estão na seção "Créditos" do [README](README.md#créditos).
- **Problema no launcher**: abra uma issue com o formulário de bug; o log ajuda muito.
- **Falha de segurança**: veja [`SECURITY.md`](SECURITY.md), não abra issue pública.
- Para mudanças grandes, abra uma issue antes para combinar o caminho.

## Ambiente

Requer Windows e Node.js 22 ou mais novo (o CI usa o 24).

```sh
npm install        # dependências e o binário do Electron
npm run dev        # abre o app com recarga automática
```

O app em modo dev usa as pastas reais (`%APPDATA%\LauncherVI` e `%LOCALAPPDATA%\LauncherVI`).
Para simular outro PC, veja `LAUNCHERVI_SIMULAR_HW` no README.

## O que o CI confere

Rode antes de mandar o pull request:

```sh
npm run lint
npm run format:check   # npm run format corrige
npm run typecheck
npm test               # unitários (Vitest)
npm run e2e            # ponta a ponta (Playwright no app Electron, com um servidor falso no lugar do GitHub)
```

O Prettier confere fim de linha LF. Se o Git converte para CRLF na sua máquina (`core.autocrlf=true`),
o `format:check` reclama só disso; use `npx prettier --check --end-of-line auto .` ou desligue a conversão.

## Pull requests

- Um assunto por pull request, com uma descrição do que muda e de como testou.
- Teste junto com o código: os unitários ficam ao lado do arquivo (`*.test.ts`).
- Textos da interface vão para `src/renderer/src/i18n/pt.ts` **e** `en.ts`.
- O renderer não acessa o sistema: tudo passa pela API de `src/shared/api.ts` e pelo preload.

## Adicionar ou alterar um projeto

Veja "Adicionar ou alterar um projeto" no [README](README.md#adicionar-ou-alterar-um-projeto). Só entram
projetos com releases públicas no GitHub, licença aberta e **sem arquivos do jogo**.

## Licença

Ao contribuir, você concorda que sua contribuição seja distribuída sob a [GPL-3.0-or-later](LICENSE).
