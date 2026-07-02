import {
  defineAgent,
  defineWorkflow,
  type WorkflowRouteHandler,
  type WorkflowRunsHandler,
} from '@flue/runtime';
import * as v from 'valibot';

export const route: WorkflowRouteHandler = async (_c, next) => {
  await next();
};
export const runs: WorkflowRunsHandler = async (_c, next) => {
  await next();
};

export default defineWorkflow({
  agent: defineAgent(() => ({ model: 'anthropic/claude-haiku-4-5' })),
  input: v.object({
    text: v.string(),
    language: v.pipe(v.string(), v.description('Target language, e.g. Spanish')),
  }),
  output: v.object({ translation: v.string() }),
  async run({ harness, input }) {
    const session = await harness.session();
    const response = await session.prompt(
      `Translate the following text to ${input.language}. Return only the translation.\n\n${input.text}`,
    );
    return { translation: response.text };
  },
});
