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
    port: values.port ? Number(values.port) : 4983,
    url: values.url,
    base: values.base,
    headers,
    open: values['no-open'] !== true,
  };
}
