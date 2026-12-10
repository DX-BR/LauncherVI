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

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
