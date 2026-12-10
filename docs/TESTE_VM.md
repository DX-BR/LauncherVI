# Teste manual numa VM Windows limpa

Complementa o CI (`.github/workflows/ci.yml`), que já instala o launcher num Windows limpo, instala e
desinstala um projeto pela API real e desinstala o launcher. O que só dá para ver com o jogo e uma GPU
de verdade fica neste roteiro. Anote a data, a versão do LauncherVI e a GPU no fim.

## Preparar

1. VM com Windows 11 recém-instalado (Hyper-V, VMware ou Windows Sandbox) ou um usuário novo do Windows.
   Para jogar, a VM precisa da GPU (passagem de GPU); sem isso, faça até o passo 4 de "Projetos" e jogue
   num PC de verdade com um usuário novo.
2. Copie a pasta do jogo (com `game_scarlett_master.exe`, os `.rpf` e `data\ttdb\graphics\ttdb_graphics.ttpf`).
3. Baixe o `LauncherVI-Setup-<versão>.exe` da release mais nova.

## Launcher

- [ ] O SmartScreen avisa ("O Windows protegeu o computador"); **Mais informações → Executar assim mesmo** instala.
- [ ] O instalador não pede administrador, deixa escolher a pasta e cria os atalhos (área de trabalho e menu Iniciar).
- [ ] O app abre na tela de projetos com os 7 cartões e a versão mais nova de cada um (sem token).
- [ ] Configurações → PC mostra a GPU, a VRAM e o AVX2 certos; os selos de compatibilidade batem com a placa.
- [ ] Configurações → Pasta do jogo: uma pasta sem o executável é recusada; a pasta certa é aceita.

## Projetos (repita para os 7)

1. [ ] **Instalar** pelo cartão: o download aparece na tela Downloads com progresso, o hash é conferido e o cartão vira "Jogar".
2. [ ] Delusion: **Configurar** abre o terminal do `configure.cmd`; depois disso o Jogar libera.
3. [ ] **Jogar** abre o jogo (ou o launcher do projeto, que já vem com a pasta do jogo preenchida); a sessão aparece como "Rodando" e, ao fechar o jogo, "encerrado".
4. [ ] **Atualizar** (escolha uma versão anterior em Versões e depois volte para a mais nova): os saves continuam lá.
5. [ ] **Desinstalar** mantendo os saves: a pasta some e o backup fica em `%LOCALAPPDATA%\LauncherVI\backups\<projeto>\`.
6. [ ] Instalar de novo: os saves voltam sozinhos.
7. [ ] LarpCity Neo com o LarpCity instalado: a caixa "Copiar saves… do LarpCity" vem marcada e a cópia funciona.

## Desinstalar o launcher

- [ ] Painel de Controle → Programas (ou Configurações → Aplicativos) → LauncherVI → Desinstalar.
- [ ] Some a pasta do programa (`%LOCALAPPDATA%\Programs\LauncherVI`), os atalhos e a entrada em Aplicativos.
- [ ] Ficam de propósito `%APPDATA%\LauncherVI` (configurações) e `%LOCALAPPDATA%\LauncherVI` (jogos instalados, saves e backups).

## Resultado

| Data | Versão do LauncherVI | Windows | GPU | Projetos que passaram | Problemas |
| :--- | :------------------- | :------ | :-- | :-------------------- | :-------- |
|      |                      |         |     |                       |           |
