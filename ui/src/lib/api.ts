import type { AgentDto, ProjectDto, RunDto, SessionDto, WorkflowDto } from '../../../src/shared/types.ts';

export type { AgentDto, ProjectDto, RunDto, SessionDto, WorkflowDto };

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => undefined);
  if (!res.ok) throw new Error((body as { error?: string } | undefined)?.error ?? `${res.status} ${input}`);
  return body as T;
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  project: () => request<ProjectDto>('/api/project'),
  agents: () => request<{ agents: AgentDto[] }>('/api/agents').then((r) => r.agents),
  workflows: () => request<{ workflows: WorkflowDto[] }>('/api/workflows').then((r) => r.workflows),
  sessions: (agent: string) => request<{ sessions: SessionDto[] }>(`/api/sessions?agent=${encodeURIComponent(agent)}`).then((r) => r.sessions),
  createSession: (agentName: string) => request<{ session: SessionDto }>('/api/sessions', json({ agentName })).then((r) => r.session),
  renameSession: (id: string, title: string) =>
    request<{ session: SessionDto }>(`/api/sessions/${id}`, { ...json({ title }), method: 'PATCH' }).then((r) => r.session),
  deleteSession: (id: string) => request<void>(`/api/sessions/${id}`, { method: 'DELETE' }),
  invokeWorkflow: (name: string, input: unknown) =>
    request<{ run: RunDto }>(`/api/workflows/${encodeURIComponent(name)}/runs`, json({ input })).then((r) => r.run),
  runs: (workflow: string) => request<{ runs: RunDto[] }>(`/api/runs?workflow=${encodeURIComponent(workflow)}`).then((r) => r.runs),
};
