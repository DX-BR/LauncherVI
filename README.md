# LauncherVI

Launcher para Windows que instala, atualiza e inicia os projetos baseados no `larp`.
O plano completo está em [`docs/PLANO_LAUNCHER.md`](docs/PLANO_LAUNCHER.md).

## Desenvolvimento

Requer Node.js 22 ou mais novo.

```sh
npm install        # instala dependências e baixa o binário do Electron
npm run dev        # abre o app com recarga automática
npm run lint       # ESLint
npm run typecheck  # TypeScript (main/preload e renderer)
npm run format     # Prettier
```

## Gerar o instalador

```sh
npm run dist       # gera dist/LauncherVI-Setup-<versão>.exe
npm run dist:dir   # só a pasta dist/win-unpacked, sem instalador (mais rápido)
```

O instalador é NSIS, instala por usuário (sem pedir administrador) e deixa escolher a pasta.
Ainda não é assinado, então o Windows SmartScreen mostra um aviso ao executar.

## Estrutura

```
src/main/       processo principal (disco, rede, processos)
src/preload/    ponte segura: expõe window.launcher ao renderer
src/renderer/   interface em React
src/shared/     tipos e canais IPC usados pelos dois lados
```

O renderer roda com `sandbox`, `contextIsolation` e sem `nodeIntegration`: tudo que acessa o sistema passa pela API de `src/shared/api.ts`.
