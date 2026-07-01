/** Shapes shared between the studio server (/api routes) and the UI. */

export interface SessionDto {
  id: string;
  agentName: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RunDto {
  runId: string;
  workflowName: string;
  input: unknown;
  createdAt: string;
}

export interface AgentDto {
  name: string;
  /** true/false = module scanned; null = module failed to import (exposure unknown). */
  exposed: boolean | null;
}

export interface WorkflowDto {
  name: string;
  exposed: boolean | null;
  runsExposed: boolean | null;
  /** JSON Schema for the workflow input, or null when unavailable. */
  inputSchema: Record<string, unknown> | null;
}

export interface ProjectDto {
  name: string;
  target: 'node' | 'cloudflare';
  flueUrl: string;
  flueBase: string;
  healthy: boolean;
  spawned: boolean;
}
