import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { StudioStore, ensureDataDir } from '../src/server/store.ts';

describe('StudioStore', () => {
  let store: StudioStore;
  afterEach(() => store?.close());

  it('creates and lists sessions per agent, newest first', async () => {
    store = new StudioStore(':memory:');
    const a = store.createSession('pirate');
    await new Promise((r) => setTimeout(r, 5));
    const b = store.createSession('pirate');
    store.createSession('hermit');

    expect(a.id).not.toBe(b.id);
    expect(a.agentName).toBe('pirate');
    expect(a.title).toBeNull();
    expect(store.listSessions('pirate').map((s) => s.id)).toEqual([b.id, a.id]);
    expect(store.listSessions()).toHaveLength(3);
  });

  it('renames (and bumps updatedAt), gets, and deletes sessions', async () => {
    store = new StudioStore(':memory:');
    const s = store.createSession('pirate');
    await new Promise((r) => setTimeout(r, 5));
    const renamed = store.renameSession(s.id, 'Treasure hunt');
    expect(renamed?.title).toBe('Treasure hunt');
    expect(renamed!.updatedAt > s.updatedAt).toBe(true);
    expect(store.getSession(s.id)?.title).toBe('Treasure hunt');
    expect(store.renameSession('nope', 'x')).toBeUndefined();
    expect(store.deleteSession(s.id)).toBe(true);
    expect(store.deleteSession(s.id)).toBe(false);
  });

  it('records and lists runs, newest first, filtered by workflow', async () => {
    store = new StudioStore(':memory:');
    store.recordRun('r1', 'echo', { text: 'hi' });
    await new Promise((r) => setTimeout(r, 5));
    store.recordRun('r2', 'echo', { text: 'yo' });
    store.recordRun('r3', 'other', null);

    expect(store.listRuns('echo').map((r) => r.runId)).toEqual(['r2', 'r1']);
    expect(store.listRuns()[0]!.input).toEqual(null);
    expect(store.listRuns('echo')[1]!.input).toEqual({ text: 'hi' });
  });

  it('persists to disk', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
    const file = path.join(dir, 'studio.db');
    store = new StudioStore(file);
    const s = store.createSession('pirate');
    store.close();
    store = new StudioStore(file);
    expect(store.getSession(s.id)?.agentName).toBe('pirate');
  });
});

describe('ensureDataDir', () => {
  it('creates .flue-studio with a self-excluding .gitignore', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-'));
    const dir = ensureDataDir(root);
    expect(dir).toBe(path.join(root, '.flue-studio'));
    expect(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8')).toBe('*\n');
    ensureDataDir(root); // idempotent
  });
});
