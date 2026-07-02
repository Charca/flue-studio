import http from 'node:http';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { detectFlueBase, getFreePort, resolveFlueBin, waitForHttp } from '../src/server/flue-process.ts';

let server: http.Server | undefined;
afterEach(() => server?.close());

function listen(handler: http.RequestListener): Promise<string> {
  server = http.createServer(handler);
  return new Promise((resolve) => {
    server!.listen(0, '127.0.0.1', () => {
      const addr = server!.address() as { port: number };
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

describe('getFreePort', () => {
  it('returns a bindable port', async () => {
    const port = await getFreePort();
    expect(port).toBeGreaterThan(0);
  });
});

describe('waitForHttp', () => {
  it('resolves once the server responds, even with a 404', async () => {
    const url = await listen((_req, res) => {
      res.statusCode = 404;
      res.end('nope');
    });
    await expect(waitForHttp(url, 5000)).resolves.toBeUndefined();
  });

  it('times out when nothing listens', async () => {
    await expect(waitForHttp('http://127.0.0.1:1', 700)).rejects.toThrow(/Timed out/);
  });
});

describe('detectFlueBase', () => {
  it('picks root when the root probe answers JSON (default flue app)', async () => {
    const url = await listen((_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ type: 'RouteNotFoundError', message: 'no' }));
    });
    expect(await detectFlueBase(url)).toBe('/');
  });

  it('falls through to /api when root serves non-JSON (custom app.ts)', async () => {
    const url = await listen((req, res) => {
      if (req.url?.startsWith('/api/')) {
        res.setHeader('content-type', 'application/json');
        res.end('{"error":"Unauthorized"}');
      } else {
        res.setHeader('content-type', 'text/plain');
        res.end('404 Not Found');
      }
    });
    expect(await detectFlueBase(url)).toBe('/api');
  });

  it('returns null when no candidate answers JSON', async () => {
    const url = await listen((_req, res) => {
      res.setHeader('content-type', 'text/html');
      res.end('<html></html>');
    });
    expect(await detectFlueBase(url)).toBeNull();
  });
});

describe('resolveFlueBin', () => {
  it('finds the flue bin in a project with @flue/cli installed', () => {
    // flue-studio itself has @flue/cli as a devDependency
    const bin = resolveFlueBin(path.resolve(import.meta.dirname, '..'));
    expect(bin).toContain(path.join('node_modules', '.bin'));
  });

  it('throws a helpful error otherwise', () => {
    expect(() => resolveFlueBin('/tmp')).toThrow(/@flue\/cli/);
  });
});
