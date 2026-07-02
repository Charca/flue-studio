import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { createUiHandler, resolveUiDir } from '../src/server/static.ts';

function uiFixture(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<html>studio</html>');
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log(1)');
  return dir;
}

describe('createUiHandler', () => {
  const app = new Hono().use('*', createUiHandler(uiFixture()));

  it('serves files with mime types', async () => {
    const res = await app.request('/assets/app.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/javascript');
  });

  it('falls back to index.html for SPA routes', async () => {
    const res = await app.request('/agents/pirate/some-session');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('studio');
  });

  it('blocks path traversal', async () => {
    const res = await app.request('/../../etc/passwd');
    expect(await res.text()).toContain('studio'); // resolved outside root → index fallback, not the file
  });
});

describe('resolveUiDir', () => {
  it('finds ui/ beside the entry (packaged dist layout)', () => {
    const entryDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
    fs.mkdirSync(path.join(entryDir, 'ui'));
    fs.writeFileSync(path.join(entryDir, 'ui', 'index.html'), '<html></html>');
    expect(resolveUiDir(entryDir)).toBe(path.resolve(entryDir, 'ui'));
  });

  it('falls back to ../dist/ui (running from src via tsx)', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'));
    const entryDir = path.join(root, 'src');
    fs.mkdirSync(path.join(root, 'dist', 'ui'), { recursive: true });
    fs.mkdirSync(entryDir);
    fs.writeFileSync(path.join(root, 'dist', 'ui', 'index.html'), '<html></html>');
    expect(resolveUiDir(entryDir)).toBe(path.resolve(root, 'dist', 'ui'));
  });

  it('returns undefined when no built UI exists', () => {
    const entryDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bare-'));
    expect(resolveUiDir(entryDir)).toBeUndefined();
  });
});
