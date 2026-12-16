/**
 * Builds the plugin folder (plugin/com.ulanzi.agentdeck.ulanziPlugin):
 *   plugin/app.js        esbuild ESM bundle of plugin/src/app.ts (ws bundled; @napi-rs/canvas stays external)
 *   libs/                Ulanzi HTML SDK for the Property Inspector (vendored)
 *   resources/           icons (generated) + bundled fonts
 * Without --plugin-only it also bundles the hub (dist/hub.mjs), the hook script (dist/agentdeck-hook.mjs) and the CLI (dist/agentdeck.mjs).
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { renderKey, type SessionKey } from '../plugin/src/render/index.ts';

const root = join(import.meta.dirname, '..');
const pkg = join(root, 'plugin', 'com.ulanzi.agentdeck.ulanziPlugin');

// --- icons (generated, deterministic) ---
const icon: SessionKey = { kind: 'session', source: 'claude-code', state: 'needs-you', title: 'AgentDeck', project: 'live agent status', elapsed: '1m', prCount: 0 };
const slot: SessionKey = { ...icon, state: 'working', title: 'Agent Slot', project: 'one session per key' };
mkdirSync(join(root, 'plugin', 'resources'), { recursive: true });
writeFileSync(join(root, 'plugin', 'resources', 'icon.png'), renderKey(icon, 256));
writeFileSync(join(root, 'plugin', 'resources', 'slot.png'), renderKey(slot, 196));

// --- plugin bundle ---
await build({
  entryPoints: [join(root, 'plugin', 'src', 'app.ts')],
  outfile: join(pkg, 'plugin', 'app.js'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  external: ['@napi-rs/canvas', 'bufferutil', 'utf-8-validate'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'warning',
});

// --- static assets ---
rmSync(join(pkg, 'libs'), { recursive: true, force: true });
rmSync(join(pkg, 'resources'), { recursive: true, force: true });
cpSync(join(root, 'plugin', 'vendor', 'ulanzi-common-html'), join(pkg, 'libs'), { recursive: true });
cpSync(join(root, 'plugin', 'resources'), join(pkg, 'resources'), { recursive: true });
console.log(`plugin built: ${pkg}`);

// --- hub + hook scripts (single-file bundles) ---
if (!process.argv.includes('--plugin-only')) {
  const common = { bundle: true, platform: 'node' as const, target: 'node20', format: 'esm' as const, logLevel: 'warning' as const, legalComments: 'none' as const, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }, external: ['bufferutil', 'utf-8-validate'] };
  await build({ ...common, entryPoints: [join(root, 'hub', 'src', 'main.ts')], outfile: join(root, 'dist', 'hub.mjs') });
  console.log('hub built: dist/hub.mjs');
  // Hook script: one process per agent event, so keep it dependency-free (no zod) and small for fast startup.
  await build({ ...common, entryPoints: [join(root, 'adapters', 'hook.ts')], outfile: join(root, 'dist', 'agentdeck-hook.mjs'), minify: false });
  await build({ ...common, entryPoints: [join(root, 'adapters', 'cli.ts')], outfile: join(root, 'dist', 'agentdeck.mjs') });
  console.log('adapters built: dist/agentdeck-hook.mjs, dist/agentdeck.mjs');
}
