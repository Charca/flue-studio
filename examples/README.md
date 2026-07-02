# flue-studio examples

Standalone flue projects for testing flue-studio. Each is self-contained:

    cd examples/<name>
    npm install
    cp .env.example .env   # add your ANTHROPIC_API_KEY
    npx flue-studio

| Example | Contents | Studio features exercised |
| --- | --- | --- |
| [basic](basic/) | 1 agent, 1 workflow | discovery, chat, streaming, reasoning toggle, generated form, run history |
| [basic-auth](basic-auth/) | basic + Bearer auth on every route | `--header` pass-through, 401 surfacing (default token: `letmein`) |
| [with-skills](with-skills/) | agent with 2 SKILL.md skills | skill invocations in the transcript; discovery's exposure-unknown path |
| [with-tools](with-tools/) | agent with 2 `defineTool` tools | dynamic-tool cards (input/output, running→done) |
| [full](full/) | 2 agents (skills+tools each), 3 workflows | multi-agent rail, per-agent sessions, number/boolean/optional form fields |

**Note on skills:** agents that attach skills via `import ... with { type: 'skill' }`
list with exposure *unknown* in studio (discovery can't import those modules);
chat and workflows work regardless.
