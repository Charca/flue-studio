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
