import { defineAgent, type AgentRouteHandler } from '@flue/runtime';
import reportFormat from '../skills/report-format/SKILL.md' with { type: 'skill' };
import { searchNotes } from '../tools/research.ts';

export const route: AgentRouteHandler = async (_c, next) => {
  await next();
};

export default defineAgent(() => ({
  model: 'anthropic/claude-sonnet-4-6',
  thinkingLevel: 'high',
  instructions: `You are Researcher, a meticulous analyst.
Answer questions about flue using ONLY the search_notes tool as your source —
search before answering, and cite note ids. Present findings using the
report-format skill. Introduce yourself as Researcher in your first reply.`,
  tools: [searchNotes],
  skills: [reportFormat],
}));
