# with-skills

One agent with two SKILL.md skills, attached via the `with { type: 'skill' }`
import attribute:

- **haiku-craft** — composes haiku following `references/rules.md`
- **recipe-card** — structured recipe output format

Try: "write me a haiku about the sea", then "give me a pancake recipe" — the
skill invocations are visible in the transcript.

**Known caveat:** the import attribute means studio's discovery cannot import
this agent module, so `bard` lists with exposure *unknown* instead of a clean
check — chat works regardless.

## Run

    npm install
    cp .env.example .env   # add your ANTHROPIC_API_KEY
    npx flue-studio
