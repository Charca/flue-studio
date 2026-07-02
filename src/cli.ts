#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { normalizeBasePath, parseCliArgs } from './cli-args.ts';
import { createStudioApp } from './server/app.ts';
import { detectFlueBase, getFreePort, spawnFlueDev, waitForHttp, type FlueDevHandle } from './server/flue-process.ts';
import { resolveProject } from './server/project.ts';
import { StudioStore, ensureDataDir } from './server/store.ts';
import { resolveUiDir } from './server/static.ts';
import { openBrowser } from './open-browser.ts';

async function main(): Promise<void> {
  const opts = parseCliArgs(process.argv.slice(2));
  const project = await resolveProject(process.cwd());
  console.log(`flue-studio: project "${project.name}" (target: ${project.target})`);

  const store = new StudioStore(path.join(ensureDataDir(project.root), 'studio.db'));

  let handle: FlueDevHandle | undefined;
  let server: ReturnType<typeof serve> | undefined;
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server?.close();
    handle?.stop();
    store.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  let flueUrl = opts.url;
  if (!flueUrl) {
    const port = await getFreePort();
    handle = spawnFlueDev({ projectRoot: project.root, port });
    flueUrl = handle.url;
    console.log(`flue-studio: starting flue dev at ${flueUrl} ...`);
    handle.child.on('exit', (code) => {
      console.error(`flue-studio: flue dev exited with code ${code ?? 'unknown'}`);
    });
  }

  try {
    await waitForHttp(flueUrl);

    let flueBase = opts.base ? normalizeBasePath(opts.base) : undefined;
    if (!flueBase) {
      const detected = await detectFlueBase(flueUrl);
      if (!detected) console.warn('flue-studio: could not detect the flue mount path; assuming "/". Pass --base if agents 404.');
      flueBase = detected ?? '/';
    }
    console.log(`flue-studio: flue API at ${flueUrl} (base ${flueBase})`);

    const uiDir = resolveUiDir(path.dirname(fileURLToPath(import.meta.url)));
    if (!uiDir) console.warn('flue-studio: built UI not found; API and proxy only. Run `npm run build` (or `npm --prefix ui run dev` for the dev server).');
    const app = createStudioApp({
      project,
      store,
      flueUrl,
      flueBase,
      headers: opts.headers,
      spawned: handle !== undefined,
      uiDir,
    });

    server = serve({ fetch: app.fetch, port: opts.port }, () => {
      const url = `http://localhost:${opts.port}`;
      console.log(`flue-studio: running at ${url}`);
      if (opts.open) openBrowser(url);
    });
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.error(`flue-studio: ${err.message}`);
      handle?.stop();
      store.close();
      process.exit(1);
    });
  } catch (err) {
    shuttingDown = true;
    handle?.stop();
    store.close();
    throw err;
  }
}

main().catch((err) => {
  console.error(`flue-studio: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
