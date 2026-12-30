# Jev in Átrias — handoff for another LLM

**Start here.** Átrias uses TypeSafe's hosted Jev model to rank evidence for Thaveus and flag changes from Google Drive for editorial review. PostgreSQL stores the searchable archive. Local multilingual E5 generates embeddings. Jev receives selected text over HTTPS and returns probabilities. The application decides what to show or queue. Publication is a separate action.

**Browser profile.** Use only **Peter – Personal** for Átrias. The weekly Codex task and the Drive scanner select this exact name. Confirm it before opening a task. If it is unavailable, stop and notify Peter. Never use the browser default or an NDG profile as a fallback.

## Installation and configuration

There are two separate pieces.

1. **Agent skill.** The installed TypeSafe guide is at `%USERPROFILE%\.agents\skills\typesafe-ai\SKILL.md`. The local skill registry records [typesafe-ai/skills](https://github.com/typesafe-ai/skills) as the source. To install it on another Codex machine, run the command below and select Codex. This installs guidance for the agent.
2. **Runtime.** The project calls `POST https://api.typesafe.ai/v1/systemone` with Node's built-in `fetch` and a server-side bearer token. The inspected code specifies `jev-1.16.0`. No local Jev weights or standalone Jev service are required. The request contains a model, state and named questions of type `noul`. Each answer is a probability between 0 and 1.

```powershell
npx skills add typesafe-ai/skills --skill typesafe-ai
```

The local reviewer uses `%LOCALAPPDATA%\Atrias\thaveus.env`. The installed adapter prefers process variables when a key is supplied. The Wiki server reads its own process environment. Set `ATRIAS_JEV_ENABLED=1` and provide `TYPESAFE_API_KEY` through the appropriate secret store. Having a key in the local file does not configure a deployed server.

Check for the enable flag and a nonempty key without printing either value. Key validity, credits, production configuration and zero data retention were not verified. Treat any submitted content as externally processed.

## Where to look on Peter's Windows machine

| Location | Purpose |
| --- | --- |
| `%USERPROFILE%\Documents\Sideprojects\atrias-wiki` | Working directory used by the scheduled Drive monitor. Paths below are relative to this directory unless specified. |
| `scripts\acervo\drive-sync.ps1` | Entry point for incremental sync and review. |
| `scripts\acervo\drive-review.cjs` | Builds evidence sets, asks questions and classifies changes. |
| `%USERPROFILE%\Documents\ChatGPT\Wiki Atrias Project\atrias-wiki` | Separate local E5 checkout used by the installed monitor. See `scripts\acervo.ps1` and `.atrias-cache\`. |
| `%USERPROFILE%\Documents\Projects\contos-de-atrias\acervo` | Default private Drive mirror and `inventario.csv`. |
| `content-inbox\revisao\drive\` | Private sync state. Check `last.json`, `pending.json` if present, `batches\<run>\propostas.json`, `revisao.md`, `parecer.md` and `proximo-deploy.md`. |
| `%USERPROFILE%\.codex\automations\<automation-id>\automation.toml` | Local Codex task named **Revisar alterações do Drive de Átrias**. Active Mondays at 09:00 local time when inspected. Cloning Git does not recreate the schedule. |

### The installed monitor differs from the repository

At the time of review, the Sideprojects checkout was behind `origin/main` and contained local work. Compare files before updating it. Preserve its private state and local edits. Avoid a hard reset or a second monitor against the same mirror.

| Component | Installed monitor | [Repository snapshot f6905a3](https://github.com/PeterTechDev/atrias-wiki/tree/f6905a3284bf99b6a4ae53ded2141cb24be61b04/scripts/acervo) |
| --- | --- | --- |
| Jev adapter | `scripts/acervo/coverage-run.cjs` exports `evaluate`. The reviewer also imports `coverage.cjs`. | `scripts/acervo/drive-jev.cjs` |
| Request cache under `content-inbox/revisao/` | `coverage/cache.jsonl` | `atlas/scores.jsonl` and `atlas/requests/` |
| E5 refresh | Separate checkout listed above | Bundled `scripts/acervo/e5/refresh.cjs` |
| Privacy question | Flags real personal information, credentials and private communications. Fictional secrets need separate review. | Also asks about spoilers, twists and GM instructions. |

The [restoration guide](https://github.com/PeterTechDev/atrias-wiki/blob/main/scripts/acervo/DRIVE.md) covers the repository version, including the ignored `config.local.json`, private inventory, PostgreSQL, OCR and model assets. The portable scripts were introduced in [95ee56c](https://github.com/PeterTechDev/atrias-wiki/commit/95ee56c). The two adapters use different cache keys and spending limits. Switching implementations may cause repeated billable calls.

## How Thaveus uses Jev

1. The [archive route](https://github.com/PeterTechDev/atrias-wiki/blob/main/src/app/api/wiki/thaveus/archive/route.ts) checks GM permissions and validates the campaign and question. It attempts to generate a query vector using the local E5 setup configured by `ATRIAS_E5_ROOT`.
2. [knowledgeSearch.ts](https://github.com/PeterTechDev/atrias-wiki/blob/main/src/lib/knowledgeSearch.ts) retrieves candidate passages from `knowledge_chunks` within the allowed scope. It can use text search and vector similarity.
3. [knowledgeJev.ts](https://github.com/PeterTechDev/atrias-wiki/blob/main/src/lib/knowledgeJev.ts) scores up to eight passages per ranking call for direct relevance to the question. When needed it also asks whether a passage narrates a session that already happened. Relevance is cached in memory by scope, query and chunk identity. Narrative classification can be stored in chunk metadata.
4. The server sorts by relevance and applies its own evidence checks. It warns when a comparison has only one source. Disabled Jev or empty results use local mode. An API error, invalid response or 6.5-second timeout returns the original local ranking in fallback mode.

## How the weekly Drive review works

The monitor reads Drive, compares metadata and SHA-256 hashes, preserves prior versions, refreshes the local index and extracts text or OCR. The reviewer compares added and removed passages. Only new passages are sent for scoring, along with up to five matching Wiki entries and three related excerpts. Existing text may therefore be sent as context. Removed claims are flagged for revalidation.

The seven questions cover established facts, novelty, corroboration, conflict, privacy, geography and possible new entities. Candidate status requires fact, novelty and support scores of at least 0.90 each, conflict and privacy below 0.25 each, and at least one related excerpt. Further review can still block publication.

**Editorial rule.** The latest relevant primary Drive source governs canon. Check the campaign and timeline. Copies and earlier versions do not establish independent corroboration. Check OCR, aliases, spoilers and coordinates against originals. A high Jev score alone cannot establish a fact. Keep the weekly task local and review only the delta. Do not run the global coverage job or publish automatically.

## Safe verification

In a clean checkout of the repository version, run these offline tests from the repository root. They use synthetic fixtures and do not require the private archive or paid Jev calls. Older local tests may call the real API, so check the implementation first.

```powershell
python -X utf8 scripts/acervo/drive-test.py
node scripts/acervo/drive-test.cjs
```

The actual monitor command is `pwsh -NoProfile -File scripts/acervo/drive-sync.ps1`. It can download changes, write to the local database and consume API credits. Run it only after verifying the profile, private configuration and absence of another sync. Never commit or paste credentials, Drive IDs, private material, logs, cached requests or database exports into another LLM.
