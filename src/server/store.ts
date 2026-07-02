import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { RunDto, SessionDto } from '../shared/types.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  agent_name TEXT NOT NULL,
  title TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_agent ON sessions(agent_name, updated_at DESC);
CREATE TABLE IF NOT EXISTS runs (
  run_id TEXT PRIMARY KEY,
  workflow_name TEXT NOT NULL,
  input_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_runs_workflow ON runs(workflow_name, created_at DESC);
`;

type SessionRow = { id: string; agent_name: string; title: string | null; created_at: string; updated_at: string };
type RunRow = { run_id: string; workflow_name: string; input_json: string | null; created_at: string };

export class StudioStore {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    this.db.exec(SCHEMA);
  }

  createSession(agentName: string): SessionDto {
    const now = new Date().toISOString();
    const id = randomUUID();
    this.db
      .prepare('INSERT INTO sessions (id, agent_name, title, created_at, updated_at) VALUES (?, ?, NULL, ?, ?)')
      .run(id, agentName, now, now);
    return { id, agentName, title: null, createdAt: now, updatedAt: now };
  }

  listSessions(agentName?: string): SessionDto[] {
    const rows = agentName
      ? this.db.prepare('SELECT * FROM sessions WHERE agent_name = ? ORDER BY updated_at DESC').all(agentName)
      : this.db.prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all();
    return (rows as SessionRow[]).map(toSession);
  }

  getSession(id: string): SessionDto | undefined {
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
    return row ? toSession(row) : undefined;
  }

  renameSession(id: string, title: string): SessionDto | undefined {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?').run(title, now, id);
    return this.getSession(id);
  }

  deleteSession(id: string): boolean {
    const result = this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return result.changes > 0;
  }

  recordRun(runId: string, workflowName: string, input: unknown): RunDto {
    const now = new Date().toISOString();
    this.db
      .prepare('INSERT INTO runs (run_id, workflow_name, input_json, created_at) VALUES (?, ?, ?, ?)')
      .run(runId, workflowName, JSON.stringify(input ?? null), now);
    return { runId, workflowName, input: input ?? null, createdAt: now };
  }

  listRuns(workflowName?: string): RunDto[] {
    const rows = workflowName
      ? this.db.prepare('SELECT * FROM runs WHERE workflow_name = ? ORDER BY created_at DESC, ROWID DESC').all(workflowName)
      : this.db.prepare('SELECT * FROM runs ORDER BY created_at DESC, ROWID DESC').all();
    return (rows as RunRow[]).map((r) => ({
      runId: r.run_id,
      workflowName: r.workflow_name,
      input: r.input_json === null ? null : JSON.parse(r.input_json),
      createdAt: r.created_at,
    }));
  }

  close(): void {
    this.db.close();
  }
}

function toSession(row: SessionRow): SessionDto {
  return { id: row.id, agentName: row.agent_name, title: row.title, createdAt: row.created_at, updatedAt: row.updated_at };
}

export function ensureDataDir(projectRoot: string): string {
  const dir = path.join(projectRoot, '.flue-studio');
  fs.mkdirSync(dir, { recursive: true });
  const gitignore = path.join(dir, '.gitignore');
  if (!fs.existsSync(gitignore)) fs.writeFileSync(gitignore, '*\n');
  return dir;
}
