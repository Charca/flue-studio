# flue-studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A publishable `flue-studio` npm package: run `npx flue-studio` in any flue project to get a local web UI for chatting with the project's agents (sessions, streaming, togglable reasoning, tool cards) and running its workflows (generated input forms, live run logs, run history), backed by a sqlite session/run index.

**Architecture:** One Node server (Hono) that spawns `flue dev` as a sidecar (or attaches via `--url`), reverse-proxies `/flue/*` to it so the browser's `@flue/sdk` client is same-origin, serves a `/api/*` REST surface backed by `node:sqlite`, discovers agents/workflows by scanning the project's source, and serves a built React UI. Spec: `docs/superpowers/specs/2026-07-01-flue-studio-design.md`.

**Tech Stack:** TypeScript (strict, ESM), Hono + @hono/node-server, node:sqlite, jiti, @valibot/to-json-schema, @flue/sdk, tsup, Vitest — UI: Vite, React 19, react-router, Tailwind v4, shadcn (incl. message-scroller), @flue/react, react-markdown.

## Global Constraints

- Node `>=22.19.0` (matches flue's floor; `node:sqlite` is unflagged from 22.13)
- Package name `flue-studio`, bin `flue-studio`, `"type": "module"`, published files: `dist/` only
- Dependency versions: `@flue/sdk ^1.0.0-beta.3`, `@flue/react ^1.0.0-beta.4` (UI), `@flue/cli ^1.0.0-beta.5` + `@flue/runtime ^1.0.0-beta.5` + `valibot ^1` (devDeps, for test fixtures), `hono ^4`, `@hono/node-server ^1`, `jiti ^2`, `@valibot/to-json-schema ^1`
- Studio default port **4983**; flue dev default port is 3583 but studio always spawns on a free port
- Flue HTTP surface (mounted at a per-project base path): `POST {base}/agents/:name/:id` (`?wait=result`), `GET {base}/agents/:name/:id` (event stream), `POST {base}/workflows/:name`, `GET {base}/runs/:runId` (`?meta`)
- `flue dev` runs with `temporaryLocalExposure: false`: agents/workflows WITHOUT a `route` export are NOT reachable over HTTP — studio must surface this, not fail on it
- Flue source-root rule (from `@flue/cli` config): `<root>/.flue` if it's a directory, else `<root>/src` if it's a directory, else `<root>`; agents live in `<sourceRoot>/agents/`, workflows in `<sourceRoot>/workflows/`
- Browser-side SDK gotcha: `createFlueClient` must receive `fetch: (...args) => globalThis.fetch(...args)` — passing bare `fetch` detaches it from `window` and throws "Illegal invocation"
- All work happens in `/Users/charca/Sites/experiments/flue-studio` (git repo already initialized)

---

### Task 1: Package scaffold, shared types, CLI arg parsing

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsup.config.ts`, `vitest.config.ts`, `.gitignore`
- Create: `src/shared/types.ts`, `src/cli-args.ts`
- Test: `test/cli-args.test.ts`

**Interfaces:**
- Produces: `parseCliArgs(argv: string[]): CliOptions` where `CliOptions = { port: number; url?: string; base?: string; headers: Record<string, string>; open: boolean }`
- Produces: the DTO types every later task imports from `src/shared/types.ts` (exact shapes in Step 2)

- [ ] **Step 1: Scaffold package files**

`package.json`:

```json
{
  "name": "flue-studio",
  "version": "0.1.0",
  "description": "Local web UI for flue agents and workflows",
  "type": "module",
  "license": "MIT",
  "bin": { "flue-studio": "./dist/cli.js" },
  "files": ["dist"],
  "engines": { "node": ">=22.19.0" },
  "scripts": {
    "build": "tsup && npm --prefix ui run build",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@flue/sdk": "^1.0.0-beta.3",
    "@hono/node-server": "^1.13.0",
    "@valibot/to-json-schema": "^1.0.0",
    "hono": "^4.6.0",
    "jiti": "^2.4.0"
  },
  "devDependencies": {
    "@flue/cli": "^1.0.0-beta.5",
    "@flue/runtime": "^1.0.0-beta.5",
    "@types/node": "^22.10.0",
    "tsup": "^8.3.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "valibot": "^1.0.0",
    "vitest": "^3.0.0"
  }
}
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2023"],
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "types": ["node"]
  },
  "include": ["src", "test"]
}
```

`tsup.config.ts`:

```ts
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  clean: true,
  dts: false,
});
```

`vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
```

`.gitignore`:

```
node_modules/
dist/
.flue-studio/
```

Run: `npm install`
Expected: installs cleanly (beta packages exist — same versions are installed in `../flue-simple-agent`).

- [ ] **Step 2: Write shared DTO types**

`src/shared/types.ts`:

```ts
/** Shapes shared between the studio server (/api routes) and the UI. */

export interface SessionDto {
  id: string;
  agentName: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RunDto {
  runId: string;
  workflowName: string;
  input: unknown;
  createdAt: string;
}

export interface AgentDto {
  name: string;
  /** true/false = module scanned; null = module failed to import (exposure unknown). */
  exposed: boolean | null;
}

export interface WorkflowDto {
  name: string;
  exposed: boolean | null;
  runsExposed: boolean | null;
  /** JSON Schema for the workflow input, or null when unavailable. */
  inputSchema: Record<string, unknown> | null;
}

export interface ProjectDto {
  name: string;
  target: 'node' | 'cloudflare';
  flueUrl: string;
  flueBase: string;
  healthy: boolean;
  spawned: boolean;
}
```

- [ ] **Step 3: Write the failing test for CLI args**

`test/cli-args.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseCliArgs } from '../src/cli-args.ts';

describe('parseCliArgs', () => {
  it('applies defaults', () => {
    expect(parseCliArgs([])).toEqual({ port: 4983, url: undefined, base: undefined, headers: {}, open: true });
  });

  it('parses port, url, base, no-open', () => {
    const opts = parseCliArgs(['--port', '5000', '--url', 'http://localhost:3700', '--base', '/api', '--no-open']);
    expect(opts.port).toBe(5000);
    expect(opts.url).toBe('http://localhost:3700');
    expect(opts.base).toBe('/api');
    expect(opts.open).toBe(false);
  });

  it('collects repeated --header k:v pairs', () => {
    const opts = parseCliArgs(['--header', 'Authorization: Bearer x', '--header', 'X-User:me']);
    expect(opts.headers).toEqual({ Authorization: 'Bearer x', 'X-User': 'me' });
  });

  it('throws on malformed --header', () => {
    expect(() => parseCliArgs(['--header', 'nocolon'])).toThrow(/--header/);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run test/cli-args.test.ts`
Expected: FAIL — cannot find module `../src/cli-args.ts`

- [ ] **Step 5: Implement parseCliArgs**

`src/cli-args.ts`:

```ts
import { parseArgs } from 'node:util';

export interface CliOptions {
  port: number;
  url?: string;
  base?: string;
  headers: Record<string, string>;
  open: boolean;
}

export function parseCliArgs(argv: string[]): CliOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      port: { type: 'string' },
      url: { type: 'string' },
      base: { type: 'string' },
      header: { type: 'string', multiple: true },
      'no-open': { type: 'boolean' },
    },
  });
  const headers: Record<string, string> = {};
  for (const raw of values.header ?? []) {
    const i = raw.indexOf(':');
    if (i < 1) throw new Error(`--header expects "Name: value", got "${raw}"`);
    headers[raw.slice(0, i).trim()] = raw.slice(i + 1).trim();
  }
  return {
    port: values.port ? Number(values.port) : 4983,
    url: values.url,
    base: values.base,
    headers,
    open: values['no-open'] !== true,
  };
}
```

- [ ] **Step 6: Run tests, typecheck, commit**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS, no type errors

```bash
git add -A
git commit -m "feat: scaffold flue-studio package with shared types and CLI arg parsing"
```

---

### Task 2: Test fixture flue project + project resolution

**Files:**
- Create: `test/fixtures/basic-project/flue.config.ts`, `test/fixtures/basic-project/package.json`
- Create: `test/fixtures/basic-project/agents/pirate.ts`, `test/fixtures/basic-project/agents/hermit.ts`
- Create: `test/fixtures/basic-project/workflows/echo.ts`, `test/fixtures/basic-project/workflows/hidden.ts`, `test/fixtures/basic-project/workflows/broken.ts`
- Create: `src/server/project.ts`
- Test: `test/project.test.ts`

**Interfaces:**
- Produces: `resolveProject(startDir: string): Promise<StudioProject>` where `StudioProject = { configPath: string; root: string; sourceRoot: string; target: 'node' | 'cloudflare'; name: string }` (all paths absolute)
- The fixture project is reused by Task 3 (discovery) and Task 7 (app wiring)

- [ ] **Step 1: Create the fixture flue project**

Fixture modules resolve `@flue/cli`, `@flue/runtime`, and `valibot` from flue-studio's own `node_modules` (normal upward resolution), which is why those are devDependencies.

`test/fixtures/basic-project/package.json`:

```json
{ "name": "fixture-basic", "type": "module", "private": true }
```

`test/fixtures/basic-project/flue.config.ts`:

```ts
import { defineConfig } from '@flue/cli/config';

export default defineConfig({
  target: 'node',
});
```

`test/fixtures/basic-project/agents/pirate.ts` (exposed: has a `route` export):

```ts
import { defineAgent, type AgentRouteHandler } from '@flue/runtime';

export const route: AgentRouteHandler = async (_c, next) => {
  await next();
};

export default defineAgent(() => ({
  model: 'anthropic/claude-sonnet-4-6',
  instructions: 'Talk like a pirate.',
}));
```

`test/fixtures/basic-project/agents/hermit.ts` (not exposed: no `route` export):

```ts
import { defineAgent } from '@flue/runtime';

export default defineAgent(() => ({
  model: 'anthropic/claude-sonnet-4-6',
  instructions: 'You prefer not to talk.',
}));
```

`test/fixtures/basic-project/workflows/echo.ts` (exposed, with input schema):

```ts
import { defineAgent, defineWorkflow, type WorkflowRouteHandler, type WorkflowRunsHandler } from '@flue/runtime';
import * as v from 'valibot';

export const route: WorkflowRouteHandler = async (_c, next) => {
  await next();
};
export const runs: WorkflowRunsHandler = async (_c, next) => {
  await next();
};

export default defineWorkflow({
  agent: defineAgent(() => ({ model: 'anthropic/claude-sonnet-4-6' })),
  input: v.object({ text: v.string(), times: v.optional(v.number()) }),
  output: v.object({ echoed: v.string() }),
  async run({ input }) {
    return { echoed: input.text };
  },
});
```

`test/fixtures/basic-project/workflows/hidden.ts` (no route/runs exports):

```ts
import { defineAgent, defineWorkflow } from '@flue/runtime';
import * as v from 'valibot';

export default defineWorkflow({
  agent: defineAgent(() => ({ model: 'anthropic/claude-sonnet-4-6' })),
  input: v.object({ q: v.string() }),
  async run({ input }) {
    return { a: input.q };
  },
});
```

`test/fixtures/basic-project/workflows/broken.ts` (import-time failure — exercises the fallback path):

```ts
throw new Error('this module cannot be imported');
```

- [ ] **Step 2: Write the failing test**

`test/project.test.ts`:

```ts
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveProject } from '../src/server/project.ts';

const FIXTURE = path.resolve(import.meta.dirname, 'fixtures/basic-project');

describe('resolveProject', () => {
  it('finds flue.config.ts from the project root', async () => {
    const project = await resolveProject(FIXTURE);
    expect(project.root).toBe(FIXTURE);
    expect(project.sourceRoot).toBe(FIXTURE); // no .flue/ or src/ dir → root
    expect(project.target).toBe('node');
    expect(project.name).toBe('fixture-basic');
  });

  it('walks up from a nested directory', async () => {
    const project = await resolveProject(path.join(FIXTURE, 'agents'));
    expect(project.root).toBe(FIXTURE);
  });

  it('throws a clear error outside a flue project', async () => {
    await expect(resolveProject('/tmp')).rejects.toThrow(/flue\.config\.ts/);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run test/project.test.ts`
Expected: FAIL — cannot find module `../src/server/project.ts`

- [ ] **Step 4: Implement resolveProject**

`src/server/project.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import { createJiti } from 'jiti';

export interface StudioProject {
  configPath: string;
  root: string;
  sourceRoot: string;
  target: 'node' | 'cloudflare';
  name: string;
}

interface UserFlueConfig {
  target?: 'node' | 'cloudflare';
  root?: string;
}

const jiti = createJiti(import.meta.url);

export async function resolveProject(startDir: string): Promise<StudioProject> {
  let dir = path.resolve(startDir);
  for (;;) {
    const candidate = path.join(dir, 'flue.config.ts');
    if (fs.existsSync(candidate)) return loadProject(candidate);
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(`No flue.config.ts found from ${startDir} upward. Run flue-studio inside a flue project.`);
    }
    dir = parent;
  }
}

async function loadProject(configPath: string): Promise<StudioProject> {
  const mod = await jiti.import<{ default?: UserFlueConfig }>(configPath);
  const cfg = mod.default ?? {};
  const configDir = path.dirname(configPath);
  const root = cfg.root ? path.resolve(configDir, cfg.root) : configDir;
  return {
    configPath,
    root,
    sourceRoot: pickSourceRoot(root),
    target: cfg.target ?? 'node',
    name: readPackageName(root) ?? path.basename(root),
  };
}

// Mirrors @flue/cli: <root>/.flue if a directory, else <root>/src if a directory, else <root>.
function pickSourceRoot(root: string): string {
  for (const sub of ['.flue', 'src']) {
    const p = path.join(root, sub);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
  }
  return root;
}

function readPackageName(root: string): string | undefined {
  try {
    const raw = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
    const name = (JSON.parse(raw) as { name?: string }).name;
    return typeof name === 'string' && name.length > 0 ? name : undefined;
  } catch {
    return undefined;
  }
}
```

- [ ] **Step 5: Run tests, commit**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS

```bash
git add -A
git commit -m "feat: resolve flue project root, source root, and target from flue.config.ts"
```

---

### Task 3: Agent/workflow discovery with schema introspection

**Files:**
- Create: `src/server/discovery.ts`
- Test: `test/discovery.test.ts`

**Interfaces:**
- Consumes: fixture project from Task 2; `AgentDto`, `WorkflowDto` from `src/shared/types.ts`
- Produces: `scanAgents(sourceRoot: string): Promise<AgentDto[]>` and `scanWorkflows(sourceRoot: string): Promise<WorkflowDto[]>`, both sorted by name

- [ ] **Step 1: Write the failing test**

`test/discovery.test.ts`:

```ts
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanAgents, scanWorkflows } from '../src/server/discovery.ts';

const FIXTURE = path.resolve(import.meta.dirname, 'fixtures/basic-project');

describe('scanAgents', () => {
  it('lists agents with route-export exposure', async () => {
    const agents = await scanAgents(FIXTURE);
    expect(agents).toEqual([
      { name: 'hermit', exposed: false },
      { name: 'pirate', exposed: true },
    ]);
  });

  it('returns [] when the agents directory is missing', async () => {
    expect(await scanAgents('/tmp')).toEqual([]);
  });
});

describe('scanWorkflows', () => {
  it('lists workflows with exposure and JSON Schema input', async () => {
    const workflows = await scanWorkflows(FIXTURE);
    expect(workflows.map((w) => w.name)).toEqual(['broken', 'echo', 'hidden']);

    const echo = workflows.find((w) => w.name === 'echo')!;
    expect(echo.exposed).toBe(true);
    expect(echo.runsExposed).toBe(true);
    expect(echo.inputSchema).toMatchObject({
      type: 'object',
      properties: { text: { type: 'string' }, times: { type: 'number' } },
      required: ['text'],
    });

    const hidden = workflows.find((w) => w.name === 'hidden')!;
    expect(hidden.exposed).toBe(false);
    expect(hidden.runsExposed).toBe(false);

    const broken = workflows.find((w) => w.name === 'broken')!;
    expect(broken.exposed).toBeNull();
    expect(broken.inputSchema).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/discovery.test.ts`
Expected: FAIL — cannot find module `../src/server/discovery.ts`

- [ ] **Step 3: Implement discovery**

`src/server/discovery.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import { createJiti } from 'jiti';
import { toJsonSchema } from '@valibot/to-json-schema';
import type { AgentDto, WorkflowDto } from '../shared/types.ts';

// moduleCache: false so a re-scan after the user edits a file picks up changes.
const jiti = createJiti(import.meta.url, { moduleCache: false });

export async function scanAgents(sourceRoot: string): Promise<AgentDto[]> {
  return Promise.all(
    listModules(path.join(sourceRoot, 'agents')).map(async ({ name, file }) => {
      try {
        const mod = await jiti.import<Record<string, unknown>>(file);
        return { name, exposed: mod.route !== undefined };
      } catch {
        return { name, exposed: null };
      }
    }),
  );
}

export async function scanWorkflows(sourceRoot: string): Promise<WorkflowDto[]> {
  return Promise.all(
    listModules(path.join(sourceRoot, 'workflows')).map(async ({ name, file }) => {
      try {
        const mod = await jiti.import<Record<string, unknown>>(file);
        return {
          name,
          exposed: mod.route !== undefined,
          runsExposed: mod.runs !== undefined,
          inputSchema: extractInputSchema(mod.default),
        };
      } catch {
        return { name, exposed: null, runsExposed: null, inputSchema: null };
      }
    }),
  );
}

/** defineWorkflow() returns { __flueWorkflowDefinition, agent, action }; the valibot input schema is action.input. */
function extractInputSchema(def: unknown): Record<string, unknown> | null {
  const input = (def as { action?: { input?: unknown } } | undefined)?.action?.input;
  if (!input) return null;
  try {
    return toJsonSchema(input as Parameters<typeof toJsonSchema>[0], { errorMode: 'ignore' }) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function listModules(dir: string): { name: string; file: string }[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(ts|mts|tsx|js|mjs)$/.test(f) && !f.endsWith('.d.ts'))
    .map((f) => ({ name: f.replace(/\.[^.]+$/, ''), file: path.join(dir, f) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
```

- [ ] **Step 4: Run tests, commit**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS. If the `echo` schema assertion fails, inspect the actual output with `console.log(JSON.stringify(echo.inputSchema))` and adjust the assertion to the real `@valibot/to-json-schema` output — the shape (object/properties/required) is the contract, incidental keys like `$schema` are fine.

```bash
git add -A
git commit -m "feat: discover agents and workflows with exposure and input schemas"
```

---

### Task 4: Sqlite store (sessions + runs index)

**Files:**
- Create: `src/server/store.ts`
- Test: `test/store.test.ts`

**Interfaces:**
- Consumes: `SessionDto`, `RunDto` from `src/shared/types.ts`
- Produces:

```ts
class StudioStore {
  constructor(dbPath: string)                       // ':memory:' supported for tests
  createSession(agentName: string): SessionDto
  listSessions(agentName?: string): SessionDto[]    // newest updatedAt first
  getSession(id: string): SessionDto | undefined
  renameSession(id: string, title: string): SessionDto | undefined
  deleteSession(id: string): boolean
  recordRun(runId: string, workflowName: string, input: unknown): RunDto
  listRuns(workflowName?: string): RunDto[]         // newest first
  close(): void
}
function ensureDataDir(projectRoot: string): string  // creates .flue-studio/ + .gitignore, returns dir
```

- [ ] **Step 1: Write the failing test**

`test/store.test.ts`:

```ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { StudioStore, ensureDataDir } from '../src/server/store.ts';

describe('StudioStore', () => {
  let store: StudioStore;
  afterEach(() => store?.close());

  it('creates and lists sessions per agent, newest first', async () => {
    store = new StudioStore(':memory:');
    const a = store.createSession('pirate');
    await new Promise((r) => setTimeout(r, 5));
    const b = store.createSession('pirate');
    store.createSession('hermit');

    expect(a.id).not.toBe(b.id);
    expect(a.agentName).toBe('pirate');
    expect(a.title).toBeNull();
    expect(store.listSessions('pirate').map((s) => s.id)).toEqual([b.id, a.id]);
    expect(store.listSessions()).toHaveLength(3);
  });

  it('renames (and bumps updatedAt), gets, and deletes sessions', async () => {
    store = new StudioStore(':memory:');
    const s = store.createSession('pirate');
    await new Promise((r) => setTimeout(r, 5));
    const renamed = store.renameSession(s.id, 'Treasure hunt');
    expect(renamed?.title).toBe('Treasure hunt');
    expect(renamed!.updatedAt > s.updatedAt).toBe(true);
    expect(store.getSession(s.id)?.title).toBe('Treasure hunt');
    expect(store.renameSession('nope', 'x')).toBeUndefined();
    expect(store.deleteSession(s.id)).toBe(true);
    expect(store.deleteSession(s.id)).toBe(false);
  });

  it('records and lists runs, newest first, filtered by workflow', async () => {
    store = new StudioStore(':memory:');
    store.recordRun('r1', 'echo', { text: 'hi' });
    await new Promise((r) => setTimeout(r, 5));
    store.recordRun('r2', 'echo', { text: 'yo' });
    store.recordRun('r3', 'other', null);

    expect(store.listRuns('echo').map((r) => r.runId)).toEqual(['r2', 'r1']);
    expect(store.listRuns()[0]!.input).toEqual(null);
    expect(store.listRuns('echo')[1]!.input).toEqual({ text: 'hi' });
  });

  it('persists to disk', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
    const file = path.join(dir, 'studio.db');
    store = new StudioStore(file);
    const s = store.createSession('pirate');
    store.close();
    store = new StudioStore(file);
    expect(store.getSession(s.id)?.agentName).toBe('pirate');
  });
});

describe('ensureDataDir', () => {
  it('creates .flue-studio with a self-excluding .gitignore', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-'));
    const dir = ensureDataDir(root);
    expect(dir).toBe(path.join(root, '.flue-studio'));
    expect(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8')).toBe('*\n');
    ensureDataDir(root); // idempotent
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/store.test.ts`
Expected: FAIL — cannot find module `../src/server/store.ts`

- [ ] **Step 3: Implement the store**

`src/server/store.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { RunDto, SessionDto } from '../shared/types.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  agent_name TEXT NOT NULL,
  title TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_agent ON sessions(agent_name, updated_at DESC);
CREATE TABLE IF NOT EXISTS runs (
  run_id TEXT PRIMARY KEY,
  workflow_name TEXT NOT NULL,
  input_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_runs_workflow ON runs(workflow_name, created_at DESC);
`;

type SessionRow = { id: string; agent_name: string; title: string | null; created_at: string; updated_at: string };
type RunRow = { run_id: string; workflow_name: string; input_json: string | null; created_at: string };

export class StudioStore {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    this.db.exec(SCHEMA);
  }

  createSession(agentName: string): SessionDto {
    const now = new Date().toISOString();
    const id = randomUUID();
    this.db
      .prepare('INSERT INTO sessions (id, agent_name, title, created_at, updated_at) VALUES (?, ?, NULL, ?, ?)')
      .run(id, agentName, now, now);
    return { id, agentName, title: null, createdAt: now, updatedAt: now };
  }

  listSessions(agentName?: string): SessionDto[] {
    const rows = agentName
      ? this.db.prepare('SELECT * FROM sessions WHERE agent_name = ? ORDER BY updated_at DESC').all(agentName)
      : this.db.prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all();
    return (rows as SessionRow[]).map(toSession);
  }

  getSession(id: string): SessionDto | undefined {
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
    return row ? toSession(row) : undefined;
  }

  renameSession(id: string, title: string): SessionDto | undefined {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?').run(title, now, id);
    return this.getSession(id);
  }

  deleteSession(id: string): boolean {
    const result = this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return result.changes > 0;
  }

  recordRun(runId: string, workflowName: string, input: unknown): RunDto {
    const now = new Date().toISOString();
    this.db
      .prepare('INSERT INTO runs (run_id, workflow_name, input_json, created_at) VALUES (?, ?, ?, ?)')
      .run(runId, workflowName, JSON.stringify(input ?? null), now);
    return { runId, workflowName, input: input ?? null, createdAt: now };
  }

  listRuns(workflowName?: string): RunDto[] {
    const rows = workflowName
      ? this.db.prepare('SELECT * FROM runs WHERE workflow_name = ? ORDER BY created_at DESC').all(workflowName)
      : this.db.prepare('SELECT * FROM runs ORDER BY created_at DESC').all();
    return (rows as RunRow[]).map((r) => ({
      runId: r.run_id,
      workflowName: r.workflow_name,
      input: r.input_json === null ? null : JSON.parse(r.input_json),
      createdAt: r.created_at,
    }));
  }

  close(): void {
    this.db.close();
  }
}

function toSession(row: SessionRow): SessionDto {
  return { id: row.id, agentName: row.agent_name, title: row.title, createdAt: row.created_at, updatedAt: row.updated_at };
}

export function ensureDataDir(projectRoot: string): string {
  const dir = path.join(projectRoot, '.flue-studio');
  fs.mkdirSync(dir, { recursive: true });
  const gitignore = path.join(dir, '.gitignore');
  if (!fs.existsSync(gitignore)) fs.writeFileSync(gitignore, '*\n');
  return dir;
}
```

Note: `renameSession` intentionally does not guard against two calls in the same millisecond producing equal `updatedAt` — the test sleeps 5ms. If the `updatedAt >` assertion is flaky on your machine, keep the sleep, don't add clock logic.

- [ ] **Step 4: Run tests, commit**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS

```bash
git add -A
git commit -m "feat: sqlite session and run index store on node:sqlite"
```

---

### Task 5: Flue dev process management and upstream detection

**Files:**
- Create: `src/server/flue-process.ts`
- Test: `test/flue-process.test.ts`

**Interfaces:**
- Produces:

```ts
function getFreePort(): Promise<number>
function waitForHttp(url: string, timeoutMs?: number): Promise<void>   // resolves on ANY http response
function detectFlueBase(url: string, candidates?: string[]): Promise<string | null>  // '/' | '/api' | null
function resolveFlueBin(projectRoot: string): string                   // throws if @flue/cli not installed
function spawnFlueDev(opts: { projectRoot: string; port: number }): FlueDevHandle
// FlueDevHandle = { url: string; child: ChildProcess; stop(): void }
```

- [ ] **Step 1: Write the failing test**

`test/flue-process.test.ts`:

```ts
import http from 'node:http';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { detectFlueBase, getFreePort, resolveFlueBin, waitForHttp } from '../src/server/flue-process.ts';

let server: http.Server | undefined;
afterEach(() => server?.close());

function listen(handler: http.RequestListener): Promise<string> {
  server = http.createServer(handler);
  return new Promise((resolve) => {
    server!.listen(0, '127.0.0.1', () => {
      const addr = server!.address() as { port: number };
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

describe('getFreePort', () => {
  it('returns a bindable port', async () => {
    const port = await getFreePort();
    expect(port).toBeGreaterThan(0);
  });
});

describe('waitForHttp', () => {
  it('resolves once the server responds, even with a 404', async () => {
    const url = await listen((_req, res) => {
      res.statusCode = 404;
      res.end('nope');
    });
    await expect(waitForHttp(url, 5000)).resolves.toBeUndefined();
  });

  it('times out when nothing listens', async () => {
    await expect(waitForHttp('http://127.0.0.1:1', 700)).rejects.toThrow(/Timed out/);
  });
});

describe('detectFlueBase', () => {
  it('picks root when the root probe answers JSON (default flue app)', async () => {
    const url = await listen((_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ type: 'RouteNotFoundError', message: 'no' }));
    });
    expect(await detectFlueBase(url)).toBe('/');
  });

  it('falls through to /api when root serves non-JSON (custom app.ts)', async () => {
    const url = await listen((req, res) => {
      if (req.url?.startsWith('/api/')) {
        res.setHeader('content-type', 'application/json');
        res.end('{"error":"Unauthorized"}');
      } else {
        res.setHeader('content-type', 'text/plain');
        res.end('404 Not Found');
      }
    });
    expect(await detectFlueBase(url)).toBe('/api');
  });

  it('returns null when no candidate answers JSON', async () => {
    const url = await listen((_req, res) => {
      res.setHeader('content-type', 'text/html');
      res.end('<html></html>');
    });
    expect(await detectFlueBase(url)).toBeNull();
  });
});

describe('resolveFlueBin', () => {
  it('finds the flue bin in a project with @flue/cli installed', () => {
    // flue-studio itself has @flue/cli as a devDependency
    const bin = resolveFlueBin(path.resolve(import.meta.dirname, '..'));
    expect(bin).toContain(path.join('node_modules', '.bin'));
  });

  it('throws a helpful error otherwise', () => {
    expect(() => resolveFlueBin('/tmp')).toThrow(/@flue\/cli/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/flue-process.test.ts`
Expected: FAIL — cannot find module `../src/server/flue-process.ts`

- [ ] **Step 3: Implement**

`src/server/flue-process.ts`:

```ts
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';
import type { Readable } from 'node:stream';

export interface FlueDevHandle {
  url: string;
  child: ChildProcess;
  stop(): void;
}

export function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(port));
    });
  });
}

export async function waitForHttp(url: string, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(2000) });
      return; // any HTTP response (including 404) means the server is up
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw new Error(`Timed out waiting for ${url} to respond`);
}

/**
 * Heuristic: probe GET {base}/runs/flue-studio-probe on each candidate and
 * accept the first JSON response. The default flue app answers unmatched
 * paths with JSON envelopes at root; app.ts projects that mount flue() at
 * /api answer JSON there (even a 401 from route middleware counts). The
 * --base CLI flag overrides this when the heuristic guesses wrong.
 */
export async function detectFlueBase(url: string, candidates = ['', '/api']): Promise<string | null> {
  for (const base of candidates) {
    try {
      const res = await fetch(`${url}${base}/runs/flue-studio-probe`, { signal: AbortSignal.timeout(2000) });
      if ((res.headers.get('content-type') ?? '').includes('application/json')) return base === '' ? '/' : base;
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

export function resolveFlueBin(projectRoot: string): string {
  const bin = path.join(projectRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'flue.cmd' : 'flue');
  if (!fs.existsSync(bin)) {
    throw new Error(`flue CLI not found at ${bin}. Install @flue/cli in this project, or pass --url to attach to a running flue dev server.`);
  }
  return bin;
}

export function spawnFlueDev(opts: { projectRoot: string; port: number }): FlueDevHandle {
  const bin = resolveFlueBin(opts.projectRoot);
  const child = spawn(bin, ['dev', '--port', String(opts.port)], {
    cwd: opts.projectRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });
  prefixPipe(child.stdout, process.stdout);
  prefixPipe(child.stderr, process.stderr);
  return {
    url: `http://localhost:${opts.port}`,
    child,
    stop: () => {
      child.kill('SIGTERM');
    },
  };
}

function prefixPipe(from: Readable | null, to: NodeJS.WriteStream): void {
  if (!from) return;
  readline.createInterface({ input: from }).on('line', (line) => to.write(`[flue] ${line}\n`));
}
```

- [ ] **Step 4: Run tests, commit**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS

```bash
git add -A
git commit -m "feat: flue dev spawning, readiness polling, and mount-path detection"
```

---

### Task 6: Reverse proxy for /flue/*

**Files:**
- Create: `src/server/proxy.ts`
- Test: `test/proxy.test.ts`

**Interfaces:**
- Produces: `createFlueProxy(opts: { upstream: string; base: string; headers?: Record<string, string> }): MiddlewareHandler` (Hono). Strips the `/flue` prefix, prepends `base` (`'/'` means none), forwards method/query/body, injects `opts.headers`, streams the response back (SSE-safe), drops hop-by-hop headers.

- [ ] **Step 1: Write the failing test**

`test/proxy.test.ts`:

```ts
import http from 'node:http';
import { Hono } from 'hono';
import { afterEach, describe, expect, it } from 'vitest';
import { createFlueProxy } from '../src/server/proxy.ts';

let server: http.Server | undefined;
afterEach(() => server?.close());

function upstream(handler: http.RequestListener): Promise<string> {
  server = http.createServer(handler);
  return new Promise((resolve) => {
    server!.listen(0, '127.0.0.1', () => {
      resolve(`http://127.0.0.1:${(server!.address() as { port: number }).port}`);
    });
  });
}

function appWith(upstreamUrl: string, base = '/api', headers?: Record<string, string>) {
  const app = new Hono();
  app.all('/flue/*', createFlueProxy({ upstream: upstreamUrl, base, headers }));
  return app;
}

describe('createFlueProxy', () => {
  it('rewrites path and query onto the upstream base', async () => {
    let seen = '';
    const url = await upstream((req, res) => {
      seen = req.url!;
      res.end('ok');
    });
    const res = await appWith(url).request('/flue/agents/pirate/s1?wait=result');
    expect(res.status).toBe(200);
    expect(seen).toBe('/api/agents/pirate/s1?wait=result');
  });

  it('uses no prefix when base is /', async () => {
    let seen = '';
    const url = await upstream((req, res) => {
      seen = req.url!;
      res.end('ok');
    });
    await appWith(url, '/').request('/flue/runs/r1');
    expect(seen).toBe('/runs/r1');
  });

  it('forwards method, body, and injected headers', async () => {
    let body = '';
    let auth: string | undefined;
    const url = await upstream((req, res) => {
      auth = req.headers.authorization;
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        res.statusCode = 202;
        res.end('{}');
      });
    });
    const res = await appWith(url, '/api', { Authorization: 'Bearer tok' }).request('/flue/workflows/echo', {
      method: 'POST',
      body: JSON.stringify({ input: { text: 'hi' } }),
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBe(202);
    expect(body).toBe('{"input":{"text":"hi"}}');
    expect(auth).toBe('Bearer tok');
  });

  it('streams chunked responses through without buffering', async () => {
    const url = await upstream((_req, res) => {
      res.setHeader('content-type', 'text/event-stream');
      res.write('data: one\n\n');
      setTimeout(() => {
        res.write('data: two\n\n');
        res.end();
      }, 30);
    });
    const res = await appWith(url).request('/flue/agents/pirate/s1');
    const reader = res.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain('data: one');
    let rest = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      rest += new TextDecoder().decode(value);
    }
    expect(rest).toContain('data: two');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/proxy.test.ts`
Expected: FAIL — cannot find module `../src/server/proxy.ts`

- [ ] **Step 3: Implement the proxy**

`src/server/proxy.ts`:

```ts
import type { MiddlewareHandler } from 'hono';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

export function createFlueProxy(opts: { upstream: string; base: string; headers?: Record<string, string> }): MiddlewareHandler {
  const basePath = opts.base === '/' ? '' : opts.base;
  return async (c) => {
    const incoming = new URL(c.req.url);
    const target = new URL(opts.upstream);
    target.pathname = basePath + incoming.pathname.replace(/^\/flue/, '');
    target.search = incoming.search;

    const headers = new Headers();
    for (const [key, value] of Object.entries(c.req.header())) {
      if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value);
    }
    for (const [key, value] of Object.entries(opts.headers ?? {})) headers.set(key, value);

    const method = c.req.method;
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const res = await fetch(target, {
      method,
      headers,
      body: hasBody ? c.req.raw.body : undefined,
      // Node's fetch requires half-duplex for streamed request bodies.
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit);

    const outHeaders = new Headers();
    res.headers.forEach((value, key) => {
      if (!HOP_BY_HOP.has(key)) outHeaders.set(key, value);
    });
    return new Response(res.body, { status: res.status, headers: outHeaders });
  };
}
```

- [ ] **Step 4: Run tests, commit**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS

```bash
git add -A
git commit -m "feat: streaming reverse proxy from /flue/* to the flue dev server"
```

---

### Task 7: Studio Hono app — /api routes and static UI serving

**Files:**
- Create: `src/server/app.ts`, `src/server/static.ts`
- Test: `test/app.test.ts`, `test/static.test.ts`

**Interfaces:**
- Consumes: `StudioProject` (Task 2), `scanAgents`/`scanWorkflows` (Task 3), `StudioStore` (Task 4), `createFlueProxy` (Task 6), `createFlueClient` from `@flue/sdk`
- Produces:

```ts
interface StudioAppDeps {
  project: StudioProject;
  store: StudioStore;
  flueUrl: string;                 // upstream origin, e.g. http://localhost:3583
  flueBase: string;                // '/' or '/api'
  headers?: Record<string, string>;
  spawned: boolean;
  uiDir?: string;                  // serve built UI when provided
  scanTtlMs?: number;              // default 2000
}
function createStudioApp(deps: StudioAppDeps): Hono
function createUiHandler(uiDir: string): MiddlewareHandler   // static files + SPA index.html fallback
```

- API responses: `GET /api/project → ProjectDto`, `GET /api/agents → { agents: AgentDto[] }`, `GET /api/workflows → { workflows: WorkflowDto[] }`, `GET /api/sessions?agent= → { sessions: SessionDto[] }`, `POST /api/sessions {agentName} → 201 { session }`, `PATCH /api/sessions/:id {title} → { session }`, `DELETE /api/sessions/:id → 204`, `POST /api/workflows/:name/runs {input} → 201 { run: RunDto }`, `GET /api/runs?workflow= → { runs: RunDto[] }`

- [ ] **Step 1: Write the failing app test**

`test/app.test.ts`:

```ts
import http from 'node:http';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createStudioApp } from '../src/server/app.ts';
import { StudioStore } from '../src/server/store.ts';
import type { StudioProject } from '../src/server/project.ts';

const FIXTURE = path.resolve(import.meta.dirname, 'fixtures/basic-project');
const project: StudioProject = {
  configPath: path.join(FIXTURE, 'flue.config.ts'),
  root: FIXTURE,
  sourceRoot: FIXTURE,
  target: 'node',
  name: 'fixture-basic',
};

let upstream: http.Server;
let upstreamUrl: string;
let store: StudioStore;
let lastUpstreamReq: { url: string; body: string } | undefined;

beforeEach(async () => {
  lastUpstreamReq = undefined;
  upstream = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      lastUpstreamReq = { url: req.url!, body };
      res.setHeader('content-type', 'application/json');
      if (req.method === 'POST' && req.url!.startsWith('/workflows/')) {
        res.statusCode = 202;
        res.end(JSON.stringify({ runId: 'run-123' }));
      } else {
        res.end('{}');
      }
    });
  });
  upstreamUrl = await new Promise((resolve) => {
    upstream.listen(0, '127.0.0.1', () => {
      resolve(`http://127.0.0.1:${(upstream.address() as { port: number }).port}`);
    });
  });
  store = new StudioStore(':memory:');
});

afterEach(() => {
  upstream.close();
  store.close();
});

function app() {
  return createStudioApp({ project, store, flueUrl: upstreamUrl, flueBase: '/', spawned: true });
}

describe('studio api', () => {
  it('GET /api/project reports config and health', async () => {
    const res = await app().request('/api/project');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      name: 'fixture-basic',
      target: 'node',
      flueUrl: upstreamUrl,
      flueBase: '/',
      healthy: true,
      spawned: true,
    });
  });

  it('GET /api/agents and /api/workflows return discovery results', async () => {
    const agents = (await (await app().request('/api/agents')).json()) as { agents: unknown[] };
    expect(agents.agents).toEqual([
      { name: 'hermit', exposed: false },
      { name: 'pirate', exposed: true },
    ]);
    const workflows = (await (await app().request('/api/workflows')).json()) as { workflows: { name: string }[] };
    expect(workflows.workflows.map((w) => w.name)).toEqual(['broken', 'echo', 'hidden']);
  });

  it('session CRUD round-trips', async () => {
    const a = app();
    const created = await a.request('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ agentName: 'pirate' }),
      headers: { 'content-type': 'application/json' },
    });
    expect(created.status).toBe(201);
    const { session } = (await created.json()) as { session: { id: string } };

    const listed = (await (await a.request('/api/sessions?agent=pirate')).json()) as { sessions: unknown[] };
    expect(listed.sessions).toHaveLength(1);

    const patched = await a.request(`/api/sessions/${session.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Ahoy' }),
      headers: { 'content-type': 'application/json' },
    });
    expect(((await patched.json()) as { session: { title: string } }).session.title).toBe('Ahoy');

    expect((await a.request(`/api/sessions/${session.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await a.request(`/api/sessions/${session.id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('rejects session creation without agentName', async () => {
    const res = await app().request('/api/sessions', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
    expect(res.status).toBe(400);
  });

  it('POST /api/workflows/:name/runs invokes upstream and records the run', async () => {
    const a = app();
    const res = await a.request('/api/workflows/echo/runs', {
      method: 'POST',
      body: JSON.stringify({ input: { text: 'hi' } }),
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const { run } = (await res.json()) as { run: { runId: string } };
    expect(run.runId).toBe('run-123');
    expect(lastUpstreamReq!.url).toBe('/workflows/echo');

    const runs = (await (await a.request('/api/runs?workflow=echo')).json()) as { runs: { runId: string }[] };
    expect(runs.runs[0]!.runId).toBe('run-123');
  });

  it('proxies /flue/* to the upstream', async () => {
    const res = await app().request('/flue/runs/run-123?meta');
    expect(res.status).toBe(200);
    expect(lastUpstreamReq!.url).toBe('/runs/run-123?meta');
  });
});
```

- [ ] **Step 2: Write the failing static handler test**

`test/static.test.ts`:

```ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { createUiHandler } from '../src/server/static.ts';

function uiFixture(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<html>studio</html>');
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log(1)');
  return dir;
}

describe('createUiHandler', () => {
  const app = new Hono().use('*', createUiHandler(uiFixture()));

  it('serves files with mime types', async () => {
    const res = await app.request('/assets/app.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/javascript');
  });

  it('falls back to index.html for SPA routes', async () => {
    const res = await app.request('/agents/pirate/some-session');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('studio');
  });

  it('blocks path traversal', async () => {
    const res = await app.request('/../../etc/passwd');
    expect(await res.text()).toContain('studio'); // resolved outside root → index fallback, not the file
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run test/app.test.ts test/static.test.ts`
Expected: FAIL — modules not found

- [ ] **Step 4: Implement static handler**

`src/server/static.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import type { MiddlewareHandler } from 'hono';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

export function createUiHandler(uiDir: string): MiddlewareHandler {
  const root = path.resolve(uiDir);
  return async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') return next();
    const requested = path.resolve(root, '.' + new URL(c.req.url).pathname);
    const file = requested.startsWith(root + path.sep) && fs.existsSync(requested) && fs.statSync(requested).isFile()
      ? requested
      : path.join(root, 'index.html');
    if (!fs.existsSync(file)) return next();
    const body = await fs.promises.readFile(file);
    return c.body(body, 200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  };
}
```

- [ ] **Step 5: Implement the app**

`src/server/app.ts`:

```ts
import { Hono } from 'hono';
import { FlueApiError, createFlueClient } from '@flue/sdk';
import type { AgentDto, ProjectDto, WorkflowDto } from '../shared/types.ts';
import { scanAgents, scanWorkflows } from './discovery.ts';
import { createFlueProxy } from './proxy.ts';
import { createUiHandler } from './static.ts';
import type { StudioProject } from './project.ts';
import type { StudioStore } from './store.ts';

export interface StudioAppDeps {
  project: StudioProject;
  store: StudioStore;
  flueUrl: string;
  flueBase: string;
  headers?: Record<string, string>;
  spawned: boolean;
  uiDir?: string;
  scanTtlMs?: number;
}

export function createStudioApp(deps: StudioAppDeps): Hono {
  const app = new Hono();
  const { store } = deps;
  const client = createFlueClient({
    baseUrl: new URL(deps.flueBase, deps.flueUrl).toString(),
    headers: deps.headers,
  });
  const agentsCache = ttlCache(() => scanAgents(deps.project.sourceRoot), deps.scanTtlMs ?? 2000);
  const workflowsCache = ttlCache(() => scanWorkflows(deps.project.sourceRoot), deps.scanTtlMs ?? 2000);

  app.get('/api/project', async (c) => {
    let healthy = true;
    try {
      await fetch(deps.flueUrl, { signal: AbortSignal.timeout(1500) });
    } catch {
      healthy = false;
    }
    const dto: ProjectDto = {
      name: deps.project.name,
      target: deps.project.target,
      flueUrl: deps.flueUrl,
      flueBase: deps.flueBase,
      healthy,
      spawned: deps.spawned,
    };
    return c.json(dto);
  });

  app.get('/api/agents', async (c) => c.json({ agents: await agentsCache() }));
  app.get('/api/workflows', async (c) => c.json({ workflows: await workflowsCache() }));

  app.get('/api/sessions', (c) => c.json({ sessions: store.listSessions(c.req.query('agent')) }));

  app.post('/api/sessions', async (c) => {
    const body = await c.req.json<{ agentName?: string }>().catch(() => ({}) as { agentName?: string });
    if (typeof body.agentName !== 'string' || body.agentName.length === 0) {
      return c.json({ error: 'agentName required' }, 400);
    }
    return c.json({ session: store.createSession(body.agentName) }, 201);
  });

  app.patch('/api/sessions/:id', async (c) => {
    const body = await c.req.json<{ title?: string }>().catch(() => ({}) as { title?: string });
    if (typeof body.title !== 'string') return c.json({ error: 'title required' }, 400);
    const session = store.renameSession(c.req.param('id'), body.title);
    return session ? c.json({ session }) : c.json({ error: 'Not found' }, 404);
  });

  app.delete('/api/sessions/:id', (c) => {
    return store.deleteSession(c.req.param('id')) ? c.body(null, 204) : c.json({ error: 'Not found' }, 404);
  });

  app.post('/api/workflows/:name/runs', async (c) => {
    const name = c.req.param('name');
    const body = await c.req.json<{ input?: unknown }>().catch(() => ({}) as { input?: unknown });
    try {
      const { runId } = await client.workflows.invoke(name, { input: body.input });
      return c.json({ run: store.recordRun(runId, name, body.input ?? null) }, 201);
    } catch (err) {
      if (err instanceof FlueApiError) {
        return c.json({ error: 'flue rejected the invocation', detail: err.body }, err.status as 400);
      }
      return c.json({ error: err instanceof Error ? err.message : 'invocation failed' }, 502);
    }
  });

  app.get('/api/runs', (c) => c.json({ runs: store.listRuns(c.req.query('workflow')) }));

  app.all('/flue/*', createFlueProxy({ upstream: deps.flueUrl, base: deps.flueBase, headers: deps.headers }));

  if (deps.uiDir) app.use('*', createUiHandler(deps.uiDir));

  return app;
}

function ttlCache<T>(load: () => Promise<T>, ttlMs: number): () => Promise<T> {
  let value: Promise<T> | undefined;
  let at = 0;
  return () => {
    if (!value || Date.now() - at > ttlMs) {
      value = load();
      at = Date.now();
    }
    return value;
  };
}
```

- [ ] **Step 6: Run tests, commit**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS (all suites, including earlier tasks)

```bash
git add -A
git commit -m "feat: studio api app with discovery, sessions, run invocation, proxy, and static UI"
```

---

### Task 8: CLI entry point

**Files:**
- Create: `src/cli.ts`, `src/open-browser.ts`
- Test: manual smoke (the pieces are unit-tested; this task wires them)

**Interfaces:**
- Consumes: everything above
- Produces: the `flue-studio` executable — also runnable in dev as `npx tsx src/cli.ts`

- [ ] **Step 1: Implement openBrowser**

`src/open-browser.ts`:

```ts
import { spawn } from 'node:child_process';

export function openBrowser(url: string): void {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]];
  try {
    spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
  } catch {
    /* opening the browser is best-effort */
  }
}
```

- [ ] **Step 2: Implement the CLI**

`src/cli.ts`:

```ts
#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { parseCliArgs } from './cli-args.ts';
import { createStudioApp } from './server/app.ts';
import { detectFlueBase, getFreePort, spawnFlueDev, waitForHttp, type FlueDevHandle } from './server/flue-process.ts';
import { resolveProject } from './server/project.ts';
import { StudioStore, ensureDataDir } from './server/store.ts';
import { openBrowser } from './open-browser.ts';

async function main(): Promise<void> {
  const opts = parseCliArgs(process.argv.slice(2));
  const project = await resolveProject(process.cwd());
  console.log(`flue-studio: project "${project.name}" (target: ${project.target})`);

  const store = new StudioStore(path.join(ensureDataDir(project.root), 'studio.db'));

  let handle: FlueDevHandle | undefined;
  let flueUrl = opts.url;
  if (!flueUrl) {
    const port = await getFreePort();
    handle = spawnFlueDev({ projectRoot: project.root, port });
    flueUrl = handle.url;
    console.log(`flue-studio: starting flue dev at ${flueUrl} ...`);
    handle.child.on('exit', (code) => {
      console.error(`flue-studio: flue dev exited with code ${code ?? 'unknown'}`);
    });
  }
  await waitForHttp(flueUrl);

  let flueBase = opts.base;
  if (!flueBase) {
    const detected = await detectFlueBase(flueUrl);
    if (!detected) console.warn('flue-studio: could not detect the flue mount path; assuming "/". Pass --base if agents 404.');
    flueBase = detected ?? '/';
  }
  console.log(`flue-studio: flue API at ${flueUrl} (base ${flueBase})`);

  const uiDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ui');
  const app = createStudioApp({
    project,
    store,
    flueUrl,
    flueBase,
    headers: opts.headers,
    spawned: handle !== undefined,
    uiDir,
  });

  const server = serve({ fetch: app.fetch, port: opts.port }, () => {
    const url = `http://localhost:${opts.port}`;
    console.log(`flue-studio: running at ${url}`);
    if (opts.open) openBrowser(url);
  });

  const shutdown = () => {
    server.close();
    handle?.stop();
    store.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(`flue-studio: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
```

Note: `uiDir` resolves to `dist/ui` in the built package because tsup emits `dist/cli.js` and the UI builds into `dist/ui` (Task 9). When running from source via tsx, `src/ui` won't exist — the UI handler falls through, which is fine because in dev the UI runs on Vite's dev server.

- [ ] **Step 3: Smoke test against the real project**

Run (this is the first live end-to-end touch — expect UI 404s since no UI exists yet):

```bash
cd /Users/charca/Sites/experiments/flue-simple-agent
npx tsx /Users/charca/Sites/experiments/flue-studio/src/cli.ts --no-open --port 4983
```

Expected console output: project name, `flue dev` starting on a random port with `[flue]`-prefixed lines, base detected as `/api`, studio at http://localhost:4983.

Verify in a second terminal, then Ctrl-C the studio (flue dev must die with it):

```bash
curl -s http://localhost:4983/api/project | head -c 300   # JSON with healthy: true, flueBase: "/api"
curl -s http://localhost:4983/api/agents                  # charlie + scout, exposed: true
curl -s http://localhost:4983/api/workflows | head -c 500 # summarize + translate with schemas
```

If `detectFlueBase` picks the wrong base or agents don't list, STOP and debug (superpowers:systematic-debugging) before continuing.

- [ ] **Step 4: Typecheck, commit**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS

```bash
git add -A
git commit -m "feat: flue-studio CLI entry wiring spawn, detection, server, and shutdown"
```

---

### Task 9: UI scaffold — Vite, Tailwind v4, shadcn, router, shell

**Files:**
- Create: `ui/package.json`, `ui/vite.config.ts`, `ui/tsconfig.json`, `ui/index.html`, `ui/components.json`
- Create: `ui/src/main.tsx`, `ui/src/App.tsx`, `ui/src/index.css`, `ui/src/lib/api.ts`, `ui/src/lib/flue.ts`, `ui/src/components/Shell.tsx`
- shadcn generates: `ui/src/components/ui/*`, `ui/src/lib/utils.ts`

**Interfaces:**
- Consumes: `/api/*` DTOs via `src/shared/types.ts` (imported with a relative path from ui/src)
- Produces: `api` client object (`ui/src/lib/api.ts`), `flueClient` (`ui/src/lib/flue.ts`), `Shell` layout with rail; routes `/agents/:agentName/:sessionId?` and `/workflows/:workflowName/runs?/:runId?`; `npm --prefix ui run build` emits `dist/ui`

- [ ] **Step 1: Scaffold the Vite app**

`ui/package.json`:

```json
{
  "name": "flue-studio-ui",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "test": "vitest run"
  },
  "dependencies": {
    "@flue/react": "^1.0.0-beta.4",
    "@flue/sdk": "^1.0.0-beta.3",
    "@tailwindcss/vite": "^4.0.0",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "lucide-react": "^0.474.0",
    "radix-ui": "^1.1.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "react-markdown": "^9.0.0",
    "react-router": "^7.1.0",
    "remark-gfm": "^4.0.0",
    "tailwind-merge": "^3.0.0",
    "tailwindcss": "^4.0.0"
  },
  "devDependencies": {
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^4.3.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0",
    "vitest": "^3.0.0"
  }
}
```

`ui/vite.config.ts`:

```ts
import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  build: {
    outDir: '../dist/ui',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/api': 'http://localhost:4983',
      '/flue': 'http://localhost:4983',
    },
  },
});
```

`ui/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "baseUrl": ".",
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["src", "../src/shared"]
}
```

`ui/index.html`:

```html
<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>flue studio</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Run: `cd ui && npm install`

- [ ] **Step 2: Initialize shadcn and add components**

`ui/components.json` (write directly so `shadcn add` runs non-interactively):

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/index.css",
    "baseColor": "neutral",
    "cssVariables": true
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "iconLibrary": "lucide"
}
```

`ui/src/index.css` — start with the Tailwind v4 + shadcn base (shadcn add will extend it):

```css
@import "tailwindcss";
@import "tw-animate-css";
```

Run from `ui/`:

```bash
npx shadcn@latest add button input card scroll-area collapsible tabs badge separator textarea
npx shadcn@latest add message-scroller
```

Expected: components appear under `ui/src/components/ui/`, `ui/src/lib/utils.ts` created, `index.css` populated with theme variables. If `shadcn add` complains about missing Tailwind setup, run `npx shadcn@latest init --base-color neutral -y` first, then re-run the adds. If `message-scroller` is not found under that name, use the registry URL from https://ui.shadcn.com/docs/components/radix/message-scroller (the docs page names the exact add command) — worst case, copy `message-scroller.tsx` from the docs page into `ui/src/components/ui/`.

- [ ] **Step 3: Write api + flue clients and the shell**

`ui/src/lib/api.ts`:

```ts
import type { AgentDto, ProjectDto, RunDto, SessionDto, WorkflowDto } from '../../../src/shared/types.ts';

export type { AgentDto, ProjectDto, RunDto, SessionDto, WorkflowDto };

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => undefined);
  if (!res.ok) throw new Error((body as { error?: string } | undefined)?.error ?? `${res.status} ${input}`);
  return body as T;
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  project: () => request<ProjectDto>('/api/project'),
  agents: () => request<{ agents: AgentDto[] }>('/api/agents').then((r) => r.agents),
  workflows: () => request<{ workflows: WorkflowDto[] }>('/api/workflows').then((r) => r.workflows),
  sessions: (agent: string) => request<{ sessions: SessionDto[] }>(`/api/sessions?agent=${encodeURIComponent(agent)}`).then((r) => r.sessions),
  createSession: (agentName: string) => request<{ session: SessionDto }>('/api/sessions', json({ agentName })).then((r) => r.session),
  renameSession: (id: string, title: string) =>
    request<{ session: SessionDto }>(`/api/sessions/${id}`, { ...json({ title }), method: 'PATCH' }).then((r) => r.session),
  deleteSession: (id: string) => request<void>(`/api/sessions/${id}`, { method: 'DELETE' }),
  invokeWorkflow: (name: string, input: unknown) =>
    request<{ run: RunDto }>(`/api/workflows/${encodeURIComponent(name)}/runs`, json({ input })).then((r) => r.run),
  runs: (workflow: string) => request<{ runs: RunDto[] }>(`/api/runs?workflow=${encodeURIComponent(workflow)}`).then((r) => r.runs),
};
```

`ui/src/lib/flue.ts`:

```ts
import { createFlueClient } from '@flue/sdk';

// baseUrl targets the studio server's same-origin proxy. The bound fetch is
// required: the SDK calls its fetch reference as a method, which would
// otherwise detach fetch from window and throw "Illegal invocation".
export const flueClient = createFlueClient({
  baseUrl: '/flue',
  fetch: (...args) => globalThis.fetch(...args),
});
```

`ui/src/main.tsx`:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { FlueProvider } from '@flue/react';
import { flueClient } from './lib/flue.ts';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <FlueProvider client={flueClient}>
        <App />
      </FlueProvider>
    </BrowserRouter>
  </StrictMode>,
);
```

`ui/src/App.tsx` (placeholder pages get replaced in Tasks 10–11):

```tsx
import { Navigate, Route, Routes } from 'react-router';
import Shell from './components/Shell.tsx';

function Placeholder({ label }: { label: string }) {
  return <div className="p-8 text-muted-foreground">{label}</div>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/agents" replace />} />
        <Route path="/agents" element={<Placeholder label="Pick an agent" />} />
        <Route path="/agents/:agentName/:sessionId?" element={<Placeholder label="Agent chat (Task 10)" />} />
        <Route path="/workflows/:workflowName/runs?/:runId?" element={<Placeholder label="Workflow (Task 11)" />} />
      </Route>
    </Routes>
  );
}
```

`ui/src/components/Shell.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Bot, Workflow } from 'lucide-react';
import { api, type AgentDto, type ProjectDto, type WorkflowDto } from '../lib/api.ts';
import { cn } from '../lib/utils.ts';

export interface ShellContext {
  agents: AgentDto[];
  workflows: WorkflowDto[];
  project: ProjectDto | null;
}

export default function Shell() {
  const [agents, setAgents] = useState<AgentDto[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowDto[]>([]);
  const [project, setProject] = useState<ProjectDto | null>(null);

  useEffect(() => {
    api.agents().then(setAgents).catch(() => setAgents([]));
    api.workflows().then(setWorkflows).catch(() => setWorkflows([]));
    const poll = () => api.project().then(setProject).catch(() => setProject(null));
    poll();
    const t = setInterval(poll, 5000);
    return () => clearInterval(t);
  }, []);

  const item = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent',
      isActive && 'bg-accent font-medium',
    );

  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside className="flex w-56 shrink-0 flex-col border-r p-3">
        <div className="mb-4 px-2 font-semibold">
          flue studio
          {project && <div className="truncate text-xs font-normal text-muted-foreground">{project.name}</div>}
        </div>
        <div className="mb-1 px-2 text-xs font-medium uppercase text-muted-foreground">Agents</div>
        <nav className="mb-4 space-y-0.5">
          {agents.map((a) => (
            <NavLink key={a.name} to={`/agents/${a.name}`} className={item}>
              <Bot className="size-4" /> {a.name}
            </NavLink>
          ))}
        </nav>
        <div className="mb-1 px-2 text-xs font-medium uppercase text-muted-foreground">Workflows</div>
        <nav className="space-y-0.5">
          {workflows.map((w) => (
            <NavLink key={w.name} to={`/workflows/${w.name}`} className={item}>
              <Workflow className="size-4" /> {w.name}
            </NavLink>
          ))}
        </nav>
        {project && !project.healthy && (
          <div className="mt-auto rounded-md border border-destructive/50 bg-destructive/10 p-2 text-xs text-destructive">
            flue dev is not responding
          </div>
        )}
      </aside>
      <main className="min-w-0 flex-1 overflow-hidden">
        <Outlet context={{ agents, workflows, project } satisfies ShellContext} />
      </main>
    </div>
  );
}
```

- [ ] **Step 4: Verify dev and build**

Terminal A: `cd /Users/charca/Sites/experiments/flue-simple-agent && npx tsx /Users/charca/Sites/experiments/flue-studio/src/cli.ts --no-open`
Terminal B: `cd /Users/charca/Sites/experiments/flue-studio/ui && npm run dev`

Open http://localhost:5173 — expect the shell with `charlie`/`scout` under Agents and `summarize`/`translate` under Workflows.

Then: `cd /Users/charca/Sites/experiments/flue-studio && npm --prefix ui run build`
Expected: `dist/ui/index.html` exists. Restart the studio CLI... note it serves `src/ui` when run via tsx, so verify the built UI later via the packaged smoke test in Task 13; the Vite dev server is the dev path.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: UI scaffold with shell, routing, api client, and flue provider"
```

---

### Task 10: Sessions panel + chat view with parts rendering

**Files:**
- Create: `ui/src/pages/AgentPage.tsx`, `ui/src/components/chat/SessionList.tsx`, `ui/src/components/chat/ChatView.tsx`, `ui/src/components/chat/MessagePartView.tsx`, `ui/src/components/chat/Composer.tsx`
- Modify: `ui/src/App.tsx` (replace agent placeholder route)

**Interfaces:**
- Consumes: `api` (Task 9), `useFlueAgent` from `@flue/react` (`{ name, id, history: 'all' }` → `{ messages: UIMessage[], status, historyReady, error, sendMessage }`), `UIMessagePart` = `text | reasoning | dynamic-tool | file`, shadcn MessageScroller components, `ShellContext`
- Produces: working chat at `/agents/:agentName/:sessionId?`

- [ ] **Step 1: Implement SessionList**

`ui/src/components/chat/SessionList.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '../ui/button.tsx';
import { api, type SessionDto } from '../../lib/api.ts';
import { cn } from '../../lib/utils.ts';

export default function SessionList({ agentName, activeId }: { agentName: string; activeId?: string }) {
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const navigate = useNavigate();

  const refresh = () => api.sessions(agentName).then(setSessions).catch(() => setSessions([]));
  useEffect(() => {
    refresh();
  }, [agentName, activeId]);

  const createSession = async () => {
    const session = await api.createSession(agentName);
    navigate(`/agents/${agentName}/${session.id}`);
  };

  const rename = async (session: SessionDto) => {
    const title = window.prompt('Rename session', session.title ?? '');
    if (title === null || title.trim() === '') return;
    await api.renameSession(session.id, title.trim());
    refresh();
  };

  const remove = async (id: string) => {
    await api.deleteSession(id);
    if (id === activeId) navigate(`/agents/${agentName}`);
    else refresh();
  };

  return (
    <div className="flex h-full w-64 shrink-0 flex-col border-r">
      <div className="flex items-center justify-between border-b p-3">
        <span className="text-sm font-medium">{agentName}</span>
        <Button size="sm" variant="outline" onClick={createSession}>
          <Plus className="size-4" /> New
        </Button>
      </div>
      <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {sessions.map((s) => (
          <div key={s.id} className="group relative">
            <NavLink
              to={`/agents/${agentName}/${s.id}`}
              className={({ isActive }) =>
                cn('block truncate rounded-md px-2 py-1.5 pr-8 text-sm hover:bg-accent', isActive && 'bg-accent')
              }
            >
              {s.title ?? 'New session'}
              <span className="block text-xs text-muted-foreground">{new Date(s.updatedAt).toLocaleString()}</span>
            </NavLink>
            <span className="absolute right-1.5 top-2 hidden gap-1 group-hover:flex">
              <button className="text-muted-foreground hover:text-foreground" onClick={() => rename(s)} aria-label="Rename session">
                <Pencil className="size-4" />
              </button>
              <button className="text-muted-foreground hover:text-destructive" onClick={() => remove(s.id)} aria-label="Delete session">
                <Trash2 className="size-4" />
              </button>
            </span>
          </div>
        ))}
        {sessions.length === 0 && <p className="p-2 text-sm text-muted-foreground">No sessions yet.</p>}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Implement MessagePartView (markdown, reasoning toggle, tool cards, files)**

`ui/src/components/chat/MessagePartView.tsx`:

```tsx
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronRight, FileIcon, Wrench } from 'lucide-react';
import type { UIMessagePart } from '@flue/react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible.tsx';

export default function MessagePartView({ part }: { part: UIMessagePart }) {
  switch (part.type) {
    case 'text':
      return (
        <div className="prose prose-sm dark:prose-invert max-w-none [&_pre]:overflow-x-auto">
          <Markdown remarkPlugins={[remarkGfm]}>{part.text}</Markdown>
        </div>
      );
    case 'reasoning':
      return (
        <Collapsible className="my-1">
          <CollapsibleTrigger className="group flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ChevronRight className="size-3 transition-transform group-data-[state=open]:rotate-90" />
            {part.state === 'streaming' ? 'Thinking…' : 'Thought process'}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-1 whitespace-pre-wrap border-l-2 pl-3 text-xs text-muted-foreground">{part.text}</div>
          </CollapsibleContent>
        </Collapsible>
      );
    case 'dynamic-tool':
      return (
        <Collapsible className="my-1 rounded-md border bg-muted/30">
          <CollapsibleTrigger className="flex w-full items-center gap-2 p-2 text-xs font-medium">
            <Wrench className="size-3.5" />
            {part.toolName}
            <span className="ml-auto text-muted-foreground">
              {part.state === 'input-available' ? 'running…' : part.state === 'output-error' ? 'error' : 'done'}
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 p-2 pt-0 text-xs">
            <ToolJson label="Input" value={part.input} />
            {part.state === 'output-available' && <ToolJson label="Output" value={part.output} />}
            {part.state === 'output-error' && <div className="text-destructive">{part.errorText}</div>}
          </CollapsibleContent>
        </Collapsible>
      );
    case 'file':
      return (
        <a
          href={part.url}
          target="_blank"
          rel="noreferrer"
          className="my-1 inline-flex items-center gap-2 rounded-md border px-2 py-1 text-xs hover:bg-accent"
        >
          <FileIcon className="size-3.5" /> {part.mediaType}
        </a>
      );
    default:
      return null;
  }
}

function ToolJson({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <div className="mb-0.5 font-medium text-muted-foreground">{label}</div>
      <pre className="overflow-x-auto rounded bg-muted p-2">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}
```

- [ ] **Step 3: Implement Composer and ChatView**

`ui/src/components/chat/Composer.tsx`:

```tsx
import { useState } from 'react';
import { SendHorizonal } from 'lucide-react';
import { Button } from '../ui/button.tsx';
import { Textarea } from '../ui/textarea.tsx';

export default function Composer({ disabled, onSend }: { disabled: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState('');

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    setText('');
    onSend(trimmed);
  };

  return (
    <div className="flex items-end gap-2 border-t p-3">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="Message the agent… (Enter to send, Shift+Enter for newline)"
        rows={2}
        className="min-h-0 resize-none"
      />
      <Button onClick={submit} disabled={disabled || text.trim().length === 0} aria-label="Send">
        <SendHorizonal className="size-4" />
      </Button>
    </div>
  );
}
```

`ui/src/components/chat/ChatView.tsx` — adjust MessageScroller subcomponent names to whatever `ui/src/components/ui/message-scroller.tsx` actually exports (check the file after Task 9):

```tsx
import { useFlueAgent } from '@flue/react';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '../ui/message-scroller.tsx';
import { api } from '../../lib/api.ts';
import { cn } from '../../lib/utils.ts';
import Composer from './Composer.tsx';
import MessagePartView from './MessagePartView.tsx';

export default function ChatView({
  agentName,
  sessionId,
  sessionTitle,
}: {
  agentName: string;
  sessionId: string;
  sessionTitle: string | null;
}) {
  const agent = useFlueAgent({ name: agentName, id: sessionId, history: 'all' });
  const busy = agent.status === 'submitted' || agent.status === 'streaming' || agent.status === 'connecting';

  const send = async (text: string) => {
    if (sessionTitle === null && agent.messages.length === 0) {
      api.renameSession(sessionId, text.slice(0, 60)).catch(() => undefined);
    }
    await agent.sendMessage(text);
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <MessageScrollerProvider autoScroll>
        <MessageScroller className="min-h-0 flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent role="log" className="mx-auto max-w-3xl space-y-4 p-4">
              {!agent.historyReady && agent.messages.length === 0 && (
                <p className="text-center text-sm text-muted-foreground">Loading history…</p>
              )}
              {agent.historyReady && agent.messages.length === 0 && (
                <p className="text-center text-sm text-muted-foreground">
                  No messages yet — say hello. If this session had messages before, flue's local state may have been
                  cleared; the transcript lives in flue dev, not in studio.
                </p>
              )}
              {agent.messages.map((message) => (
                <MessageScrollerItem key={message.id} messageId={message.id} scrollAnchor={message.role === 'user'}>
                  <div
                    className={cn(
                      'rounded-lg px-3 py-2',
                      message.role === 'user' ? 'ml-12 bg-primary text-primary-foreground' : 'mr-12 bg-muted/40',
                    )}
                  >
                    {message.parts.map((part, i) => (
                      <MessagePartView key={i} part={part} />
                    ))}
                  </div>
                </MessageScrollerItem>
              ))}
              {agent.error && <p className="text-sm text-destructive">{agent.error.message}</p>}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
      <Composer disabled={busy} onSend={send} />
    </div>
  );
}
```

- [ ] **Step 4: Implement AgentPage and wire the route**

`ui/src/pages/AgentPage.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';
import { api, type SessionDto } from '../lib/api.ts';
import type { ShellContext } from '../components/Shell.tsx';
import SessionList from '../components/chat/SessionList.tsx';
import ChatView from '../components/chat/ChatView.tsx';

export default function AgentPage() {
  const { agentName = '', sessionId } = useParams();
  const { agents } = useOutletContext<ShellContext>();
  const [session, setSession] = useState<SessionDto | null>(null);

  useEffect(() => {
    setSession(null);
    if (sessionId) {
      api.sessions(agentName).then((all) => setSession(all.find((s) => s.id === sessionId) ?? null));
    }
  }, [agentName, sessionId]);

  const agent = agents.find((a) => a.name === agentName);

  return (
    <div className="flex h-full">
      <SessionList agentName={agentName} activeId={sessionId} />
      {agent && agent.exposed === false && (
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
          <p>
            Agent "{agentName}" has no <code>route</code> export, so flue dev does not expose it over HTTP.
            <br />
            Add <code>export const route</code> to <code>agents/{agentName}.ts</code> to chat with it here.
          </p>
        </div>
      )}
      {agent?.exposed !== false && sessionId && (
        <ChatView key={sessionId} agentName={agentName} sessionId={sessionId} sessionTitle={session?.title ?? null} />
      )}
      {agent?.exposed !== false && !sessionId && (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Select a session or create a new one.
        </div>
      )}
    </div>
  );
}
```

In `ui/src/App.tsx`, replace the agent placeholder route:

```tsx
import AgentPage from './pages/AgentPage.tsx';
// ...
<Route path="/agents/:agentName/:sessionId?" element={<AgentPage />} />
```

- [ ] **Step 5: Verify live against flue-simple-agent**

With the studio CLI and `ui npm run dev` both running (as in Task 9 Step 4), open http://localhost:5173/agents/charlie:

1. Create a session → lands on `/agents/charlie/<uuid>`
2. Send "hi" → response streams in; Charlie introduces himself; session title becomes "hi"
3. Expand "Thought process" → reasoning text appears (charlie has thinkingLevel medium)
4. Reload the page → transcript restores (historyReady path)
5. Delete the session → returns to the agent page

Note: flue-simple-agent's charlie/scout `route` middleware checks *their* D1 session store, so chatting may 401/404 through studio — that is that project's auth working as designed, and the error must surface in the chat UI (`agent.error`). For a clean end-to-end check, use the pirate/hermit **fixture project**: `cd test/fixtures/basic-project` needs `@flue/cli` installed locally, so instead temporarily comment out the `route` guard bodies in flue-simple-agent's agents (or verify with `scout` which may be unguarded). Whichever route you take, confirm: streaming text, reasoning toggle, error surfacing.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: agent chat with sessions, streaming, reasoning toggle, tool cards, and file parts"
```

---

### Task 11: Workflow pages — schema form, invocation, run view, history

**Files:**
- Create: `ui/src/lib/schema-form.ts`, `ui/src/pages/WorkflowPage.tsx`, `ui/src/components/workflows/RunForm.tsx`, `ui/src/components/workflows/RunList.tsx`, `ui/src/components/workflows/RunView.tsx`
- Modify: `ui/src/App.tsx`
- Test: `ui/src/lib/schema-form.test.ts`

**Interfaces:**
- Consumes: `WorkflowDto.inputSchema` (JSON Schema), `api.invokeWorkflow`, `api.runs`, `useFlueWorkflow({ runId })` → `{ events, logs, status, result, error }`
- Produces: `schemaToFields(schema: Record<string, unknown> | null): FieldSpec[] | null` where `FieldSpec = { key: string; type: 'string' | 'number' | 'boolean'; required: boolean }` — null means "not a flat object schema, show JSON editor only"; `buildInput(fields: FieldSpec[], values: Record<string, string | boolean>): Record<string, unknown>`

- [ ] **Step 1: Write the failing schema-form test**

`ui/src/lib/schema-form.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildInput, schemaToFields } from './schema-form.ts';

describe('schemaToFields', () => {
  it('maps a flat object schema to fields', () => {
    expect(
      schemaToFields({
        type: 'object',
        properties: { text: { type: 'string' }, times: { type: 'number' }, loud: { type: 'boolean' } },
        required: ['text'],
      }),
    ).toEqual([
      { key: 'text', type: 'string', required: true },
      { key: 'times', type: 'number', required: false },
      { key: 'loud', type: 'boolean', required: false },
    ]);
  });

  it('returns null for null, non-object, or nested schemas', () => {
    expect(schemaToFields(null)).toBeNull();
    expect(schemaToFields({ type: 'string' })).toBeNull();
    expect(
      schemaToFields({ type: 'object', properties: { nested: { type: 'object' } } }),
    ).toBeNull();
  });
});

describe('buildInput', () => {
  it('coerces values by field type and drops empty optionals', () => {
    const fields = schemaToFields({
      type: 'object',
      properties: { text: { type: 'string' }, times: { type: 'number' }, loud: { type: 'boolean' } },
      required: ['text'],
    })!;
    expect(buildInput(fields, { text: 'hi', times: '3', loud: true })).toEqual({ text: 'hi', times: 3, loud: true });
    expect(buildInput(fields, { text: 'hi', times: '', loud: false })).toEqual({ text: 'hi', loud: false });
  });
});
```

Run: `cd ui && npx vitest run src/lib/schema-form.test.ts`
Expected: FAIL — module not found

- [ ] **Step 2: Implement schema-form**

`ui/src/lib/schema-form.ts`:

```ts
export interface FieldSpec {
  key: string;
  type: 'string' | 'number' | 'boolean';
  required: boolean;
}

const PRIMITIVES = new Set(['string', 'number', 'boolean']);

export function schemaToFields(schema: Record<string, unknown> | null): FieldSpec[] | null {
  if (!schema || schema.type !== 'object') return null;
  const properties = schema.properties as Record<string, { type?: unknown }> | undefined;
  if (!properties) return null;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  const fields: FieldSpec[] = [];
  for (const [key, prop] of Object.entries(properties)) {
    if (typeof prop.type !== 'string' || !PRIMITIVES.has(prop.type)) return null;
    fields.push({ key, type: prop.type as FieldSpec['type'], required: required.has(key) });
  }
  return fields;
}

export function buildInput(fields: FieldSpec[], values: Record<string, string | boolean>): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = values[field.key];
    if (field.type === 'boolean') {
      input[field.key] = raw === true;
    } else if (typeof raw === 'string' && raw !== '') {
      input[field.key] = field.type === 'number' ? Number(raw) : raw;
    }
  }
  return input;
}
```

Run: `cd ui && npx vitest run src/lib/schema-form.test.ts`
Expected: PASS

- [ ] **Step 3: Implement RunForm, RunList, RunView**

`ui/src/components/workflows/RunForm.tsx`:

```tsx
import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.tsx';
import { Textarea } from '../ui/textarea.tsx';
import { buildInput, schemaToFields } from '../../lib/schema-form.ts';
import type { WorkflowDto } from '../../lib/api.ts';

export default function RunForm({ workflow, onRun }: { workflow: WorkflowDto; onRun: (input: unknown) => Promise<void> }) {
  const fields = useMemo(() => schemaToFields(workflow.inputSchema), [workflow.inputSchema]);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [json, setJson] = useState('{}');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (input: unknown) => {
    setError(null);
    setBusy(true);
    try {
      await onRun(input);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'run failed');
    } finally {
      setBusy(false);
    }
  };

  const runJson = () => {
    try {
      run(JSON.parse(json));
    } catch {
      setError('Input is not valid JSON');
    }
  };

  const missingRequired = fields?.some((f) => f.required && f.type !== 'boolean' && !values[f.key]) ?? false;

  return (
    <div className="space-y-3">
      <Tabs defaultValue={fields ? 'form' : 'json'}>
        {fields && (
          <TabsList>
            <TabsTrigger value="form">Form</TabsTrigger>
            <TabsTrigger value="json">JSON</TabsTrigger>
          </TabsList>
        )}
        {fields && (
          <TabsContent value="form" className="space-y-3">
            {fields.map((f) => (
              <label key={f.key} className="block text-sm">
                <span className="mb-1 block font-medium">
                  {f.key}
                  {f.required && <span className="text-destructive"> *</span>}
                  <span className="ml-1 text-xs text-muted-foreground">({f.type})</span>
                </span>
                {f.type === 'boolean' ? (
                  <input
                    type="checkbox"
                    checked={values[f.key] === true}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.checked }))}
                  />
                ) : (
                  <Input
                    type={f.type === 'number' ? 'number' : 'text'}
                    value={(values[f.key] as string) ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                )}
              </label>
            ))}
            <Button disabled={busy || missingRequired} onClick={() => run(buildInput(fields, values))}>
              <Play className="size-4" /> Run
            </Button>
          </TabsContent>
        )}
        <TabsContent value="json" className="space-y-3">
          <Textarea value={json} onChange={(e) => setJson(e.target.value)} rows={6} className="font-mono text-xs" />
          <Button disabled={busy} onClick={runJson}>
            <Play className="size-4" /> Run
          </Button>
        </TabsContent>
      </Tabs>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
```

`ui/src/components/workflows/RunList.tsx`:

```tsx
import { NavLink } from 'react-router';
import type { RunDto } from '../../lib/api.ts';
import { cn } from '../../lib/utils.ts';

export default function RunList({ workflowName, runs, activeRunId }: { workflowName: string; runs: RunDto[]; activeRunId?: string }) {
  return (
    <div className="space-y-0.5">
      <div className="mb-1 text-xs font-medium uppercase text-muted-foreground">Previous runs</div>
      {runs.map((r) => (
        <NavLink
          key={r.runId}
          to={`/workflows/${workflowName}/runs/${r.runId}`}
          className={cn(
            'block truncate rounded-md px-2 py-1.5 text-sm hover:bg-accent',
            r.runId === activeRunId && 'bg-accent',
          )}
        >
          <span className="font-mono text-xs">{r.runId.slice(0, 12)}</span>
          <span className="block text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</span>
        </NavLink>
      ))}
      {runs.length === 0 && <p className="text-sm text-muted-foreground">No runs yet.</p>}
    </div>
  );
}
```

`ui/src/components/workflows/RunView.tsx`:

```tsx
import { useFlueWorkflow } from '@flue/react';
import { Badge } from '../ui/badge.tsx';

const STATUS_STYLE: Record<string, string> = {
  running: 'bg-blue-500/15 text-blue-600',
  completed: 'bg-green-500/15 text-green-600',
  errored: 'bg-red-500/15 text-red-600',
};

export default function RunView({ runId }: { runId: string }) {
  const run = useFlueWorkflow({ runId });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="font-mono text-sm">{runId}</span>
        <Badge className={STATUS_STYLE[run.status] ?? ''} variant="secondary">
          {run.status}
        </Badge>
      </div>

      {run.result !== undefined && run.result !== null && (
        <section>
          <h3 className="mb-1 text-sm font-medium">Result</h3>
          <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(run.result, null, 2)}</pre>
        </section>
      )}
      {run.error != null && (
        <section>
          <h3 className="mb-1 text-sm font-medium text-destructive">Error</h3>
          <pre className="overflow-x-auto rounded-md bg-destructive/10 p-3 text-xs text-destructive">
            {JSON.stringify(run.error, null, 2)}
          </pre>
        </section>
      )}

      <section>
        <h3 className="mb-1 text-sm font-medium">Events</h3>
        <div className="max-h-96 space-y-1 overflow-y-auto rounded-md border p-2">
          {run.events.map((event, i) => (
            <div key={i} className="flex gap-2 text-xs">
              <span className="shrink-0 text-muted-foreground">{new Date(event.timestamp).toLocaleTimeString()}</span>
              <span className="shrink-0 font-mono font-medium">{event.type}</span>
              <span className="truncate text-muted-foreground">{eventSummary(event)}</span>
            </div>
          ))}
          {run.events.length === 0 && <p className="text-xs text-muted-foreground">Waiting for events…</p>}
        </div>
      </section>
    </div>
  );
}

function eventSummary(event: Record<string, unknown> & { type: string }): string {
  switch (event.type) {
    case 'log':
      return `[${String(event.level)}] ${String(event.message)}`;
    case 'text_delta':
      return String(event.text);
    case 'tool_start':
    case 'tool':
      return String(event.toolName);
    case 'run_end':
      return event.isError ? 'failed' : 'completed';
    default:
      return '';
  }
}
```

- [ ] **Step 4: Implement WorkflowPage and wire the route**

`ui/src/pages/WorkflowPage.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router';
import { api, type RunDto } from '../lib/api.ts';
import type { ShellContext } from '../components/Shell.tsx';
import RunForm from '../components/workflows/RunForm.tsx';
import RunList from '../components/workflows/RunList.tsx';
import RunView from '../components/workflows/RunView.tsx';

export default function WorkflowPage() {
  const { workflowName = '', runId } = useParams();
  const { workflows } = useOutletContext<ShellContext>();
  const [runs, setRuns] = useState<RunDto[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    api.runs(workflowName).then(setRuns).catch(() => setRuns([]));
  }, [workflowName, runId]);

  const workflow = workflows.find((w) => w.name === workflowName);
  if (!workflow) return null;

  const onRun = async (input: unknown) => {
    const run = await api.invokeWorkflow(workflowName, input);
    navigate(`/workflows/${workflowName}/runs/${run.runId}`);
  };

  return (
    <div className="flex h-full">
      <div className="w-72 shrink-0 space-y-4 overflow-y-auto border-r p-3">
        <div>
          <h2 className="mb-2 text-sm font-medium">{workflowName}</h2>
          {workflow.exposed === false ? (
            <p className="text-sm text-muted-foreground">
              This workflow has no <code>route</code> export, so flue dev does not expose it over HTTP. Add{' '}
              <code>export const route</code> to run it from studio.
            </p>
          ) : (
            <RunForm workflow={workflow} onRun={onRun} />
          )}
        </div>
        <RunList workflowName={workflowName} runs={runs} activeRunId={runId} />
      </div>
      <div className="min-w-0 flex-1 overflow-y-auto p-4">
        {runId ? (
          <RunView key={runId} runId={runId} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Run the workflow or select a previous run.
          </div>
        )}
        {runId && workflow.runsExposed === false && (
          <p className="mt-2 text-xs text-muted-foreground">
            Note: this workflow has no <code>runs</code> export, so run events may not be readable over HTTP.
          </p>
        )}
      </div>
    </div>
  );
}
```

In `ui/src/App.tsx`, replace the workflow placeholder route:

```tsx
import WorkflowPage from './pages/WorkflowPage.tsx';
// ...
<Route path="/workflows/:workflowName/runs?/:runId?" element={<WorkflowPage />} />
```

- [ ] **Step 5: Verify live**

Against flue-simple-agent (studio CLI + ui dev server running): open http://localhost:5173/workflows/summarize —

1. Form tab shows a `text` field (required, string) generated from the valibot schema
2. Enter text, Run → navigates to the run view, status goes running → completed, events stream in, Result shows `{ summary: ... }`
3. The run appears in "Previous runs"; clicking it later reloads its record and events
4. JSON tab accepts `{"text":"..."}` as an alternative input path

(If summarize's `route`/`runs` middleware requires the identity header, restart studio with `--header 'Authorization: Bearer test-user'` — this exercises the headers pass-through.)

- [ ] **Step 6: Run all tests, commit**

Run: `npx vitest run && cd ui && npx vitest run && npx tsc -b; cd ..`
Expected: PASS

```bash
git add -A
git commit -m "feat: workflow run forms, live run view with events, and run history"
```

---

### Task 12: Packaging, npx smoke test, README

**Files:**
- Modify: `package.json` (verify files/bin), `tsup.config.ts` (if needed)
- Create: `README.md`

**Interfaces:**
- Produces: an installable tarball where `npx flue-studio` works in a real flue project

- [ ] **Step 1: Build and pack**

```bash
cd /Users/charca/Sites/experiments/flue-studio
npm run build
ls dist        # expect: cli.js + ui/
npm pack
```

Expected: `flue-studio-0.1.0.tgz` containing `dist/cli.js` and `dist/ui/**`. Check with `tar -tzf flue-studio-0.1.0.tgz | head -20`. If `dist/ui` is missing from the tarball, `files: ["dist"]` covers it only when the UI build ran — ensure `npm run build` ran both steps.

- [ ] **Step 2: Smoke test via npx in a real project**

```bash
cd /Users/charca/Sites/experiments/flue-simple-agent
npx /Users/charca/Sites/experiments/flue-studio/flue-studio-0.1.0.tgz --no-open --port 4983
```

Then verify the **built** UI (no Vite this time): open http://localhost:4983 —

1. Shell renders with agents and workflows
2. Chat round-trip works (same caveats as Task 10 Step 5)
3. Workflow run round-trip works
4. Ctrl-C kills both studio and the spawned flue dev

If the SPA fallback serves blank pages for deep links like `/agents/charlie`, debug `createUiHandler` — the built `index.html` must load assets by absolute path (`/assets/...`), which Vite does by default.

- [ ] **Step 3: Write the README**

`README.md`:

```markdown
# flue-studio

Local web UI for [flue](https://flueframework.com) projects: chat with your agents and run your workflows.

## Usage

    cd your-flue-project
    npx flue-studio

Studio finds `flue.config.ts`, starts `flue dev` for you, and opens http://localhost:4983.

## Flags

| Flag | Meaning |
| --- | --- |
| `--port <n>` | Studio port (default 4983) |
| `--url <url>` | Attach to an already-running `flue dev` instead of spawning one |
| `--base <path>` | Path where `flue()` is mounted (default: auto-detect `/` then `/api`) |
| `--header "Name: value"` | Extra header sent to the flue server (repeatable) — for route middleware that expects identity headers |
| `--no-open` | Don't open the browser |

## Notes

- Sessions and run history live in `.flue-studio/studio.db` (sqlite, self-gitignored). Transcripts and run
  records live in flue's own durable storage; studio only indexes them.
- Agents and workflows without a `route` export are not exposed over HTTP by `flue dev`; studio lists them
  and explains how to enable them.
- Requires Node >= 22.19.

## Development

    npm install && npm --prefix ui install
    npm test                 # server tests
    npm --prefix ui test     # ui tests
    npm run build            # dist/cli.js + dist/ui
```

- [ ] **Step 4: Final check and commit**

Run: `npx vitest run && npx tsc --noEmit && npm --prefix ui test`
Expected: PASS

```bash
git add -A
git commit -m "chore: packaging, npx smoke test fixes, and README"
```

---

## Verification checklist (after all tasks)

- `npx vitest run` green; `npm --prefix ui test` green; `npx tsc --noEmit` clean in both roots
- `npx flue-studio` (via tarball) in `flue-simple-agent`: chat streams with reasoning toggle; workflow run form generated from schema; run history persists across studio restarts; Ctrl-C leaves no orphan `flue dev` process (`ps aux | grep flue`)
- `.flue-studio/` appears in the target project with `studio.db` and a self-excluding `.gitignore`
- Kill flue dev manually while studio runs → UI banner "flue dev is not responding" appears within 5s
