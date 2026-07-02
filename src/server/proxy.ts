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

// undici's fetch transparently decompresses gzip/br/deflate response bodies but
// leaves the original content-encoding (and content-length) header in place.
// If we forward those onto the now-plain body, browsers try to decode it again
// and fail with ERR_CONTENT_DECODING_FAILED. Strip them from the response.
const RESPONSE_STRIP = new Set([...HOP_BY_HOP, 'content-encoding']);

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
    // Let undici negotiate its own accept-encoding; it decompresses the
    // response for us, so forwarding the browser's original value here would
    // just make the content-encoding mismatch below more likely.
    headers.delete('accept-encoding');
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
      if (!RESPONSE_STRIP.has(key)) outHeaders.set(key, value);
    });
    return new Response(res.body, { status: res.status, headers: outHeaders });
  };
}
