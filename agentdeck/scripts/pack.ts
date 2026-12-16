/**
 * Builds self-contained plugin folders and zips, one per OS/arch:
 *
 *   npm run pack                       current platform only (offline)
 *   npm run pack -- --target win32-x64,darwin-arm64     others (downloads that platform's native canvas package from npm)
 *   npm run pack -- --target all       win32-x64, win32-arm64, darwin-x64, darwin-arm64
 *
 * Output: dist/pack/<platform>-<arch>/com.ulanzi.agentdeck.ulanziPlugin/   and   dist/agentdeck-<version>-<platform>-<arch>.zip
 * Studio runs the plugin with its own bundled Node, so the native @napi-rs/canvas binary must live INSIDE the plugin folder.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { zipSync } from 'fflate';

const root = resolve(import.meta.dirname, '..');
const PLUGIN = 'com.ulanzi.agentdeck.ulanziPlugin';
const pkgDir = join(root, 'plugin', PLUGIN);

/** npm package that holds the prebuilt binary for each target (names from @napi-rs/canvas optionalDependencies). */
const NATIVE: Record<string, string> = {
  'win32-x64': '@napi-rs/canvas-win32-x64-msvc',
  'win32-arm64': '@napi-rs/canvas-win32-arm64-msvc',
  'darwin-x64': '@napi-rs/canvas-darwin-x64',
  'darwin-arm64': '@napi-rs/canvas-darwin-arm64',
  'linux-x64': '@napi-rs/canvas-linux-x64-gnu',
  'linux-arm64': '@napi-rs/canvas-linux-arm64-gnu',
};

const argTarget = process.argv.includes('--target') ? (process.argv[process.argv.indexOf('--target') + 1] ?? '') : '';
const current = `${process.platform}-${process.arch}`;
const targets = argTarget === 'all' ? ['win32-x64', 'win32-arm64', 'darwin-x64', 'darwin-arm64'] : argTarget ? argTarget.split(',') : [current];
for (const t of targets) {
  if (!NATIVE[t]) {
    console.error(`unknown target "${t}". Known: ${Object.keys(NATIVE).join(', ')}`);
    process.exit(2);
  }
}

const run = (cmd: string, args: string[], cwd = root) => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) {
    console.error(`failed: ${cmd} ${args.join(' ')}`);
    process.exit(1);
  }
};

run(process.execPath, ['--import', 'tsx', join(root, 'scripts', 'build.ts')]);

const canvasPkg = JSON.parse(readFileSync(join(root, 'node_modules', '@napi-rs', 'canvas', 'package.json'), 'utf8')) as { version: string };
const version = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }).version;

/** Copies the native package for `target` into `<nodeModules>/<scoped name>`: from node_modules if installed here, else from npm. */
function addNative(target: string, nodeModules: string): void {
  const name = NATIVE[target] ?? '';
  const dest = join(nodeModules, name);
  const local = join(root, 'node_modules', name);
  if (existsSync(join(local, 'package.json'))) return void cpSync(local, dest, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'agentdeck-native-'));
  try {
    console.log(`  downloading ${name}@${canvasPkg.version}`);
    run('npm', ['pack', `${name}@${canvasPkg.version}`, '--pack-destination', tmp, '--silent', '--ignore-scripts']);
    const tgz = readdirSync(tmp).find((f) => f.endsWith('.tgz'));
    if (!tgz) throw new Error(`npm pack produced no tarball for ${name}`);
    mkdirSync(dest, { recursive: true });
    run('tar', ['-xzf', join(tmp, tgz), '-C', dest, '--strip-components=1']);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

for (const target of targets) {
  const outRoot = join(root, 'dist', 'pack', target);
  const out = join(outRoot, PLUGIN);
  rmSync(outRoot, { recursive: true, force: true });
  mkdirSync(outRoot, { recursive: true });
  cpSync(pkgDir, out, { recursive: true });
  cpSync(join(root, 'LICENSE'), join(out, 'LICENSE'));
  cpSync(join(root, 'NOTICE'), join(out, 'NOTICE'));
  const nm = join(out, 'node_modules');
  mkdirSync(join(nm, '@napi-rs'), { recursive: true });
  cpSync(join(root, 'node_modules', '@napi-rs', 'canvas'), join(nm, '@napi-rs', 'canvas'), { recursive: true });
  addNative(target, nm);
  // the bundle imports @napi-rs/canvas from this folder; ESM resolution needs node_modules next to plugin/app.js's ancestors: it is.

  for (const must of ['manifest.json', 'plugin/app.js', 'resources/slot.png', 'resources/icon.png', 'libs/js/ulanziApi.js', 'property-inspector/inspector.html', 'package.json']) {
    if (!existsSync(join(out, must))) throw new Error(`pack incomplete: ${must} is missing`);
  }
  const native = readdirSync(join(nm, '@napi-rs')).filter((d) => d !== 'canvas');
  if (!native.some((d) => readdirSync(join(nm, '@napi-rs', d)).some((f) => f.endsWith('.node')))) throw new Error(`no .node binary packed for ${target}`);

  const files: Record<string, Uint8Array> = {};
  for (const f of listFiles(outRoot)) files[relative(outRoot, f).split('\\').join('/')] = new Uint8Array(readFileSync(f));
  const zip = join(root, 'dist', `agentdeck-${version}-${target}.zip`);
  writeFileSync(zip, zipSync(files, { level: 6 }));
  console.log(`packed ${target}: ${out}\n        zip: ${zip} (${(statSync(zip).size / 1e6).toFixed(1)} MB)`);
}
