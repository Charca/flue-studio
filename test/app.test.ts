import http from 'node:http';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createStudioApp } from '../src/server/app.ts';
import { StudioStore } from '../src/server/store.ts';
import type { StudioProject } from '../src/server/project.ts';

const FIXTURE = path.resolve(import.meta.dirname, 'fixtures/basic-project');
const project: StudioProject = {
  configPath: path.join(FIXTURE, 'flue.config.ts'),
  root: FIXTURE,
  sourceRoot: FIXTURE,
  target: 'node',
  name: 'fixture-basic',
};

let upstream: http.Server;
let upstreamUrl: string;
let store: StudioStore;
let lastUpstreamReq: { url: string; body: string } | undefined;

beforeEach(async () => {
  lastUpstreamReq = undefined;
  upstream = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      lastUpstreamReq = { url: req.url!, body };
      res.setHeader('content-type', 'application/json');
      if (req.method === 'POST' && req.url!.startsWith('/workflows/')) {
        res.statusCode = 202;
        res.end(JSON.stringify({ runId: 'run-123' }));
      } else {
        res.end('{}');
      }
    });
  });
  upstreamUrl = await new Promise((resolve) => {
    upstream.listen(0, '127.0.0.1', () => {
      resolve(`http://127.0.0.1:${(upstream.address() as { port: number }).port}`);
    });
  });
  store = new StudioStore(':memory:');
});

afterEach(() => {
  upstream.close();
  store.close();
});

function app() {
  return createStudioApp({ project, store, flueUrl: upstreamUrl, flueBase: '/', spawned: true });
}

describe('studio api', () => {
  it('GET /api/project reports config and health', async () => {
    const res = await app().request('/api/project');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      name: 'fixture-basic',
      target: 'node',
      flueUrl: upstreamUrl,
      flueBase: '/',
      healthy: true,
      spawned: true,
    });
  });

  it('GET /api/agents and /api/workflows return discovery results', async () => {
    const agents = (await (await app().request('/api/agents')).json()) as { agents: unknown[] };
    expect(agents.agents).toEqual([
      { name: 'hermit', exposed: false },
      { name: 'pirate', exposed: true },
    ]);
    const workflows = (await (await app().request('/api/workflows')).json()) as { workflows: { name: string }[] };
    expect(workflows.workflows.map((w) => w.name)).toEqual(['broken', 'echo', 'hidden']);
  });

  it('session CRUD round-trips', async () => {
    const a = app();
    const created = await a.request('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ agentName: 'pirate' }),
      headers: { 'content-type': 'application/json' },
    });
    expect(created.status).toBe(201);
    const { session } = (await created.json()) as { session: { id: string } };

    const listed = (await (await a.request('/api/sessions?agent=pirate')).json()) as { sessions: unknown[] };
    expect(listed.sessions).toHaveLength(1);

    const patched = await a.request(`/api/sessions/${session.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Ahoy' }),
      headers: { 'content-type': 'application/json' },
    });
    expect(((await patched.json()) as { session: { title: string } }).session.title).toBe('Ahoy');

    expect((await a.request(`/api/sessions/${session.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await a.request(`/api/sessions/${session.id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('rejects session creation without agentName', async () => {
    const res = await app().request('/api/sessions', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
    expect(res.status).toBe(400);
  });

  it('POST /api/workflows/:name/runs invokes upstream and records the run', async () => {
    const a = app();
    const res = await a.request('/api/workflows/echo/runs', {
      method: 'POST',
      body: JSON.stringify({ input: { text: 'hi' } }),
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const { run } = (await res.json()) as { run: { runId: string } };
    expect(run.runId).toBe('run-123');
    expect(lastUpstreamReq!.url).toBe('/workflows/echo');

    const runs = (await (await a.request('/api/runs?workflow=echo')).json()) as { runs: { runId: string }[] };
    expect(runs.runs[0]!.runId).toBe('run-123');
  });

  it('proxies /flue/* to the upstream', async () => {
    const res = await app().request('/flue/runs/run-123?meta');
    expect(res.status).toBe(200);
    expect(lastUpstreamReq!.url).toBe('/runs/run-123?meta');
  });
});
