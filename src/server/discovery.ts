import fs from 'node:fs';
import path from 'node:path';
import { createJiti } from 'jiti';
import { toJsonSchema } from '@valibot/to-json-schema';
import type { AgentDto, WorkflowDto } from '../shared/types.ts';

// moduleCache: false so a re-scan after the user edits a file picks up changes.
const jiti = createJiti(import.meta.url, { moduleCache: false });

export async function scanAgents(sourceRoot: string): Promise<AgentDto[]> {
  return Promise.all(
    listModules(path.join(sourceRoot, 'agents')).map(async ({ name, file }) => {
      try {
        const mod = await jiti.import<Record<string, unknown>>(file);
        return { name, exposed: mod.route !== undefined };
      } catch {
        return { name, exposed: null };
      }
    }),
  );
}

export async function scanWorkflows(sourceRoot: string): Promise<WorkflowDto[]> {
  return Promise.all(
    listModules(path.join(sourceRoot, 'workflows')).map(async ({ name, file }) => {
      try {
        const mod = await jiti.import<Record<string, unknown>>(file);
        return {
          name,
          exposed: mod.route !== undefined,
          runsExposed: mod.runs !== undefined,
          inputSchema: extractInputSchema(mod.default),
        };
      } catch {
        return { name, exposed: null, runsExposed: null, inputSchema: null };
      }
    }),
  );
}

/** defineWorkflow() returns { __flueWorkflowDefinition, agent, action }; the valibot input schema is action.input. */
function extractInputSchema(def: unknown): Record<string, unknown> | null {
  const input = (def as { action?: { input?: unknown } } | undefined)?.action?.input;
  if (!input) return null;
  try {
    return toJsonSchema(input as Parameters<typeof toJsonSchema>[0], { errorMode: 'ignore' }) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function listModules(dir: string): { name: string; file: string }[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(ts|mts|tsx|js|mjs)$/.test(f) && !f.endsWith('.d.ts'))
    .map((f) => ({ name: f.replace(/\.[^.]+$/, ''), file: path.join(dir, f) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
