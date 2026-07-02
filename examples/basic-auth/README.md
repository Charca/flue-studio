# basic-auth

Same shape as `basic`, but every agent and workflow route requires
`Authorization: Bearer <EXAMPLE_TOKEN>` (default token: `letmein`).
Exercises flue-studio's `--header` flag and its error surfacing.

## Run

    npm install
    cp .env.example .env   # add your ANTHROPIC_API_KEY

Without the header — chat and workflow runs fail with 401s surfaced in the UI:

    npx flue-studio

With the header — everything works:

    npx flue-studio --header "Authorization: Bearer letmein"

Change the token by setting EXAMPLE_TOKEN in .env.
