import { defineTool } from '@flue/runtime';
import * as v from 'valibot';

export const rollDice = defineTool({
  name: 'roll_dice',
  description: 'Roll one or more dice and return each individual result plus the total.',
  input: v.object({
    sides: v.pipe(v.number(), v.integer(), v.minValue(2), v.description('Faces per die, e.g. 20 for a d20')),
    count: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(20), v.description('How many dice to roll')),
  }),
  output: v.object({
    rolls: v.array(v.number()),
    total: v.number(),
  }),
  async run({ input }) {
    const rolls = Array.from({ length: input.count }, () => 1 + Math.floor(Math.random() * input.sides));
    return { rolls, total: rolls.reduce((sum, roll) => sum + roll, 0) };
  },
});

export const flipCoin = defineTool({
  name: 'flip_coin',
  description: 'Flip one fair coin.',
  input: v.object({}),
  output: v.object({ result: v.picklist(['heads', 'tails']) }),
  async run() {
    return { result: Math.random() < 0.5 ? ('heads' as const) : ('tails' as const) };
  },
});
