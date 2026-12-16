/**
 * End-to-end check of the BUILT plugin against UlanziDeckSimulator (https://github.com/UlanziTechnology/UlanziDeckPlugin-SDK).
 *
 *   npm run build
 *   npm run sim -- --sim /path/to/UlanziDeckSimulator        (needs `npm install` there once)
 *   add  --plugin-node /path/to/node  to run the plugin under another Node (Studio bundles v20.12.2)
 *
 * Starts a private hub (temp AGENTDECK_HOME, port 39280), the simulator (:39069) and the plugin main service,
 * drives the simulator page with Playwright and writes screenshots + key PNGs to out/sim/.
 * The simulator is NOT the real Ulanzi Studio: passing here does not replace the device checklist in the README.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import { renderKey } from '../plugin/src/render/index.ts';

const require = createRequire(import.meta.url);
/** Playwright is provided by the environment (not a repo dependency); only the calls used here are typed. */
interface PwLocator {
  getAttribute(n: string): Promise<string | null>;
  isHidden(): Promise<boolean>;
  click(o?: { button?: 'right' }): Promise<void>;
  first(): PwLocator;
}
interface PwPage {
  goto(u: string): Promise<unknown>;
  waitForSelector(s: string): Promise<unknown>;
  dragAndDrop(a: string, b: string): Promise<void>;
  locator(s: string): PwLocator;
  screenshot(o: { path: string }): Promise<unknown>;
  on(ev: 'websocket', fn: (ws: { on(ev: 'framereceived', fn: (f: { payload: string | Buffer }) => void): void }) => void): void;
  on(ev: 'pageerror', fn: (e: Error) => void): void;
  on(ev: 'console', fn: (m: { text(): string }) => void): void;
  on(ev: 'response', fn: (r: { url(): string; status(): number }) => void): void;
  check(s: string): Promise<void>;
  uncheck(s: string): Promise<void>;
  textContent(s: string): Promise<string | null>;
  close(): Promise<void>;
}
const { chromium } = require('playwright') as {
  chromium: { launch(): Promise<{ newPage(o?: object): Promise<PwPage>; close(): Promise<void> }> };
};

const root = resolve(import.meta.dirname, '..');
const arg = (n: string) => process.argv[process.argv.indexOf(n) + 1];
const simSource = process.argv.includes('--sim') ? resolve(arg('--sim') ?? '') : '';
if (!simSource || !existsSync(join(simSource, 'app.js'))) {
  console.error('usage: npm run sim -- --sim <path to UlanziDeckSimulator>');
  process.exit(2);
}
const pkgDir = join(root, 'plugin', 'com.ulanzi.agentdeck.ulanziPlugin');
if (!existsSync(join(pkgDir, 'plugin', 'app.js'))) {
  console.error('plugin is not built: run `npm run build` first');
  process.exit(2);
}

const HUB_PORT = '39280';
const SIM_PORT = 39069;
const OUT = join(root, 'out', 'sim');
mkdirSync(OUT, { recursive: true });
const home = mkdtempSync(join(tmpdir(), 'agentdeck-sim-'));
/**
 * Work on a private copy of the simulator so the caller's checkout is never modified. The copy gets fixes for
 * UlanziDeckSimulator/server/clients.js, whose global-settings handlers read variables they never declare
 * (`uuid`, `actionid`, `key`, `context`, `oldParam`). The first plugin or Property Inspector that calls
 * getGlobalSettings / setGlobalSettings - both documented SDK calls - kills the simulator with a ReferenceError.
 */
const simDir = join(home, 'UlanziDeckSimulator'); // the simulator finds its root by this folder name
cpSync(simSource, simDir, { recursive: true, dereference: false });
rmSync(join(simDir, 'plugins', 'com.ulanzi.agentdeck.ulanziPlugin'), { recursive: true, force: true });
{
  const f = join(simDir, 'server', 'clients.js');
  let src = readFileSync(f, 'utf8');
  const inject = (cmd: string, decls: string) => {
    const re = new RegExp(`(if\\(data\\.cmd === '${cmd}'\\)\\{\\s*)`);
    const next = src.replace(re, `$1${decls}\n          `);
    if (next === src) console.log(`note: simulator ${cmd} patch not applied`);
    src = next;
  };
  inject('getGlobalSettings', 'const { uuid, actionid, key } = data; const context = utils.encodeContext(data);');
  inject('setGlobalSettings', 'const context = utils.encodeContext(data); const oldParam = data.settings;');
  writeFileSync(f, src);
}
const env = { ...process.env, AGENTDECK_HOME: home, AGENTDECK_PORT: HUB_PORT, AGENTDECK_DEBUG: '1' };
const children: ChildProcess[] = [];
const logs: Record<string, string> = { hub: '', sim: '', plugin: '' };

function start(name: string, cmd: string, args: string[], cwd: string): ChildProcess {
  const c = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const add = (b: Buffer) => (logs[name] = (logs[name] ?? '') + b.toString());
  c.stdout.on('data', add);
  c.stderr.on('data', add);
  children.push(c);
  return c;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, fn: () => Promise<T | undefined | false> | T | undefined | false, ms = 15000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v as T;
    if (Date.now() > end) throw new Error(`timeout waiting for ${what}`);
    await sleep(100);
  }
}

let failures = 0;
const results: string[] = [];
// eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- check bodies may return a note or nothing
async function check(name: string, fn: () => Promise<string | void>): Promise<void> {
  try {
    const note = await fn();
    results.push(`PASS  ${name}${note ? `  (${note})` : ''}`);
  } catch (e) {
    failures++;
    results.push(`FAIL  ${name}: ${(e as Error).message}`);
  }
  console.log(results.at(-1));
}

async function hubUp(): Promise<boolean> {
  try {
    return (await fetch(`http://127.0.0.1:${HUB_PORT}/healthz`)).ok;
  } catch {
    return false;
  }
}
// run tsx via `node --import tsx` so the child we kill is the real process (an `npx` wrapper would leave it orphaned)
const tsxArgs = (file: string, extra: string[] = []) => ['--import', 'tsx', file, ...extra];
const startHub = () => start('hub', process.execPath, tsxArgs(join(root, 'hub', 'src', 'main.ts')), root);

let hub: ChildProcess | undefined;
try {
  hub = startHub();
  await until('hub', hubUp);

  const simPlugins = join(simDir, 'plugins');
  const link = join(simPlugins, 'com.ulanzi.agentdeck.ulanziPlugin');
  unlinkIfLink(link);
  symlinkSync(pkgDir, link, 'dir'); // symlink: node resolves @napi-rs/canvas from the repo's node_modules
  start('sim', 'node', ['app.js'], simDir);
  await until('simulator', async () => (await fetch(`http://127.0.0.1:${SIM_PORT}/`).then((r) => r.ok).catch(() => false)));

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 });
  const stateFrames: { t: number; key: string }[] = [];
  page.on('websocket', (ws) => {
    ws.on('framereceived', (f) => {
      try {
        const m = JSON.parse(String(f.payload)) as { cmd?: string; param?: { statelist?: { key: string }[] } };
        const key = m.param?.statelist?.[0]?.key;
        if (m.cmd === 'state' && key) stateFrames.push({ t: Date.now(), key });
      } catch {
        /* not JSON */
      }
    });
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${SIM_PORT}/`);

  const pluginNode = process.argv.includes('--plugin-node') ? resolve(arg('--plugin-node') ?? '') : 'node'; // Studio bundles Node v20.12.2
  const plugin = start('plugin', pluginNode, ['plugin/app.js', '127.0.0.1', String(SIM_PORT), 'en'], pkgDir);

  await check('simulator lists the plugin and sees the main service connect', async () => {
    await page.waitForSelector('li.draggable[data-action$="___0"]');
    await until('main service connected', async () => (await page.locator('.slider-item-overlay').first().isHidden()) || undefined);
  });

  await check(`plugin main service stays up (no crash on startup) under ${pluginNode}`, async () => {
    await sleep(500);
    if (plugin.exitCode !== null) throw new Error(`exited ${plugin.exitCode}: ${logs.plugin}`);
  });

  const keyImg = (i: number) => page.locator(`.ulanzi-key[data-index="${i}"] img`);
  const keySrc = async (i: number) => (await keyImg(i).getAttribute('src')) ?? '';
  const isData = async (i: number) => (await keySrc(i)).startsWith('data:image/png;base64,');
  const saveKey = async (i: number, name: string) => {
    const src = await keySrc(i);
    const buf = Buffer.from(src.split(',')[1] ?? '', 'base64');
    writeFileSync(join(OUT, name), buf);
    return PNG.sync.read(buf);
  };

  await check('drag 9 Agent Slot actions onto the 9 simulator keys; each gets a rendered 196x196 PNG (data URL)', async () => {
    for (let i = 0; i < 9; i++) await page.dragAndDrop('li.draggable[data-action$="___0"]', `.ulanzi-key[data-index="${i}"]`);
    for (let i = 0; i < 9; i++) await until(`key ${i} image`, () => isData(i), 8000);
    for (let i = 0; i < 9; i++) {
      const png = await saveKey(i, `empty-key${i}.png`);
      if (png.width !== 196 || png.height !== 196) throw new Error(`key ${i} is ${png.width}x${png.height}`);
    }
    await page.screenshot({ path: join(OUT, '01-no-sessions.png') });
  });

  let blankSrc = '';
  await check('with no sessions key 1 shows the empty-state hint and the rest are blank', async () => {
    blankSrc = await keySrc(8);
    const a = await saveKey(0, 'k0-empty.png');
    const b = await saveKey(5, 'k5-empty.png');
    const lit = (p: PNG) => p.data.reduce((n, _v, i) => (i % 4 === 3 ? n : n + (p.data[i] ?? 0)), 0);
    if (lit(a) === lit(b)) throw new Error('key 1 looks identical to a blank key');
  });

  const mock = (extra: string[] = []) => spawn(process.execPath, tsxArgs(join(root, 'scripts', 'mock.ts'), extra), { cwd: root, env, stdio: 'ignore' });
  const seed = mock(['--once']);
  children.push(seed);
  await new Promise((r) => seed.on('exit', r));

  await check('after seeding 11 mock sessions all 9 keys show sessions; screenshot saved', async () => {
    await until('keys updated', async () => {
      const a = await keySrc(0);
      return a.length > 3000 || undefined;
    });
    await sleep(2500); // throttle (500 ms/key) settles
    for (let i = 0; i < 9; i++) await saveKey(i, `seeded-key${i}.png`);
    await page.screenshot({ path: join(OUT, '02-seeded.png') });
    const srcs = new Set<string>();
    for (let i = 0; i < 9; i++) srcs.add(await keySrc(i));
    if (srcs.size !== 9) throw new Error(`only ${srcs.size} distinct key images`);
  });

  await check('key 1 is the needs-you session (orange) and the order follows the sorter', async () => {
    const res = (await (await fetch(`http://127.0.0.1:${HUB_PORT}/sessions`, { headers: { Authorization: `Bearer ${readToken('read')}` } })).json()) as { sessions: { state: string; title: string }[] } | { state: string }[];
    const list = Array.isArray(res) ? res : res.sessions;
    const first = list[0] as { state: string } | undefined;
    if (first?.state !== 'needs-you') throw new Error(`hub top session is ${first?.state}`);
    const p = await saveKey(0, 'k0-needs-you.png');
    // orange-ish: sample the centre-left background (r high, g mid, b low)
    const i = (40 * p.width + 20) * 4;
    const [r, g, b] = [p.data[i] ?? 0, p.data[i + 1] ?? 0, p.data[i + 2] ?? 0];
    if (!(r > 180 && g > 70 && g < 190 && b < 90)) throw new Error(`key 1 pixel is rgb(${r},${g},${b}), not orange`);
    return `rgb(${r},${g},${b})`;
  });

  const menuAction = async (keyIndex: number, id: string) => {
    await page.locator(`.ulanzi-key[data-index="${keyIndex}"]`).click({ button: 'right' });
    await page.locator(`#${id}`).click();
  };

  const count = (re: RegExp) => (logs.plugin?.match(re) ?? []).length;
  await check('short press (simulator run = keydown + run + keyup) is one press and one focus attempt, with a toast on failure', async () => {
    const press0 = count(/\] press short /g);
    const focus0 = count(/focus: session reported no window pid/g);
    const toast0 = count(/"cmd":"toast"/g);
    await menuAction(0, 'menu-run');
    await until('press logged', () => count(/\] press short /g) > press0 || undefined, 4000);
    await sleep(800); // a duplicate (e.g. `run` counted on top of keyup) would show up by now
    const presses = count(/\] press short /g) - press0;
    const focuses = count(/focus: session reported no window pid/g) - focus0;
    const toasts = count(/"cmd":"toast"/g) - toast0;
    if (presses !== 1 || focuses !== 1 || toasts !== 1) throw new Error(`${presses} presses, ${focuses} focus attempts, ${toasts} toasts for one physical press`);
    return 'mock sessions carry no pid, so focus is expected to fail; the toast tells the user';
  });

  // find a key whose session has PRs: mock-1 etc. Long press every key until one flips to the Back key.
  await check('long press (keydown, hold 800 ms, keyup) on a session with PRs shows the PR view with Back on key 1', async () => {
    let flipped = -1;
    for (let i = 0; i < 9 && flipped < 0; i++) {
      const before = await keySrc(0);
      await menuAction(i, 'menu-keyDown');
      await sleep(800);
      await menuAction(i, 'menu-keyUp');
      await sleep(1200);
      const after = await keySrc(0);
      if (after !== before) flipped = i;
    }
    if (flipped < 0) throw new Error('no key opened the PR view');
    await page.screenshot({ path: join(OUT, '03-pr-view.png') });
    for (let i = 0; i < 9; i++) await saveKey(i, `pr-key${i}.png`);
    return `opened from key ${flipped + 1}`;
  });

  await check('pressing Back (key 1) returns to the session list', async () => {
    const prView = await keySrc(0);
    await menuAction(0, 'menu-run');
    await until('list restored', async () => (await keySrc(0)) !== prView || undefined, 4000);
    await sleep(1200);
    await page.screenshot({ path: join(OUT, '04-back-to-list.png') });
  });

  await check('throttle: no key receives more than 2 icon updates in any 1 s window while the mock churns', async () => {
    const churn = mock();
    children.push(churn);
    stateFrames.length = 0;
    await sleep(20000);
    churn.kill();
    if (stateFrames.length === 0) throw new Error('no icon updates observed at all (vacuous)');
    const byKey = new Map<string, number[]>();
    for (const f of stateFrames) byKey.set(f.key, [...(byKey.get(f.key) ?? []), f.t]);
    let worst = 0;
    for (const ts of byKey.values()) for (let i = 0; i < ts.length; i++) worst = Math.max(worst, ts.filter((t) => (ts[i] ?? 0) <= t && t < (ts[i] ?? 0) + 1000).length);
    if (worst > 2) throw new Error(`a key got ${worst} updates within 1 s`);
    return `${stateFrames.length} updates over 20 s across ${byKey.size} keys, worst 1 s window = ${worst}`;
  });

  await check('Property Inspector connects, "Test connection" reports the hub, and unticking Codex hides Codex sessions', async () => {
    const pi = await browser.newPage();
    const piErrors: string[] = [];
    pi.on('pageerror', (e) => piErrors.push(e.message));
    pi.on('console', (m) => piErrors.push(`console: ${m.text()}`));
    pi.on('response', (r) => r.status() >= 400 && piErrors.push(`HTTP ${r.status()} ${r.url()}`));
    const q = `mode=simulate&address=127.0.0.1&port=${SIM_PORT}&language=en&uuid=com.ulanzi.ulanzistudio.agentdeck.slot&actionid=0c513ceb-4185-4c6f-9f21-57623fe19110&key=0_0`;
    await pi.goto(`http://127.0.0.1:${SIM_PORT}/com.ulanzi.agentdeck.ulanziPlugin/property-inspector/inspector.html?${q}`);
    await pi.waitForSelector('#test');
    await pi.locator('#test').click();
    await until('status answer', async () => /hub online/.test((await pi.textContent('#test-result')) ?? '') || undefined, 6000).catch((e: Error) => {
      throw new Error(`${e.message}; PI said: ${piErrors.slice(-6).join(' | ')}`);
    });
    // the throttle step above ended the churning mock, which removes its sessions on exit: seed again (5 claude-code, 4 codex, 2 cursor)
    const reseed = mock(['--once']);
    children.push(reseed);
    await new Promise((r) => reseed.on('exit', r));
    const filled = async () => {
      let n = 0;
      for (let i = 0; i < 9; i++) if ((await keySrc(i)) !== blankSrc) n++;
      return n;
    };
    await until('9 filled keys', async () => (await filled()) === 9 || undefined, 8000);
    await pi.locator('label[for="source_codex"]').click(); // the SDK stylesheet hides the raw checkbox; users click the label
    await until('7 filled keys (11 sessions - 4 codex)', async () => (await filled()) === 7 || undefined, 8000).catch(async () => {
      throw new Error(`expected 7 filled keys after hiding Codex, saw ${await filled()}`);
    });
    await sleep(1500);
    await page.screenshot({ path: join(OUT, '07-codex-hidden.png') });
    await pi.screenshot({ path: join(OUT, '08-property-inspector.png') });
    await pi.locator('label[for="source_codex"]').click();
    await until('9 filled keys again', async () => (await filled()) === 9 || undefined, 8000);
    await pi.close();
    const bad = piErrors.filter((x) => !x.startsWith('console:'));
    if (bad.length) throw new Error(bad.join('; '));
  });

  await check('hub going away turns key 1 into the "hub offline" status, and it recovers when the hub returns', async () => {
    hub?.kill();
    await until('hub down', async () => !(await hubUp()) || undefined);
    const offlineSrc = `data:image/png;base64,${renderKey({ kind: 'status', status: 'offline' }).toString('base64')}`;
    await until('offline status', async () => (await keySrc(0)) === offlineSrc || undefined, 15000).catch(() => {
      throw new Error('key 1 never became the "hub offline" status image');
    });
    await sleep(800);
    await saveKey(0, 'k0-offline.png');
    await page.screenshot({ path: join(OUT, '05-hub-offline.png') });
    hub = startHub();
    await until('hub back', hubUp);
    await until('reconnected', async () => {
      const now = await keySrc(0);
      return (now !== offlineSrc && now.length > 3000) || undefined;
    }, 30000);
    await sleep(1500);
    await page.screenshot({ path: join(OUT, '06-recovered.png') });
  });

  await check('simulator page raised no JS errors', async () => {
    if (errors.length) throw new Error(errors.join('; '));
  });

  await browser.close();
} catch (e) {
  failures++;
  console.error('harness error:', e);
} finally {
  for (const c of children) if (c.exitCode === null) c.kill();
  unlinkIfLink(join(simDir, 'plugins', 'com.ulanzi.agentdeck.ulanziPlugin'));
  writeFileSync(join(OUT, 'logs.txt'), Object.entries(logs).map(([k, v]) => `==== ${k}\n${v}`).join('\n'));
  rmSync(home, { recursive: true, force: true });
  console.log(`\n${results.length - failures} passed, ${failures} failed. Output: ${OUT}`);
  process.exit(failures ? 1 : 0);
}

/** Removes only a symlink (never follows it into the real plugin folder). */
function unlinkIfLink(p: string): void {
  try {
    if (lstatSync(p).isSymbolicLink()) unlinkSync(p);
  } catch {
    /* not there */
  }
}

function readToken(scope: 'read' | 'ingest'): string {
  const t = JSON.parse(readFileSync(join(home, 'tokens.json'), 'utf8')) as Record<string, string>;
  return t[scope] ?? '';
}
