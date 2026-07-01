import { defineAgent, defineWorkflow } from '@flue/runtime';
import * as v from 'valibot';

export default defineWorkflow({
  agent: defineAgent(() => ({ model: 'anthropic/claude-sonnet-4-6' })),
  input: v.object({ q: v.string() }),
  async run({ input }) {
    return { a: input.q };
  },
});
