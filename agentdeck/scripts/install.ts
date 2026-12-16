/**
 * Installer helpers. Everything is a DRY RUN that prints what would change; nothing is written without --apply.
 *
 *   npm run install:plugin -- plugin --dest "<Ulanzi Studio plugins folder>" [--from <built plugin folder>] [--apply]
 *   npm run install:plugin -- claude-hooks [--file ~/.claude/settings.json] [--remove] [--apply]
 *   npm run install:plugin -- codex-hooks  [--file ~/.codex/hooks.json]     [--remove] [--apply]
 *   npm run install:plugin -- cursor-hooks [--file ~/.cursor/hooks.json]    [--remove] [--apply]
 *
 * The Ulanzi Studio plugin folder is not documented by the SDK, so --dest is required (see README).
 * Hook files are agent-global configuration: the diff is shown first and a timestamped backup is made before any write.
 */
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createTwoFilesPatch } from 'diff';
import { defaultConfigPath, planHooks, type HookTarget } from '../adapters/common/plan.ts';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const cmd = args[0];
const flag = (n: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const apply = args.includes('--apply');
const PLUGIN_DIR = 'com.ulanzi.agentdeck.ulanziPlugin';

function usage(): never {
  console.error(
    `usage:
  install plugin --dest <Ulanzi Studio plugins folder> [--from <folder containing ${PLUGIN_DIR}>] [--apply]
  install claude-hooks|codex-hooks|cursor-hooks [--file <config>] [--hook <agentdeck-hook.mjs>] [--remove] [--apply]`,
  );
  process.exit(2);
}

function installPlugin(): void {
  const dest = flag('--dest');
  if (!dest) {
    console.error('--dest is required: the Ulanzi Studio plugins folder is not documented by the SDK (see README, "Where do plugins go?").');
    process.exit(2);
  }
  const from = resolve(flag('--from') ?? join(root, 'dist', 'pack', `${process.platform}-${process.arch}`));
  const src = join(from, PLUGIN_DIR);
  if (!existsSync(join(src, 'manifest.json'))) {
    console.error(`no built plugin at ${src}. Run: npm run pack`);
    process.exit(1);
  }
  const target = join(resolve(dest), PLUGIN_DIR);
  console.log(`${existsSync(target) ? 'replace' : 'create'}  ${target}\n  from  ${src}`);
  if (!apply) return void console.log('\nDry run. Add --apply to copy. Restart Ulanzi Studio afterwards.');
  rmSync(target, { recursive: true, force: true }); // only our own folder
  cpSync(src, target, { recursive: true });
  console.log('\nCopied. Restart Ulanzi Studio, then drag "Agent Slot" from the AgentDeck category onto keys.');
}

function installHooks(target: HookTarget): void {
  const file = resolve(flag('--file') ?? defaultConfigPath(target));
  const hookPath = resolve(flag('--hook') ?? join(root, 'dist', 'agentdeck-hook.mjs'));
  const remove = args.includes('--remove');
  if (!remove && !existsSync(hookPath)) {
    console.error(`hook script not found: ${hookPath}\nRun: npm run build`);
    process.exit(1);
  }
  const existing = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  const plan = planHooks(target, existing, hookPath, remove);
  if (plan.error) {
    console.error(`${file}: ${plan.error}`);
    process.exit(1);
  }
  if (!plan.changed) return void console.log(`${file}: already ${remove ? 'free of AgentDeck hooks' : 'up to date'}. Nothing to do.`);
  console.log(createTwoFilesPatch(file, file, plan.before, plan.after, existing === undefined ? '(does not exist)' : 'current', remove ? 'without AgentDeck' : 'with AgentDeck'));
  if (target === 'cursor') console.log('NOTE: Cursor hook syntax comes from an unverified docs mirror; check it against your Cursor version before applying.');
  if (target === 'codex') console.log('NOTE: Codex asks you to review/trust new hooks before they run (hook trust). Official Codex docs were not reachable when this was written.');
  if (!apply) return void console.log('Dry run: nothing was written. Review the diff, then add --apply.');
  if (existing !== undefined) {
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const backup = `${file}.agentdeck-backup-${stamp}`;
    copyFileSync(file, backup);
    console.log(`backup: ${backup}`);
  } else mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, plan.after);
  console.log(`written: ${file}`);
}

if (cmd === 'plugin') installPlugin();
else if (cmd === 'claude-hooks') installHooks('claude-code');
else if (cmd === 'codex-hooks') installHooks('codex');
else if (cmd === 'cursor-hooks') installHooks('cursor');
else usage();
