# with-tools

One agent with two custom `defineTool` tools (no network, no state):

- **roll_dice** — `{ sides, count }` → individual rolls + total
- **flip_coin** — no inputs → heads/tails

Try: "roll 3d20 for my attack" or "flip a coin" — studio renders each call as a
collapsible tool card with input and output.

## Run

    npm install
    cp .env.example .env   # add your ANTHROPIC_API_KEY
    npx flue-studio
