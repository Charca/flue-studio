import fs from 'node:fs';
import path from 'node:path';
import type { MiddlewareHandler } from 'hono';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

/**
 * Locate the built UI relative to the running entry file. Packaged installs
 * run dist/cli.js, so the UI sits beside it at <dir>/ui; running the source
 * via tsx puts the entry at src/, so fall back to <dir>/../dist/ui.
 */
export function resolveUiDir(entryDir: string): string | undefined {
  for (const candidate of [path.join(entryDir, 'ui'), path.join(entryDir, '..', 'dist', 'ui')]) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) return path.resolve(candidate);
  }
  return undefined;
}

export function createUiHandler(uiDir: string): MiddlewareHandler {
  const root = path.resolve(uiDir);
  return async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') return next();
    const requested = path.resolve(root, '.' + new URL(c.req.url).pathname);
    const file = requested.startsWith(root + path.sep) && fs.existsSync(requested) && fs.statSync(requested).isFile()
      ? requested
      : path.join(root, 'index.html');
    if (!fs.existsSync(file)) return next();
    const body = await fs.promises.readFile(file);
    return c.body(body, 200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  };
}
