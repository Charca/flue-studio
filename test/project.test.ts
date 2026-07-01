import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveProject } from '../src/server/project.ts';

const FIXTURE = path.resolve(import.meta.dirname, 'fixtures/basic-project');

describe('resolveProject', () => {
  it('finds flue.config.ts from the project root', async () => {
    const project = await resolveProject(FIXTURE);
    expect(project.root).toBe(FIXTURE);
    expect(project.sourceRoot).toBe(FIXTURE); // no .flue/ or src/ dir → root
    expect(project.target).toBe('node');
    expect(project.name).toBe('fixture-basic');
  });

  it('walks up from a nested directory', async () => {
    const project = await resolveProject(path.join(FIXTURE, 'agents'));
    expect(project.root).toBe(FIXTURE);
  });

  it('throws a clear error outside a flue project', async () => {
    await expect(resolveProject('/tmp')).rejects.toThrow(/flue\.config\.ts/);
  });
});
