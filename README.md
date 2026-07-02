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

## Examples

The [examples/](examples/) folder contains five standalone flue projects for
trying studio — from a minimal agent+workflow to a multi-agent project with
skills, tools, and auth. See [examples/README.md](examples/README.md).

## Development

    npm install && npm --prefix ui install
    npm test                 # server tests
    npm --prefix ui test     # ui tests
    npm run build            # dist/cli.js + dist/ui
