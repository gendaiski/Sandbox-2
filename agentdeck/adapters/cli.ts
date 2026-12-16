/**
 * Manual reporter, for agents that have no usable hooks (Cursor today) or for scripts:
 *
 *   agentdeck report --source cursor --session my-chat --state working --title "Fix login" --project web --pr https://github.com/o/r/pull/1
 *   agentdeck report --source cursor --session my-chat --remove
 *
 * Unlike the hook script this is loud: it validates the event and exits 1 if the hub rejected it or is unreachable.
 */
import { parseEvent, STATES, SOURCES, type AgentEvent } from '@agentdeck/shared';
import { postEvent, readIngestConfig } from './common/client.ts';

const USAGE = `usage: agentdeck report --source <${SOURCES.join('|')}> --session <id> --state <${STATES.join('|')}>
         [--title T] [--project P] [--cwd DIR] [--pr URL ...] [--pid N] [--model M]
       agentdeck report --source <s> --session <id> --remove`;

export function parseArgs(argv: string[]): { ok: true; event: AgentEvent } | { ok: false; error: string } {
  const flags = new Map<string, string[]>();
  let remove = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    if (a === '--remove') remove = true;
    else if (a.startsWith('--')) {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) return { ok: false, error: `${a} needs a value` };
      flags.set(a.slice(2), [...(flags.get(a.slice(2)) ?? []), v]);
    } else return { ok: false, error: `unexpected argument "${a}"` };
  }
  const one = (k: string) => flags.get(k)?.[0];
  const num = one('pid') === undefined ? undefined : Number(one('pid'));
  if (num !== undefined && !Number.isInteger(num)) return { ok: false, error: '--pid must be an integer' };
  const r = parseEvent({
    source: one('source'),
    sessionId: one('session'),
    state: remove ? 'idle' : one('state'),
    ...(one('title') ? { title: one('title') } : {}),
    ...(one('project') ? { project: one('project') } : {}),
    ...(one('cwd') ? { cwd: one('cwd') } : {}),
    ...(one('model') ? { model: one('model') } : {}),
    ...(flags.has('pr') ? { prUrls: flags.get('pr') } : {}),
    ...(num !== undefined ? { pid: num } : {}),
    ...(remove ? { remove: true } : {}),
    ts: Date.now(),
  });
  return r.ok ? r : { ok: false, error: r.error };
}

async function main(): Promise<number> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd !== 'report') {
    console.error(USAGE);
    return 2;
  }
  const parsed = parseArgs(rest);
  if (!parsed.ok) {
    console.error(`agentdeck: ${parsed.error}\n${USAGE}`);
    return 2;
  }
  const cfg = readIngestConfig();
  if (!cfg) {
    console.error('agentdeck: no ingest token. Start the hub once (npm run dev) so ~/.agentdeck/tokens.json exists.');
    return 1;
  }
  const ok = await postEvent(parsed.event, cfg, 3000);
  console.log(ok ? `reported ${parsed.event.source}:${parsed.event.sessionId} -> ${parsed.event.remove ? 'removed' : parsed.event.state}` : 'agentdeck: the hub rejected the event or is not running');
  return ok ? 0 : 1;
}

if (process.argv[1] && /cli\.(ts|mjs|js)$/.test(process.argv[1])) process.exit(await main());
