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
