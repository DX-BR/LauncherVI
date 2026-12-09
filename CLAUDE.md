<!-- orquestrador:inicio v1 -->

## Padrões do Orquestrador

Estas regras deixam o app Orquestrador Claude acompanhar o andamento do projeto. Siga-as ao criar ou atualizar planos.

### Planos

- Cada plano é um arquivo `docs/PLANO_<TEMA>.md` (tema em maiúsculas, sem espaços) com o título `# Plano: <assunto>`.
- Cada etapa é um título `### Etapa N — <título>` (N começa em 1). Subetapas: `#### N.M — <título>`.
- Ao concluir e testar uma etapa, acrescente ` — ✅ feita em DD/MM/AAAA` ao título dela.
- Feita só em parte: logo abaixo do título, `**Feito em DD/MM/AAAA (parte):** <o que ficou pronto>`. O ✅ só vai para o título quando terminar.
- O que ficar pendente numa etapa: `**Falta:** <itens>`. Item resolvido depois: risque com `~~...~~`. Sem pendências: `**Falta:** nada`.
- Num mesmo plano, use títulos de etapa ou caixas `- [ ]` / `- [x]`, não os dois.

### Commits

- Quando o trabalho for de um plano, comece a mensagem pelo tema e a etapa: `<Tema> etapa N: <o que mudou>`.

### Tarefas vindas do Orquestrador

- "Faça a etapa X de docs/PLANO_...": leia o plano inteiro antes, faça só aquela etapa e, ao terminar, marque-a como acima.

<!-- orquestrador:fim -->
