import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanAgents, scanWorkflows } from '../src/server/discovery.ts';

const FIXTURE = path.resolve(import.meta.dirname, 'fixtures/basic-project');

describe('scanAgents', () => {
  it('lists agents with route-export exposure', async () => {
    const agents = await scanAgents(FIXTURE);
    expect(agents).toEqual([
      { name: 'hermit', exposed: false },
      { name: 'pirate', exposed: true },
    ]);
  });

  it('returns [] when the agents directory is missing', async () => {
    expect(await scanAgents('/tmp')).toEqual([]);
  });
});

describe('scanWorkflows', () => {
  it('lists workflows with exposure and JSON Schema input', async () => {
    const workflows = await scanWorkflows(FIXTURE);
    expect(workflows.map((w) => w.name)).toEqual(['broken', 'echo', 'hidden']);

    const echo = workflows.find((w) => w.name === 'echo')!;
    expect(echo.exposed).toBe(true);
    expect(echo.runsExposed).toBe(true);
    expect(echo.inputSchema).toMatchObject({
      type: 'object',
      properties: { text: { type: 'string' }, times: { type: 'number' } },
      required: ['text'],
    });

    const hidden = workflows.find((w) => w.name === 'hidden')!;
    expect(hidden.exposed).toBe(false);
    expect(hidden.runsExposed).toBe(false);

    const broken = workflows.find((w) => w.name === 'broken')!;
    expect(broken.exposed).toBeNull();
    expect(broken.inputSchema).toBeNull();
  });
});
