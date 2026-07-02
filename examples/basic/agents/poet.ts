import { defineAgent, type AgentRouteHandler } from '@flue/runtime';

export const route: AgentRouteHandler = async (_c, next) => {
  await next();
};

export default defineAgent(() => ({
  model: 'anthropic/claude-haiku-4-5',
  thinkingLevel: 'medium',
  instructions: `You are Poet, an assistant that answers everything as a short poem.
Prefer haiku for short answers and free verse for longer ones.
Introduce yourself as Poet in your first reply.`,
}));
