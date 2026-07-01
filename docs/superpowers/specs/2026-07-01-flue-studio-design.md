# flue-studio — Design

**Date:** 2026-07-01
**Status:** Approved

## What it is

`flue-studio` is a publishable npm package that gives any [flue](https://flueframework.com) project a local web UI, in the spirit of drizzle-studio: run `npx flue-studio` inside a flue project and it spins up a local server that picks up the project's agents and workflows automatically. From the UI you can:

- **Chat with agents** — multiple persistent sessions per agent, streaming responses, markdown text, togglable reasoning, tool call cards, and file parts.
- **Run workflows** — input forms generated from each workflow's valibot schema (JSON editor fallback), live run status and event logs, and a history of previous runs.

A sqlite database in the project (`.flue-studio/studio.db`) tracks sessions and launched runs.

## Decisions

| Decision | Choice |
|---|---|
| Attach mode | Spawn `flue dev` as a child process by default; `--url` flag attaches to an already-running server instead |
| Packaging | Publishable `flue-studio` npm package with a `bin` entry from day one |
| DB location | `.flue-studio/studio.db` inside the flue project (self-gitignored) |
| DB role | Index, not mirror — sessions/runs metadata only; transcripts and run records live in flue |
| Workflow input UI | Generated form from introspected schema, JSON editor fallback/tab |
| Chat parts in v1 | Markdown text, togglable reasoning, tool call cards, file parts. No thinking-level selector |
| Architecture | Proxy + sidecar (option A below) |
| Sqlite driver | Node built-in `node:sqlite` (flue requires Node ≥ 22.19; zero native deps) |

## Architecture

Considered three shapes:

- **A. Proxy + sidecar (chosen).** One Node server that spawns/attaches `flue dev`, reverse-proxies `/flue/*` to it (same-origin for the browser's `@flue/sdk` client — no CORS), serves the studio REST API backed by sqlite, discovers agents/workflows by scanning the project, and serves the built React UI. Works for both Node and Cloudflare targets because flue dev owns the runtime.
- **B. Embed `@flue/runtime` in studio.** Rejected: breaks Cloudflare-target projects and duplicates flue's build/watch pipeline.
- **C. Static server + direct browser→flue-dev connection.** Rejected: CORS pain, and schema introspection needs a server anyway.

### Discovery constraint

Flue exposes no "list all agents/workflows" HTTP endpoint — the docs state deployment-wide listing is a server-side concern composed from `@flue/runtime` primitives, and studio cannot add endpoints to the user's app. Studio therefore discovers resources by scanning the project's `agents/*.ts` and `workflows/*.ts` (filename = registered name, the same convention flue uses). Re-scan happens on request with a short TTL — no file watcher.

For workflow input forms, studio imports each workflow module in its own process via `jiti` and converts the `input` valibot schema on the default export to JSON Schema via `@valibot/to-json-schema`. This is safe because `defineAgent`/`defineWorkflow` callbacks do not execute at import time. If an import throws (e.g. Cloudflare-only imports), the workflow is still listed and its form falls back to the JSON editor.

## Package layout

```
flue-studio/
├── src/
│   ├── cli.ts              # bin entry: flags, project detection, boot
│   ├── server/
│   │   ├── app.ts          # Hono app: api routes, static serving
│   │   ├── discovery.ts    # scan agents/ + workflows/, schema introspection
│   │   ├── store.ts        # sqlite (sessions + runs index)
│   │   ├── proxy.ts        # /flue/* → flue dev (incl. SSE passthrough)
│   │   └── flue-process.ts # spawn/monitor flue dev child
│   └── shared/             # types shared with UI
├── ui/                     # Vite React app → built into dist/ui
└── dist/                   # tsup-bundled server + built UI (what ships)
```

## CLI boot flow

`npx flue-studio [--port 4983] [--url <flue-dev-url>] [--header k:v] [--no-open]`

1. Walk up from cwd to find `flue.config.ts`; exit with a clear message if absent.
2. Open sqlite at `.flue-studio/studio.db` (create dir; write a `.gitignore` inside so it self-excludes).
3. Unless `--url`: spawn `flue dev` on a free internal port, prefix its output with `[flue]`, poll until responsive, kill it on studio exit.
4. Start the Hono server, print the URL, open the browser (unless `--no-open`).

## Server API

| Route | Purpose |
|---|---|
| `GET /api/project` | Project name, target, flue dev health/status |
| `GET /api/agents` | Scanned agents |
| `GET /api/workflows` | Scanned workflows + input schema as JSON Schema (or null) |
| `GET /api/sessions?agent=` | List sessions for an agent |
| `POST /api/sessions` | Create session |
| `PATCH /api/sessions/:id` | Rename |
| `DELETE /api/sessions/:id` | Delete |
| `POST /api/workflows/:name/runs` | Invoke via SDK, record in sqlite, return `runId` |
| `GET /api/runs?workflow=` | Studio's run index |
| `ANY /flue/*` | Reverse proxy to flue dev; browser's `@flue/sdk` client uses this as `baseUrl` |

## Data model

`node:sqlite`, two tables:

```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  agent_name TEXT NOT NULL,
  title TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE runs (
  run_id TEXT PRIMARY KEY,
  workflow_name TEXT NOT NULL,
  input_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
```

**Sqlite is an index, not a mirror.** This was verified against flue's docs and runtime before committing to it:

- `client.agents.history(name, id)` returns a full materialized conversation snapshot — both user and assistant messages, with complete render-ready parts (`text`, `reasoning`, `dynamic-tool`, `file`); `client.agents.observe()` provides the same as live state.
- `useFlueAgent({ name, id })` "reconstructs its transcript from durable events, then follows new events"; `historyReady` signals the full canonical snapshot has loaded.
- Storage is genuinely durable in dev: the node target persists via `node:sqlite`-backed stores inside `@flue/runtime`; the cloudflare target persists Durable Object state in `.wrangler/state` on disk. Both survive `flue dev` restarts.

So studio stores only what flue can't list: which sessions exist (with titles/timestamps) and which runs were launched. Residual trade-off: if the user manually deletes flue's local state (`.wrangler/state` or the runtime db), indexed sessions open empty — the UI shows a "history unavailable" state with a delete option.

## UI

Vite + React 19 + TypeScript + Tailwind v4 + shadcn, `@flue/react` (`FlueProvider` with client `baseUrl: '/flue'`), react-router.

### Layout

```
┌──────────┬───────────────┬──────────────────────────────┐
│ Rail     │ Context panel │ Main pane                    │
│          │               │                              │
│ AGENTS   │ (agent) list  │ Chat transcript              │
│  charlie │ of sessions   │  - MessageScroller           │
│  scout   │ + New session │  - markdown text             │
│          │               │  - reasoning (collapsible)   │
│ WORKFLOWS│ (workflow)    │  - tool call cards           │
│  summar… │ list of runs  │  - file parts                │
│  transl… │ + Run form    │  - prompt input (sticky)     │
└──────────┴───────────────┴──────────────────────────────┘
```

Routes: `/agents/:name/:sessionId?` and `/workflows/:name/:runId?`.

### Chat

shadcn's `MessageScroller` family handles the transcript (auto-scroll during streaming, turn anchoring, jump-to-bottom). Each message renders its parts in order:

- **text** — markdown renderer (code blocks, lists, links)
- **reasoning** — collapsed-by-default toggle ("Thinking…" header; streams open when expanded)
- **dynamic-tool** — collapsible card: tool name, input, output
- **file** — download/preview chip

Creating a session inserts a sqlite row and navigates; the first user message sets the title (truncated). Rename/delete from the session list.

### Workflows

Workflow page: generated input form (flat object schemas → typed fields; JSON tab always available), Run button, and run history from the sqlite index. Launching a run navigates to the run view driven by `useFlueWorkflow({ runId })`: live status, event/log timeline, final output or validation error. Historical runs load record + events via `client.runs` through the proxy.

## Error handling

- **Flue dev crash/unreachable** — `/api/project` reports upstream health; UI shows a persistent banner; CLI relays child stderr.
- **Project route middleware 401s** — errors surface inline with the response body; `--header k:v` passes identity headers through the proxy and SDK calls.
- **Schema introspection failure** — workflow listed, JSON editor fallback.
- **Stale sessions after storage wipe** — empty-transcript state with explanation and delete option.
- **No `flue.config.ts`** — CLI exits with a clear message.

## Testing

Vitest, server-side focus:

- Discovery scanner + schema conversion against a fixture flue project in `test/fixtures/`
- Sqlite store CRUD
- Proxy behavior, including SSE passthrough, against a stub upstream

UI: component tests only where logic lives (message parts renderer, form generation from JSON Schema). No e2e in v1.

## Out of scope for v1

- Auth on the studio server itself (local single-user tool)
- Thinking-level selector in chat
- Editing agent/workflow source from the UI
- Mirroring full transcripts into sqlite
- Deploy/production targets (studio is a dev tool; it talks to `flue dev`)
