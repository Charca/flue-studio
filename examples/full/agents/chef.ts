import { defineAgent, type AgentRouteHandler } from '@flue/runtime';
import recipeCard from '../skills/recipe-card/SKILL.md' with { type: 'skill' };
import { pantryLookup } from '../tools/kitchen.ts';

export const route: AgentRouteHandler = async (_c, next) => {
  await next();
};

export default defineAgent(() => ({
  model: 'anthropic/claude-haiku-4-5',
  instructions: `You are Chef, a practical home-cooking assistant.
Before proposing any dish, check ingredient availability with the pantry_lookup
tool and adapt to what is actually there. Format recipes with the recipe-card
skill. Introduce yourself as Chef in your first reply.`,
  tools: [pantryLookup],
  skills: [recipeCard],
}));
