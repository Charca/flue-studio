import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { Hono } from 'hono';
import { afterEach, describe, expect, it } from 'vitest';
import { createFlueProxy } from '../src/server/proxy.ts';

let server: http.Server | undefined;
afterEach(() => server?.close());

function upstream(handler: http.RequestListener): Promise<string> {
  server = http.createServer(handler);
  return new Promise((resolve) => {
    server!.listen(0, '127.0.0.1', () => {
      resolve(`http://127.0.0.1:${(server!.address() as { port: number }).port}`);
    });
  });
}

function appWith(upstreamUrl: string, base = '/api', headers?: Record<string, string>) {
  const app = new Hono();
  app.all('/flue/*', createFlueProxy({ upstream: upstreamUrl, base, headers }));
  return app;
}

describe('createFlueProxy', () => {
  it('rewrites path and query onto the upstream base', async () => {
    let seen = '';
    const url = await upstream((req, res) => {
      seen = req.url!;
      res.end('ok');
    });
    const res = await appWith(url).request('/flue/agents/pirate/s1?wait=result');
    expect(res.status).toBe(200);
    expect(seen).toBe('/api/agents/pirate/s1?wait=result');
  });

  it('uses no prefix when base is /', async () => {
    let seen = '';
    const url = await upstream((req, res) => {
      seen = req.url!;
      res.end('ok');
    });
    await appWith(url, '/').request('/flue/runs/r1');
    expect(seen).toBe('/runs/r1');
  });

  it('forwards method, body, and injected headers', async () => {
    let body = '';
    let auth: string | undefined;
    const url = await upstream((req, res) => {
      auth = req.headers.authorization;
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        res.statusCode = 202;
        res.end('{}');
      });
    });
    const res = await appWith(url, '/api', { Authorization: 'Bearer tok' }).request('/flue/workflows/echo', {
      method: 'POST',
      body: JSON.stringify({ input: { text: 'hi' } }),
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBe(202);
    expect(body).toBe('{"input":{"text":"hi"}}');
    expect(auth).toBe('Bearer tok');
  });

  it('streams chunked responses through without buffering', async () => {
    const url = await upstream((_req, res) => {
      res.setHeader('content-type', 'text/event-stream');
      res.write('data: one\n\n');
      setTimeout(() => {
        res.write('data: two\n\n');
        res.end();
      }, 30);
    });
    const res = await appWith(url).request('/flue/agents/pirate/s1');
    const reader = res.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain('data: one');
    let rest = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      rest += new TextDecoder().decode(value);
    }
    expect(rest).toContain('data: two');
  });

  it('does not forward content-encoding for a body undici already decompressed', async () => {
    const original = 'hello from upstream';
    const url = await upstream((_req, res) => {
      const gzipped = gzipSync(Buffer.from(original));
      res.setHeader('content-encoding', 'gzip');
      res.setHeader('content-type', 'text/plain');
      res.end(gzipped);
    });
    const res = await appWith(url).request('/flue/agents/pirate/s1');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-encoding')).toBeNull();
    expect(await res.text()).toBe(original);
  });
});
