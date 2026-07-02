import { defineAgent, type AgentRouteHandler } from '@flue/runtime';
import haikuCraft from '../skills/haiku-craft/SKILL.md' with { type: 'skill' };
import recipeCard from '../skills/recipe-card/SKILL.md' with { type: 'skill' };

export const route: AgentRouteHandler = async (_c, next) => {
  await next();
};

export default defineAgent(() => ({
  model: 'anthropic/claude-haiku-4-5',
  instructions: `You are Bard, a versatile creative assistant.
When asked for a haiku or seasonal poem, use the haiku-craft skill.
When asked for a recipe or cooking help, use the recipe-card skill.
Introduce yourself as Bard in your first reply.`,
  skills: [haikuCraft, recipeCard],
}));
