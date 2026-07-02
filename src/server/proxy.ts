import type { MiddlewareHandler } from 'hono';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

export function createFlueProxy(opts: { upstream: string; base: string; headers?: Record<string, string> }): MiddlewareHandler {
  const basePath = opts.base === '/' ? '' : opts.base;
  return async (c) => {
    const incoming = new URL(c.req.url);
    const target = new URL(opts.upstream);
    target.pathname = basePath + incoming.pathname.replace(/^\/flue/, '');
    target.search = incoming.search;

    const headers = new Headers();
    for (const [key, value] of Object.entries(c.req.header())) {
      if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value);
    }
    for (const [key, value] of Object.entries(opts.headers ?? {})) headers.set(key, value);

    const method = c.req.method;
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const res = await fetch(target, {
      method,
      headers,
      body: hasBody ? c.req.raw.body : undefined,
      // Node's fetch requires half-duplex for streamed request bodies.
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit);

    const outHeaders = new Headers();
    res.headers.forEach((value, key) => {
      if (!HOP_BY_HOP.has(key)) outHeaders.set(key, value);
    });
    return new Response(res.body, { status: res.status, headers: outHeaders });
  };
}
