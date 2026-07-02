import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';
import type { Readable } from 'node:stream';

export interface FlueDevHandle {
  url: string;
  child: ChildProcess;
  stop(): void;
}

export function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(port));
    });
  });
}

export async function waitForHttp(url: string, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(2000) });
      return; // any HTTP response (including 404) means the server is up
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw new Error(`Timed out waiting for ${url} to respond`);
}

/**
 * Heuristic: probe GET {base}/runs/flue-studio-probe on each candidate and
 * accept the first JSON response. The default flue app answers unmatched
 * paths with JSON envelopes at root; app.ts projects that mount flue() at
 * /api answer JSON there (even a 401 from route middleware counts). The
 * --base CLI flag overrides this when the heuristic guesses wrong.
 */
export async function detectFlueBase(url: string, candidates = ['', '/api']): Promise<string | null> {
  for (const base of candidates) {
    try {
      const res = await fetch(`${url}${base}/runs/flue-studio-probe`, { signal: AbortSignal.timeout(2000) });
      if ((res.headers.get('content-type') ?? '').includes('application/json')) return base === '' ? '/' : base;
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

export function resolveFlueBin(projectRoot: string): string {
  const bin = path.join(projectRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'flue.cmd' : 'flue');
  if (!fs.existsSync(bin)) {
    throw new Error(`flue CLI not found at ${bin}. Install @flue/cli in this project, or pass --url to attach to a running flue dev server.`);
  }
  return bin;
}

export function spawnFlueDev(opts: { projectRoot: string; port: number }): FlueDevHandle {
  const bin = resolveFlueBin(opts.projectRoot);
  const child = spawn(bin, ['dev', '--port', String(opts.port)], {
    cwd: opts.projectRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
    // Since Node's CVE-2024-27980 fix, spawning a .cmd shim on Windows
    // requires shell: true or it throws EINVAL. bin/args here are generated
    // internally (never user input), so shelling out is safe.
    shell: process.platform === 'win32',
  });
  child.on('error', (err) => {
    console.error(`[flue] failed to start: ${err.message}`);
  });
  prefixPipe(child.stdout, process.stdout);
  prefixPipe(child.stderr, process.stderr);
  return {
    url: `http://localhost:${opts.port}`,
    child,
    stop: () => {
      child.kill('SIGTERM');
    },
  };
}

function prefixPipe(from: Readable | null, to: NodeJS.WriteStream): void {
  if (!from) return;
  readline.createInterface({ input: from }).on('line', (line) => to.write(`[flue] ${line}\n`));
}
