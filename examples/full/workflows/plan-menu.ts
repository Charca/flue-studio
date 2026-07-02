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
    guests: v.pipe(v.number(), v.integer(), v.minValue(1), v.description('Number of guests')),
    vegetarian: v.boolean(),
    cuisine: v.optional(v.pipe(v.string(), v.description('Preferred cuisine, e.g. Italian'))),
  }),
  output: v.object({ menu: v.string() }),
  async run({ harness, input }) {
    const session = await harness.session();
    const constraints = [
      `${input.guests} guests`,
      input.vegetarian ? 'strictly vegetarian' : 'no dietary restriction',
      input.cuisine ? `${input.cuisine} cuisine` : 'any cuisine',
    ].join(', ');
    const response = await session.prompt(
      `Plan a three-course dinner menu for ${constraints}. One line per course: starter, main, dessert.`,
    );
    return { menu: response.text };
  },
});
