import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import { PANTRY } from '../lib/pantry.ts';

export const pantryLookup = defineTool({
  name: 'pantry_lookup',
  description: 'Check whether ingredients are in the pantry and in what quantity. Pass ingredient names.',
  input: v.object({
    ingredients: v.pipe(v.array(v.string()), v.minLength(1), v.description('Ingredient names to check')),
  }),
  output: v.object({
    found: v.record(v.string(), v.string()),
    missing: v.array(v.string()),
  }),
  async run({ input }) {
    const found: Record<string, string> = {};
    const missing: string[] = [];
    for (const raw of input.ingredients) {
      const key = raw.toLowerCase().trim();
      if (PANTRY[key]) found[key] = PANTRY[key];
      else missing.push(key);
    }
    return { found, missing };
  },
});
