# flue-studio examples/ — Design

**Date:** 2026-07-02
**Status:** Approved

## Purpose

An `examples/` folder of five standalone flue projects used to test flue-studio against known configurations — from a 60-second smoke test to a multi-agent project with skills, tools, and varied workflow schemas.

## Decisions

| Decision | Choice |
|---|---|
| Structure | Standalone packages (Approach A): each example has its own `package.json`, installed independently — resolves flue the way a real user project would. No npm workspaces. |
| Target | `node` for all five (lightest install, fastest boot; cloudflare coverage already exists via flue-simple-agent) |
| Flue versions | `@flue/cli` + `@flue/runtime` `^1.0.0-beta.9`, `valibot ^1` |
| Models | `anthropic/claude-haiku-4-5` everywhere except `full`'s researcher (`anthropic/claude-sonnet-4-6`) |
| Tests | None inside examples (they are fixtures); each gets a live boot verification during implementation |

## Layout

```
examples/
├── README.md            # matrix: example → studio features exercised, quickstart
├── basic/
├── basic-auth/
├── with-skills/
├── with-tools/
└── full/
```

Common to every example:

- `flue.config.ts` — `defineConfig({ target: 'node' })`
- `package.json` — private, `type: module`, deps above, `scripts: { dev: "flue dev" }`
- `.env.example` — `ANTHROPIC_API_KEY=`
- `README.md` — what studio feature this exercises + exact run commands
- Agents export a pass-through `route` (except where auth is the point); workflows export `route` + `runs`

## The five examples

### 1. basic
- Agent `poet`: haiku model, `thinkingLevel: 'medium'` (feeds the reasoning toggle), instructions to answer in short poems.
- Workflow `summarize`: input `v.object({ text: v.string() })` → output `{ summary }`.
- Exercises: discovery, chat, streaming, reasoning toggle, generated single-field form, run history.

### 2. basic-auth
- Agent `guard` + workflow `summarize`, same shapes as basic.
- All `route`/`runs` exports require `Authorization: Bearer <token>`; expected token read from `process.env.EXAMPLE_TOKEN ?? 'letmein'`. Shared helper `lib/auth.ts`. No session store — header alone suffices.
- README shows both runs: without `--header` (401s surface in the UI) and with `npx flue-studio --header 'Authorization: Bearer letmein'`.
- Exercises: the `--header` pass-through on chat, workflow invocation, and run reads; UI error surfacing.

### 3. with-skills
- Agent `bard` with two skills attached via `import x from '../skills/<name>/SKILL.md' with { type: 'skill' }`:
  - `skills/haiku-craft/` — SKILL.md + `references/rules.md`; composing haiku per the rules file.
  - `skills/recipe-card/` — SKILL.md defining a structured recipe output format.
- Agent instructions point at the skills so "write me a haiku about the sea" visibly invokes one.
- Exercises: skill invocation visible in the transcript; discovery's degraded path (see Known caveat).

### 4. with-tools
- Agent `gamemaster` with two `defineTool` tools (no network, no state):
  - `roll_dice` — input `{ sides: number, count: number }`, returns random rolls (visibly nondeterministic).
  - `flip_coin` — empty input schema, returns heads/tails (exercises the no-input tool card).
- Exercises: dynamic-tool cards (input/output rendering, running→done states).

### 5. full
- Agent `researcher`: sonnet-4-6, `thinkingLevel: 'high'`, tool `search_notes` (searches a small in-file corpus), skill `report-format`.
- Agent `chef`: haiku, tool `pantry_lookup` (in-file pantry data), skill `recipe-card`.
- Three workflows with distinct input schemas to exercise form generation:
  - `summarize` — `{ text: string }`
  - `translate` — `{ text: string, language: string }`
  - `plan-menu` — `{ guests: number, vegetarian: boolean, cuisine?: string }` (number + boolean + optional field)
- Exercises: multi-agent rail, per-agent sessions, skills + tools together, all form field types, multiple run histories.

## Repo integration

- Root `.gitignore` additions: `examples/*/node_modules/`, `examples/*/.env`, `examples/*/.flue-studio/`, `examples/*/dist/`
- npm tarball unaffected (`files: ["dist"]` already excludes examples)
- Root `README.md` gains an Examples section pointing at `examples/README.md`

## Known caveat (documented in examples/README.md)

`with-skills` and `full` agents use the `with { type: 'skill' }` import attribute, which studio's jiti-based discovery cannot import; those agents list with exposure "unknown" (`exposed: null`) rather than `true`. Chat works regardless. A discovery fallback (regex-scan module source for `export const route` when import throws) is a possible future improvement — out of scope here.

## Verification

Per example, during implementation: `npm install`, `npx flue-studio --no-open` (via tsx or tarball) from the example directory, then confirm: agents/workflows appear, one chat message streams (with `--header` where applicable), one workflow run completes and lands in history. `full` additionally: form renders number/boolean/optional fields; both agents chat; tool card and skill use visible in transcripts.
