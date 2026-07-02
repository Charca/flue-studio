import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  clean: true,
  dts: false,
  // tsup strips the `node:` prefix from builtin imports by default (e.g. `node:sqlite`
  // becomes bare `sqlite`) for compat with old Node versions that lacked the prefix. Bare
  // specifiers only resolve for legacy builtins that have a historical unprefixed alias;
  // newer builtins like node:sqlite have no such alias, so a stripped import throws
  // ERR_MODULE_NOT_FOUND at runtime. Keep the prefix since our target is node22.
  removeNodeProtocol: false,
});
