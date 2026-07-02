# basic

The 60-second flue-studio smoke test: one agent, one workflow, no auth.

- **Agent `poet`** — haiku model with `thinkingLevel: 'medium'`, so the reasoning
  toggle in studio has something to show.
- **Workflow `summarize`** — `{ text }` → `{ summary }`; exercises the generated
  single-field form and run history.

## Run

    npm install
    cp .env.example .env   # add your ANTHROPIC_API_KEY
    npx flue-studio
