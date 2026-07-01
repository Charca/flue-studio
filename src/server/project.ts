import fs from 'node:fs';
import path from 'node:path';
import { createJiti } from 'jiti';

export interface StudioProject {
  configPath: string;
  root: string;
  sourceRoot: string;
  target: 'node' | 'cloudflare';
  name: string;
}

interface UserFlueConfig {
  target?: 'node' | 'cloudflare';
  root?: string;
}

const jiti = createJiti(import.meta.url);

export async function resolveProject(startDir: string): Promise<StudioProject> {
  let dir = path.resolve(startDir);
  for (;;) {
    const candidate = path.join(dir, 'flue.config.ts');
    if (fs.existsSync(candidate)) return loadProject(candidate);
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(`No flue.config.ts found from ${startDir} upward. Run flue-studio inside a flue project.`);
    }
    dir = parent;
  }
}

async function loadProject(configPath: string): Promise<StudioProject> {
  const mod = await jiti.import<{ default?: UserFlueConfig }>(configPath);
  const cfg = mod.default ?? {};
  const configDir = path.dirname(configPath);
  const root = cfg.root ? path.resolve(configDir, cfg.root) : configDir;
  return {
    configPath,
    root,
    sourceRoot: pickSourceRoot(root),
    target: cfg.target ?? 'node',
    name: readPackageName(root) ?? path.basename(root),
  };
}

// Mirrors @flue/cli: <root>/.flue if a directory, else <root>/src if a directory, else <root>.
function pickSourceRoot(root: string): string {
  for (const sub of ['.flue', 'src']) {
    const p = path.join(root, sub);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
  }
  return root;
}

function readPackageName(root: string): string | undefined {
  try {
    const raw = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
    const name = (JSON.parse(raw) as { name?: string }).name;
    return typeof name === 'string' && name.length > 0 ? name : undefined;
  } catch {
    return undefined;
  }
}
