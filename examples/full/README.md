# full

The kitchen-sink example: two agents with distinct skills and tools, and three
workflows with different input schemas.

| Agent | Model | Tool | Skill |
| --- | --- | --- | --- |
| `researcher` | sonnet-4-6, thinking **high** | `search_notes` (local corpus) | `report-format` |
| `chef` | haiku-4-5 | `pantry_lookup` (local pantry) | `recipe-card` |

| Workflow | Input schema (exercises) |
| --- | --- |
| `summarize` | `{ text: string }` |
| `translate` | `{ text: string, language: string }` |
| `plan-menu` | `{ guests: number, vegetarian: boolean, cuisine?: string }` |

Try: ask researcher "what is flue studio?" (tool + skill + deep reasoning), ask
chef "what can I make with what's in the pantry?", and run `plan-menu` from the
generated form (number, checkbox, and optional text fields).

**Known caveat:** skill import attributes keep studio's discovery from importing
the agent modules, so both agents list with exposure *unknown* — chat works.

## Run

    npm install
    cp .env.example .env   # add your ANTHROPIC_API_KEY
    npx flue-studio
