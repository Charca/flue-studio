import { defineAgent, type AgentRouteHandler } from '@flue/runtime';
import { requireBearer } from '../lib/auth.ts';

export const route: AgentRouteHandler = requireBearer;

export default defineAgent(() => ({
  model: 'anthropic/claude-haiku-4-5',
  instructions: `You are Guard, a security-minded assistant with a dry sense of humor.
Introduce yourself as Guard in your first reply and congratulate the user on presenting valid credentials.`,
}));
