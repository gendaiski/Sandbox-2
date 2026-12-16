/**
 * AgentDeck hook script. One tiny process per agent event:
 *
 *   node agentdeck-hook.mjs claude-code      reads the Claude Code hook JSON on stdin
 *   node agentdeck-hook.mjs codex            reads the Codex hook JSON on stdin (source-derived, unverified)
 *   node agentdeck-hook.mjs codex-notify <json>   Codex legacy `notify` (JSON as the last argument)
 *   node agentdeck-hook.mjs cursor           reads the Cursor hook JSON on stdin (unverified)
 *
 * Contract, because agents let hooks influence their behaviour:
 *   - it NEVER writes to stdout (an agent could read JSON there as an allow/deny decision) and never to stderr;
 *   - it ALWAYS exits 0 and never blocks for more than ~1.5 s, whatever fails (hub down, bad input, no token);
 *   - it only observes and reports to the local hub; it cannot approve, deny, send or edit anything.
 */
import { readStdin } from './common/stdin.ts';
import { discoverHostPid } from './common/host.ts';
import { readCache, removeCache, pruneCache, writeCache, type SessionCache } from './common/cache.ts';
import { postEvent } from './common/client.ts';
import { mapLifecycle, type Mapped } from './common/lifecycle.ts';
import { mapCodexNotify } from './codex/notify.ts';
import { mapCursor } from './cursor/map.ts';
import type { Payload } from './common/text.ts';

export type HookMode = 'claude-code' | 'codex' | 'codex-notify' | 'cursor';

const SOURCE_OF: Record<HookMode, 'claude-code' | 'codex' | 'cursor'> = { 'claude-code': 'claude-code', codex: 'codex', 'codex-notify': 'codex', cursor: 'cursor' };

export function parseJson(text: string): Payload | undefined {
  try {
    const v: unknown = JSON.parse(text);
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Payload) : undefined;
  } catch {
    return undefined;
  }
}

/** Pure: payload -> event (no I/O). */
export function build(mode: HookMode, p: Payload, now: number, cache: SessionCache): Mapped | undefined {
  if (mode === 'claude-code' || mode === 'codex') return mapLifecycle(mode, p, { now, cache });
  if (mode === 'cursor') return mapCursor(p, { now, cache });
  return mapCodexNotify(p, now, cache);
}

function sessionIdOf(mode: HookMode, p: Payload): string | undefined {
  const keys = mode === 'cursor' ? ['conversation_id'] : mode === 'codex-notify' ? ['thread_id', 'thread-id', 'threadId'] : ['session_id'];
  for (const k of keys) if (typeof p[k] === 'string' && p[k]) return p[k];
  return undefined;
}

export async function run(mode: HookMode, raw: string): Promise<boolean> {
  const p = parseJson(raw);
  if (!p) return false;
  const source = SOURCE_OF[mode];
  const id = sessionIdOf(mode, p);
  if (!id) return false;

  let cache = readCache(source, id);
  const mapped = build(mode, p, Date.now(), cache);
  if (!mapped) return false;

  if (!mapped.forget && !cache.hostChecked) {
    // first event we see for this session: find the window that hosts it, once
    const pid = await discoverHostPid();
    cache = { ...cache, hostChecked: true, ...(pid ? { pid } : {}) };
    writeCache(source, id, cache);
    if (pid) mapped.event.pid = pid;
    pruneCache();
  }
  if (mapped.cache) writeCache(source, id, { ...cache, ...mapped.cache });
  if (mapped.forget) removeCache(source, id);
  return postEvent(mapped.event);
}

async function main(): Promise<void> {
  const mode = process.argv[2] as HookMode | undefined;
  if (!mode || !(mode in SOURCE_OF)) return;
  const raw = mode === 'codex-notify' ? (process.argv.at(-1) ?? '') : await readStdin();
  await run(mode, raw);
}

// Run only as a program (not when imported by tests).
if (process.argv[1] && /agentdeck-hook\.(mjs|js|ts)$/.test(process.argv[1])) {
  main()
    .catch(() => undefined)
    .finally(() => process.exit(0));
}
