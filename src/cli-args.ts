import { parseArgs } from 'node:util';

export interface CliOptions {
  port: number;
  url?: string;
  base?: string;
  headers: Record<string, string>;
  open: boolean;
}

export function parseCliArgs(argv: string[]): CliOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      port: { type: 'string' },
      url: { type: 'string' },
      base: { type: 'string' },
      header: { type: 'string', multiple: true },
      'no-open': { type: 'boolean' },
    },
  });
  const headers: Record<string, string> = {};
  for (const raw of values.header ?? []) {
    const i = raw.indexOf(':');
    if (i < 1) throw new Error(`--header expects "Name: value", got "${raw}"`);
    headers[raw.slice(0, i).trim()] = raw.slice(i + 1).trim();
  }
  return {
    port: values.port ? parsePort(values.port) : 4983,
    url: values.url,
    base: values.base,
    headers,
    open: values['no-open'] !== true,
  };
}

function parsePort(raw: string): number {
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`--port expects a number between 1 and 65535, got "${raw}"`);
  }
  return port;
}

/**
 * Normalizes a user-supplied base path to exactly one leading '/' and no
 * trailing '/' (except the root path, which stays '/').
 */
export function normalizeBasePath(raw: string): string {
  const trimmed = `/${raw}`.replace(/\/+/g, '/');
  if (trimmed === '/') return '/';
  return trimmed.replace(/\/+$/, '') || '/';
}
