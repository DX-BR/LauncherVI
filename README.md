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
npm test           # testes (Vitest)
npm run format     # Prettier
```

As versões vêm da API de releases do GitHub, sem token: 60 consultas por hora.
As respostas ficam em cache por 5 minutos em `%LOCALAPPDATA%\LauncherVI\cache\github\`.
Para testar com mais folga, defina `LAUNCHERVI_GITHUB_TOKEN` com um token do GitHub (só leitura de repositórios públicos).

Os downloads vão para `%LOCALAPPDATA%\LauncherVI\downloads\<projeto>\<versão>\` (o arquivo fica como `.part` até terminar,
e um download pausado ou interrompido continua de onde parou). Antes de extrair, o launcher confere o SHA-256 publicado;
depois extrai para `%LOCALAPPDATA%\LauncherVI\apps\<projeto>\<versão>\` e apaga o zip.

Para ver como o launcher se comporta em outro PC, simule o hardware (vale para `npm run dev` e para o app empacotado):

```powershell
$env:LAUNCHERVI_SIMULAR_HW = '{"gpu":"AMD Radeon RX 7600","fabricante":"amd","vramGb":8,"avx2":true,"ramGb":16}'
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
catalog/        projects.json: os projetos que o launcher conhece
src/main/       processo principal (disco, rede, processos)
src/preload/    ponte segura: expõe window.launcher ao renderer
src/renderer/   interface em React
src/shared/     tipos, schema do catálogo e canais IPC usados pelos dois lados
```

## Adicionar ou alterar um projeto

Edite `catalog/projects.json`. O formato é validado pelo schema em `src/shared/catalog.ts`:
cada projeto tem `id`, `repo` (`dono/repositorio`), requisitos, o `adaptador` que sabe instalá-lo
e uma ou mais variantes, cada uma com a regex do nome do arquivo da release (`asset`).
Depois rode `npm test`: o teste `src/main/catalog.test.ts` confere as regex contra nomes reais
de arquivos das releases, então acrescente lá os nomes do projeto novo.

O renderer roda com `sandbox`, `contextIsolation` e sem `nodeIntegration`: tudo que acessa o sistema passa pela API de `src/shared/api.ts`.
