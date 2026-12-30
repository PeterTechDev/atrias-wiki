# Agent workflow

## Waiting for work

Use the completion signal for the task you started. Do independent work first.
When blocked, wait on the existing task with a deadline. Keep cancellation and
user messages responsive. Never send the task again just to check progress.

- **Codex agents.** For authorized delegations, track outstanding agent IDs.
  Use `collaboration.wait_agent` when available. Read the message on wake,
  distinguish progress from completion, and wait only for outstanding results.
  On timeout, inspect status before deciding whether to keep waiting.
- **CLI agents.** Keep the process handle for a blocking request such as
  `maestri ask`. If `exec_command` returns a session ID, use `write_stdin`
  with that ID, empty input and a bounded wait. Continue on the same session
  while it is running. Avoid a fixed sleep followed by a separate status check.
  On exit, inspect the result and verify the requested change or answer.
  If the CLI only acknowledges dispatch, use its completion notification or
  check the job status before treating it as done.
- **Interactive sessions.** Preserve blocking event listeners such as
  Impeccable live-poll. Handle events immediately and follow the session's
  timeout and exit instructions. Do not insert delays between listens.
- **Deployments.** For Vercel commit status, run
  `node scripts/wait-for-vercel.mjs <commit>` with the pushed SHA.
  For certificate or page readiness, verify the target HTTPS endpoint
  separately. In browser checks, wait for the expected UI state or event.

When no completion event is available, check the condition immediately and
retry only while pending, with bounded backoff and a deadline. Respect rate
limits. Report a timeout as unresolved and surface terminal failures promptly.

<!-- atrias:inicio -->
## Centro de Átrias

O centro (`C:\Users\Peter\Documents\Projects\contos-de-atrias`) é a fonte da verdade sobre a lore de Átrias.

### Como pesquisar

```
pwsh -NoProfile -File C:\Users\Peter\Documents\Projects\contos-de-atrias\motor\atrias.ps1 ask "sua pergunta"
```

- `-Campaign <nome>` escolhe a campanha. O padrão é `improvaveis`.
- `-Local` pula o Jev. Use em material reservado ou secreto.
- Cada `ask` sem `-Local` envia a pergunta e os trechos candidatos a uma API externa paga (Jev).
- Não chame `ask` em laço. Uma pergunta boa vale mais que dez.
- `Modo reduzido` quer dizer índice fora, busca com falha ou nome de campanha inválido. A resposta é só busca textual e não cobre PDF nem DOCX.
- Os nomes de campanha estão em `C:\Users\Peter\Documents\Projects\contos-de-atrias\docs\como-usar.md`.

Pesquise antes de ler arquivos. Nunca abra um PDF ou DOCX direto.
As versões em Markdown dos documentos ainda não existem. Por enquanto, a pesquisa é o caminho.

### Regra de cânone

- Lore do mundo e preparação do mestre: vale o Drive, na versão mais recente pertinente à fase da campanha.
- Registro de sessão escrito primeiro na wiki: vale a wiki como fonte primária, com autor e voz anotados.
- Texto em voz de personagem (Thaveus, Idris) é apresentação. Entra na ficha como "versão de", separado dos fatos.
- Choque entre fontes, ou afirmação da wiki sem apoio no Drive, vira pendência. Nada é sobrescrito automaticamente. Cópias e versões antigas não contam como confirmação independente.

### Divergências

Registre em `C:\Users\Peter\Documents\Projects\contos-de-atrias\canone\PENDENCIAS.md`. Não decida sozinho.
O cânone do centro é proposto pelo agente e aprovado pelo Peter.
<!-- atrias:fim -->
