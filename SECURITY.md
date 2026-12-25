# Segurança / Security

## Como reportar uma falha

**Não abra uma issue pública para falhas de segurança.** Use o formulário privado do GitHub:
aba **Security → Report a vulnerability** deste repositório
([link direto](https://github.com/DX-BR/LauncherVI/security/advisories/new)).

Conte o que encontrou, como reproduzir e qual versão do LauncherVI você usa. A resposta vem pelo próprio
aviso no GitHub. Depois de corrigida, a falha é publicada junto com a versão que a resolve.

_Please do not open public issues for security problems. Use **Security → Report a vulnerability** on this
repository instead. Reports in English are welcome._

## O que é do LauncherVI

- O próprio launcher: download e conferência do SHA-256 dos pacotes, extração dos zips, a ponte entre a
  interface e o sistema (`src/preload`, `src/shared/api.ts`), o auto-update e o instalador.
- O catálogo em `catalog/projects.json` (de onde vem cada projeto e como cada pacote é reconhecido).

Falhas **dentro de um projeto** (LarpCity, Delusion, DropItLikeItsHot, VODKA, Vodka Continued, Clancy,
Bandaid, LarpCity Neo) vão para o repositório do projeto. Os links estão na seção "Créditos" do [README](README.md#créditos).

## Versões com suporte

Só a versão mais nova recebe correções. O launcher instalado se atualiza sozinho
(Configurações → Atualizações do LauncherVI).
