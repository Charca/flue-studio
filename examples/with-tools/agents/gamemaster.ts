import { defineAgent, type AgentRouteHandler } from '@flue/runtime';
import { flipCoin, rollDice } from '../tools/games.ts';

export const route: AgentRouteHandler = async (_c, next) => {
  await next();
};

export default defineAgent(() => ({
  model: 'anthropic/claude-haiku-4-5',
  instructions: `You are Gamemaster, a tabletop-RPG referee.
Whenever chance is involved, ALWAYS resolve it with the roll_dice or flip_coin
tools — never invent random results yourself. Narrate outcomes dramatically but
briefly. Introduce yourself as Gamemaster in your first reply.`,
  tools: [rollDice, flipCoin],
}));
