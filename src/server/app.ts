import { Hono } from 'hono';
import { FlueApiError, createFlueClient } from '@flue/sdk';
import type { AgentDto, ProjectDto, WorkflowDto } from '../shared/types.ts';
import { scanAgents, scanWorkflows } from './discovery.ts';
import { createFlueProxy } from './proxy.ts';
import { createUiHandler } from './static.ts';
import type { StudioProject } from './project.ts';
import type { StudioStore } from './store.ts';

export interface StudioAppDeps {
  project: StudioProject;
  store: StudioStore;
  flueUrl: string;
  flueBase: string;
  headers?: Record<string, string>;
  spawned: boolean;
  uiDir?: string;
  scanTtlMs?: number;
}

export function createStudioApp(deps: StudioAppDeps): Hono {
  const app = new Hono();
  const { store } = deps;
  const client = createFlueClient({
    baseUrl: new URL(deps.flueBase, deps.flueUrl).toString(),
    headers: deps.headers,
  });
  const agentsCache = ttlCache(() => scanAgents(deps.project.sourceRoot), deps.scanTtlMs ?? 2000);
  const workflowsCache = ttlCache(() => scanWorkflows(deps.project.sourceRoot), deps.scanTtlMs ?? 2000);

  app.get('/api/project', async (c) => {
    let healthy = true;
    try {
      await fetch(deps.flueUrl, { signal: AbortSignal.timeout(1500) });
    } catch {
      healthy = false;
    }
    const dto: ProjectDto = {
      name: deps.project.name,
      target: deps.project.target,
      flueUrl: deps.flueUrl,
      flueBase: deps.flueBase,
      healthy,
      spawned: deps.spawned,
    };
    return c.json(dto);
  });

  app.get('/api/agents', async (c) => c.json({ agents: await agentsCache() }));
  app.get('/api/workflows', async (c) => c.json({ workflows: await workflowsCache() }));

  app.get('/api/sessions', (c) => c.json({ sessions: store.listSessions(c.req.query('agent')) }));

  app.post('/api/sessions', async (c) => {
    const body = await c.req.json<{ agentName?: string }>().catch(() => ({}) as { agentName?: string });
    if (typeof body.agentName !== 'string' || body.agentName.length === 0) {
      return c.json({ error: 'agentName required' }, 400);
    }
    return c.json({ session: store.createSession(body.agentName) }, 201);
  });

  app.patch('/api/sessions/:id', async (c) => {
    const body = await c.req.json<{ title?: string }>().catch(() => ({}) as { title?: string });
    if (typeof body.title !== 'string') return c.json({ error: 'title required' }, 400);
    const session = store.renameSession(c.req.param('id'), body.title);
    return session ? c.json({ session }) : c.json({ error: 'Not found' }, 404);
  });

  app.delete('/api/sessions/:id', (c) => {
    return store.deleteSession(c.req.param('id')) ? c.body(null, 204) : c.json({ error: 'Not found' }, 404);
  });

  app.post('/api/workflows/:name/runs', async (c) => {
    const name = c.req.param('name');
    const body = await c.req.json<{ input?: unknown }>().catch(() => ({}) as { input?: unknown });
    try {
      const { runId } = await client.workflows.invoke(name, { input: body.input });
      return c.json({ run: store.recordRun(runId, name, body.input ?? null) }, 201);
    } catch (err) {
      if (err instanceof FlueApiError) {
        return c.json({ error: 'flue rejected the invocation', detail: err.body }, err.status as 400);
      }
      return c.json({ error: err instanceof Error ? err.message : 'invocation failed' }, 502);
    }
  });

  app.get('/api/runs', (c) => c.json({ runs: store.listRuns(c.req.query('workflow')) }));

  app.all('/flue/*', createFlueProxy({ upstream: deps.flueUrl, base: deps.flueBase, headers: deps.headers }));

  if (deps.uiDir) app.use('*', createUiHandler(deps.uiDir));

  return app;
}

function ttlCache<T>(load: () => Promise<T>, ttlMs: number): () => Promise<T> {
  let value: Promise<T> | undefined;
  let at = 0;
  return () => {
    if (!value || Date.now() - at > ttlMs) {
      value = load();
      at = Date.now();
    }
    return value;
  };
}
