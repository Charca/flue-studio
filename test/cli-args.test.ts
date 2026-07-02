import { describe, expect, it } from 'vitest';
import { normalizeBasePath, parseCliArgs } from '../src/cli-args.ts';

describe('parseCliArgs', () => {
  it('applies defaults', () => {
    expect(parseCliArgs([])).toEqual({ port: 4983, url: undefined, base: undefined, headers: {}, open: true });
  });

  it('parses port, url, base, no-open', () => {
    const opts = parseCliArgs(['--port', '5000', '--url', 'http://localhost:3700', '--base', '/api', '--no-open']);
    expect(opts.port).toBe(5000);
    expect(opts.url).toBe('http://localhost:3700');
    expect(opts.base).toBe('/api');
    expect(opts.open).toBe(false);
  });

  it('collects repeated --header k:v pairs', () => {
    const opts = parseCliArgs(['--header', 'Authorization: Bearer x', '--header', 'X-User:me']);
    expect(opts.headers).toEqual({ Authorization: 'Bearer x', 'X-User': 'me' });
  });

  it('throws on malformed --header', () => {
    expect(() => parseCliArgs(['--header', 'nocolon'])).toThrow(/--header/);
  });

  it('parses a valid --port', () => {
    expect(parseCliArgs(['--port', '4983']).port).toBe(4983);
  });

  it.each(['abc', '-1', '0', '70000'])('throws on invalid --port %s', (raw) => {
    expect(() => parseCliArgs([`--port=${raw}`])).toThrow(`--port expects a number between 1 and 65535, got "${raw}"`);
  });
});

describe('normalizeBasePath', () => {
  it('adds a leading slash when missing', () => {
    expect(normalizeBasePath('api')).toBe('/api');
  });

  it('strips a trailing slash', () => {
    expect(normalizeBasePath('/api/')).toBe('/api');
  });

  it('keeps root as-is', () => {
    expect(normalizeBasePath('/')).toBe('/');
  });

  it('collapses duplicate slashes', () => {
    expect(normalizeBasePath('//api//')).toBe('/api');
  });
});
