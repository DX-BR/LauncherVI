<h1 align="center">
  <img src="docs/logo-horizontal.png" alt="LauncherVI" width="720">
</h1>

Launcher para Windows que instala, atualiza e inicia os projetos baseados no `larp`.

> **In English:** LauncherVI is a Windows launcher that installs, updates and starts the community
> projects built on `larp` (LarpCity, DropItLikeItsHot, VODKA, Vodka Continued,
> Clancy, Bandaid, LarpCity Neo, StivenLVDK, AURA, larp-more-better, GimzzyLarp, Kelvaroq, VIctory Bogdy,
> VIctory Suspect, Tequila, Mothercore, PINGA and Coroq).
> It downloads each project's public GitHub release, checks its SHA-256 and points it at the game folder you
> already have. It does not ship any game files. Download the installer from
> [Releases](https://github.com/DX-BR/LauncherVI/releases/latest); the app is available in Portuguese, English and Spanish.

## Telas / Screenshots

<p align="center">
  <img src="docs/prints/inicio.png" alt="Tela inicial com o projeto em destaque e os cards dos projetos" width="100%">
  <br><sub>Tela inicial · Home screen</sub>
</p>

<p align="center">
  <img src="docs/prints/projeto.png" alt="Página do LarpCity com a variante recomendada para a placa e as versões" width="100%">
  <br><sub>Página do projeto com a variante certa para a sua placa · Project page with the right variant for your GPU</sub>
</p>

<p align="center">
  <img src="docs/prints/lista.png" alt="Projetos no visual em lista, com a versão mais nova de cada um" width="100%">
  <br><sub>Visual em lista · List view</sub>
</p>

## Aviso / Disclaimer

O LauncherVI é um projeto de fãs, sem fins lucrativos e **sem nenhum vínculo com a Rockstar Games nem com a
Take-Two Interactive**. Ele **não distribui arquivos do jogo**: só baixa as releases públicas de cada projeto
abaixo, direto do GitHub de cada um, e aponta para a pasta do jogo que você já tem (a que tem o
`game_scarlett_master.exe` e os `.rpf`). Nenhum dos projetos traz arquivos do jogo. Você precisa ter o jogo.
Grand Theft Auto e Rockstar Games são marcas dos seus donos.

_LauncherVI is a non-profit fan project, **not affiliated with Rockstar Games or Take-Two Interactive**. It
**does not distribute any game files**: it only downloads each project's public release from its own GitHub
repository and points it at the game folder you already own. Grand Theft Auto and Rockstar Games are trademarks
of their respective owners._

## Como instalar

1. Baixe o `LauncherVI-Setup-<versão>.exe` da [última release](https://github.com/DX-BR/LauncherVI/releases/latest).
2. Abra o instalador. Como ele ainda não é assinado, o Windows SmartScreen pode mostrar
   "O Windows protegeu o computador": clique em **Mais informações → Executar assim mesmo**
   (ver [Instalador sem assinatura](#instalador-sem-assinatura)).
3. O instalador não pede administrador e deixa escolher a pasta. No launcher, abra **Configurações → Pasta do jogo**
   e escolha a pasta da sua cópia do jogo (a que tem o `game_scarlett_master.exe`).
4. Escolha um projeto, instale e clique em **Jogar**. O launcher se atualiza sozinho.

**Requisitos:** Windows 10 ou 11 de 64 bits e a pasta do jogo. Cada projeto tem as próprias exigências
(placa NVIDIA, AMD ou Intel Arc, processador com AVX2, memória de vídeo e RAM); o launcher detecta o seu PC
e mostra em cada projeto se ele é compatível.

Problemas com o **launcher** vão para as [issues deste repositório](https://github.com/DX-BR/LauncherVI/issues).
Problemas de um **projeto** (o jogo não abre, trava, gráficos) vão para o repositório dele, na tabela abaixo.
Falhas de segurança: veja [`SECURITY.md`](SECURITY.md).

## Servidores multiplayer

A página **Servidores** mostra os servidores públicos do [AmericasM](https://americasm.tech), um programa separado que faz o
multiplayer. **Entrar** abre o AmericasM já instalado no servidor escolhido, e ele inicia o jogo com as configurações dele.
O LauncherVI não traz nem baixa o AmericasM. A lista vem de `americasm.tech` e só é consultada com a página aberta.

## Créditos

O LauncherVI não tem código dos projetos: cada um é baixado da release publicada pelos próprios autores,
com o SHA-256 conferido. Todo o mérito do que roda o jogo é deles. Dúvidas e problemas de um projeto vão
para o repositório dele.

| Projeto          | Repositório                                                                               | Licença          |
| :--------------- | :---------------------------------------------------------------------------------------- | :--------------- |
| LarpCity         | [larpcity/larp](https://git.larpcity.xyz/larpcity/larp)                                   | GPL-3.0          |
| DropItLikeItsHot | [RicerBoy/DropItLikeItsHot](https://github.com/RicerBoy/DropItLikeItsHot)                 | GPL-3.0          |
| VODKA            | [gtahub/gtahub--vodka](https://git.gtahub.st/gtahub/gtahub--vodka)                        | GPL-3.0          |
| Vodka Continued  | [ClemEsBot1/vodka-continued](https://git.gtahub.st/ClemEsBot1/vodka-continued)            | GPL-3.0-or-later |
| Clancy           | [ka1qux/clancy-larp](https://github.com/ka1qux/clancy-larp)                               | GPL-3.0          |
| Bandaid          | [dasidk/bandaid](https://github.com/dasidk/bandaid)                                       | GPL-3.0          |
| LarpCity Neo     | [larpcity/larpcity-neo](https://git.larpcity.xyz/larpcity/larpcity-neo)                   | GPL-3.0-or-later |
| StivenLVDK       | [StivenLVDK/StivenLVDK](https://git.gtahub.st/StivenLVDK/StivenLVDK)                      | GPL-3.0          |
| AURA             | [nogueiraaaabb/aura](https://github.com/nogueiraaaabb/aura)                               | GPL-3.0-or-later |
| larp-more-better | [larp-more-better/larp-more-better](https://github.com/larp-more-better/larp-more-better) | GPL-3.0          |
| GimzzyLarp       | [gimzzy/GimzzyLarp](https://git.gtahub.st/gimzzy/GimzzyLarp)                              | GPL-3.0-or-later |
| Kelvaroq         | [fablinoo/kelvaroq](https://github.com/fablinoo/kelvaroq)                                 | GPL-3.0          |
| VIctory Bogdy    | [victory-bogdy/victory-bogdy](https://git.victorybogdy.com/victory-bogdy/victory-bogdy)   | GPL-3.0          |
| VIctory Suspect  | [DKSus17/Suspect](https://github.com/DKSus17/Suspect)                                     | GPL-3.0-or-later |
| Tequila          | [recompdev/tequila](https://github.com/recompdev/tequila)                                 | GPL-3.0          |
| Mothercore       | [motherforge/mothercore](https://github.com/motherforge/mothercore)                       | GPL-3.0          |
| PINGA            | [coquinho93/pinga](https://git.gtahub.st/coquinho93/pinga)                                | GPL-3.0-or-later |
| Coroq            | [InternalEXE/coroq](https://git.gtahub.st/InternalEXE/coroq)                              | GPL-3.0-or-later |

Todos, exceto o Kelvaroq, o Coroq, o VIctory Bogdy e o Mothercore (motores próprios), derivam do `larp`, a camada de compatibilidade Xbox Series → Windows D3D12. As fotos das capas têm
os créditos em [`src/renderer/src/assets/fotos/CREDITOS.md`](src/renderer/src/assets/fotos/CREDITOS.md).
O LauncherVI também é GPL-3.0-or-later.

## Onde ficam os arquivos

| Pasta                                          | O que guarda                                                                                                                                                                |
| :--------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `%LOCALAPPDATA%\LauncherVI\apps\<projeto>\`    | Instalações (uma subpasta por versão; a versão anterior fica como volta). A pasta de instalação pode ser trocada nas Configurações.                                         |
| `<instalação>\cache\`                          | Cache de shaders e pipelines de LarpCity, LarpCity Neo, DropItLikeItsHot, Clancy e StivenLVDK (que tem um por núcleo, como `cache-amd\`). Sai junto com a instalação.       |
| `%LOCALAPPDATA%\LauncherVI\dados\bandaid\`     | Saves (`data\`) e cache (`cache\`) do Bandaid, que não aceita pasta dentro da instalação.                                                                                   |
| `%APPDATA%\app.skuza.vodka\`                   | Saves, cache e configuração do VODKA e do Vodka Continued (os dois usam a mesma pasta, também com uma instalação fora do LauncherVI).                                       |
| `%APPDATA%\app.tequila.launcher\`              | O mesmo para o Tequila, que usa o launcher dele com uma pasta própria.                                                                                                      |
| `%LOCALAPPDATA%\Suspect\`                      | Saves e configuração (`data\`), cache (`suspect-cache-2\`) e logs do VIctory Suspect, na mesma pasta do launcher dele (`VIctorySuspect\` para quem já jogava antes da 3.0). |
| `%LOCALAPPDATA%\PINGA\`                        | Saves e configuração do PINGA (`data\`), na mesma pasta do launcher dele. O cache e os logs ficam na instalação.                                                            |
| `%LOCALAPPDATA%\Coroq\`                        | Saves (`data\`), cache e mods do Coroq; as configurações e os logs dele ficam em `%APPDATA%\Coroq\`. No modo portátil, tudo vai para a instalação.                          |
| `%LOCALAPPDATA%\LauncherVI\backups\<projeto>\` | Backups dos saves (os 10 mais novos de cada projeto), feitos antes de atualizar, reparar, trocar de versão, apagar a versão anterior e desinstalar.                         |
| `%LOCALAPPDATA%\LauncherVI\downloads\`         | Downloads em andamento (`.part`). O zip sai depois de instalado.                                                                                                            |
| `%LOCALAPPDATA%\LauncherVI\cache\`             | Respostas da API do GitHub e do espelho, para abrir rápido e funcionar sem internet.                                                                                        |
| `%LOCALAPPDATA%\LauncherVI\logs\`              | Log do launcher, das atualizações e de cada partida.                                                                                                                        |
| `%APPDATA%\LauncherVI\preferencias.json`       | Preferências (pasta do jogo, idioma, último console de cada projeto...).                                                                                                    |

O espaço de cada item aparece em **Configurações → Armazenamento**, que também limpa o cache de um projeto,
apaga a versão anterior guardada (com backup dos saves dela antes) e apaga downloads abandonados. A página de
cada projeto tem a seção **Cache e espaço**, com cada pasta de cache. Limpar o cache apaga só o conteúdo
(a pasta fica), nunca os saves, e é recusado com o jogo aberto; a próxima partida demora mais para abrir,
porque os shaders são recompilados. Ao desinstalar, o cache fora da instalação (Bandaid, VODKA, Vodka Continued e Tequila) sai
junto se a caixa ficar marcada; os três últimos ficam quando outra instalação ainda usa a mesma pasta.

## Desenvolvimento

Requer Node.js 22 ou mais novo. Para contribuir, veja [`CONTRIBUTING.md`](CONTRIBUTING.md).

```sh
npm install        # instala dependências e baixa o binário do Electron
npm run dev        # abre o app com recarga automática
npm run lint       # ESLint
npm run typecheck  # TypeScript (main/preload e renderer)
npm test           # testes unitários (Vitest)
npm run e2e        # build + testes ponta a ponta (Playwright no app Electron)
npm run format     # Prettier
```

As versões vêm da API de releases do GitHub, sem token: 60 consultas por hora.
As respostas ficam em cache por 5 minutos em `%LOCALAPPDATA%\LauncherVI\cache\github\`.
Só para desenvolvimento e CI, a variável `LAUNCHERVI_GITHUB_TOKEN` com um token do GitHub (sem nenhuma permissão)
sobe esse limite; o app não tem opção de token para o usuário.

Os downloads vão para `%LOCALAPPDATA%\LauncherVI\downloads\<projeto>\<versão>\` (o arquivo fica como `.part` até terminar,
e um download pausado ou interrompido continua de onde parou). Antes de extrair, o launcher confere o SHA-256 publicado;
depois extrai para `%LOCALAPPDATA%\LauncherVI\apps\<projeto>\<versão>\` e apaga o zip.

Para ver como o launcher se comporta em outro PC, simule o hardware (vale para `npm run dev` e para o app empacotado):

```powershell
$env:LAUNCHERVI_SIMULAR_HW = '{"gpu":"AMD Radeon RX 7600","fabricante":"amd","vramGb":8,"avx2":true,"ramGb":16}'
```

## Testes

- **Unitários** (`npm test`, `src/**/*.test.ts`): catálogo (regex contra nomes reais de assets), escolha de
  release, variante e compatibilidade, hashes, download com Range e tentativas, extração (zip-slip, CRC,
  zip truncado), adaptadores, instalação, backups e diagnóstico dos códigos de saída.
- **Ponta a ponta** (`npm run e2e`, `e2e/`): abre o app de verdade pelo Playwright, com pastas temporárias
  (não encosta no `%APPDATA%`/`%LOCALAPPDATA%` reais) e um servidor local (`e2e/servidor-falso.ts`) no
  lugar do GitHub. Fora do app empacotado, `LAUNCHERVI_E2E_SERVIDOR=http://127.0.0.1:<porta>` manda as
  consultas ao GitHub e ao espelho para esse servidor. Cobre: lista dos projetos, instalar → atualizar →
  desinstalar mantendo saves, pacote com SHA-256 errado recusado, Jogar com código de erro traduzido e a
  lista de servidores do AmericasM (sem abrir o AmericasM).
- **CI** (`.github/workflows/ci.yml`, push e PR na `main`): lint, formatação, typecheck, unitários e
  ponta a ponta; depois, num runner limpo, gera o instalador, instala em silêncio, abre o launcher
  instalado, instala e desinstala o Clancy pela API real (`e2e/instalado.spec.ts`) e desinstala o
  launcher conferindo que não sobra pasta, atalho nem registro.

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

## Licença

O LauncherVI é software livre sob a [GPL-3.0-or-later](LICENSE). Cada projeto baixado tem a própria licença
(ver [Créditos](#créditos)); as fotos das capas seguem a Licença Unsplash.
