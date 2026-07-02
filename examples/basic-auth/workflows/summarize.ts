import {
  defineAgent,
  defineWorkflow,
  type WorkflowRouteHandler,
  type WorkflowRunsHandler,
} from '@flue/runtime';
import * as v from 'valibot';
import { requireBearer } from '../lib/auth.ts';

export const route: WorkflowRouteHandler = requireBearer;
export const runs: WorkflowRunsHandler = requireBearer;

export default defineWorkflow({
  agent: defineAgent(() => ({ model: 'anthropic/claude-haiku-4-5' })),
  input: v.object({ text: v.string() }),
  output: v.object({ summary: v.string() }),
  async run({ harness, input }) {
    const session = await harness.session();
    const response = await session.prompt(
      `Summarize the following text in 2-3 clear sentences. Return only the summary.\n\n${input.text}`,
    );
    return { summary: response.text };
  },
});
