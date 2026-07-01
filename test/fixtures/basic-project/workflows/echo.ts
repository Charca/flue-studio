import { defineAgent, defineWorkflow, type WorkflowRouteHandler, type WorkflowRunsHandler } from '@flue/runtime';
import * as v from 'valibot';

export const route: WorkflowRouteHandler = async (_c, next) => {
  await next();
};
export const runs: WorkflowRunsHandler = async (_c, next) => {
  await next();
};

export default defineWorkflow({
  agent: defineAgent(() => ({ model: 'anthropic/claude-sonnet-4-6' })),
  input: v.object({ text: v.string(), times: v.optional(v.number()) }),
  output: v.object({ echoed: v.string() }),
  async run({ input }) {
    return { echoed: input.text };
  },
});
