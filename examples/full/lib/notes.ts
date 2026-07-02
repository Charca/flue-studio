export interface Note {
  id: string;
  title: string;
  body: string;
}

export const NOTES: Note[] = [
  { id: 'n1', title: 'Flue overview', body: 'Flue is a TypeScript framework for building AI agents with durable state, deployable to Node.js or Cloudflare Workers.' },
  { id: 'n2', title: 'Flue workflows', body: 'Workflows are finite, inspectable operations around agents: validated input, a run function with harness access, validated output.' },
  { id: 'n3', title: 'Flue studio', body: 'flue-studio is a local web UI: chat with agents in persistent sessions and run workflows with generated forms and run history.' },
  { id: 'n4', title: 'Agent exposure', body: 'Agents and workflows opt into HTTP transport by exporting route middleware; flue dev does not expose route-less modules.' },
  { id: 'n5', title: 'Skills', body: 'Skills are SKILL.md packages attached to agents; tools are typed functions the model can call with validated input.' },
];
