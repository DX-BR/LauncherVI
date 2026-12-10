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

## Publicar uma versão

1. Suba a versão em `package.json` (ex.: `npm version 0.1.2 --no-git-tag-version`) e faça o commit.
2. Crie e envie a tag com o mesmo número: `git tag v0.1.2 && git push origin main v0.1.2`.
3. O workflow `.github/workflows/release.yml` roda no `windows-latest`: confere que a tag bate com o `package.json`,
   roda typecheck, testes e build, gera o instalador e o publica na release da tag, com o `latest.yml` e o `.blockmap`.

O LauncherVI instalado procura versões novas ao abrir e a cada 6 horas (Configurações → Atualizações do LauncherVI),
baixa em segundo plano e instala ao reiniciar ou ao fechar o launcher. Só versões estáveis (releases sem "pre-release").
Enquanto o repositório for privado, o auto-update só funciona com um token do GitHub que tenha acesso a ele
(salvo nas Configurações ou na variável `LAUNCHERVI_GITHUB_TOKEN`); sem token, a tela mostra o motivo.
O log fica em `%LOCALAPPDATA%\LauncherVI\logs\atualizacao.log`.

### Instalador sem assinatura

O instalador ainda não é assinado (decisão de 10/12/2026: sem certificado por enquanto). Por isso o Windows SmartScreen
mostra "O Windows protegeu o computador" na primeira vez que alguém abre o `LauncherVI-Setup-<versão>.exe`.
Para instalar: **Mais informações → Executar assim mesmo**. As atualizações automáticas não passam pelo SmartScreen.
Para assinar no futuro, as opções são o Azure Trusted Signing (cerca de US$ 10/mês) ou um certificado OV/EV;
o ponto de entrada é o passo "Gerar e publicar o instalador" do workflow.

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
