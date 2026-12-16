import type { AgentEvent } from '@agentdeck/shared';
import { extractPrUrls } from '../../shared/src/pr.ts';
import type { SessionCache } from '../common/cache.ts';
import { firstLine, str, type Payload } from '../common/text.ts';

/**
 * Codex's legacy `notify` program: Codex runs it with ONE JSON argument appended. Source-derived (open-source codex-rs), not official docs:
 * the only payload type is `agent-turn-complete` with `thread_id` (some versions: `thread-id`), `turn_id`, `cwd`,
 * `input_messages`, `last_assistant_message`. It cannot report "needs you"; use hooks for that.
 */
export function mapCodexNotify(p: Payload, now: number, cache: SessionCache): { event: AgentEvent; cache?: Partial<SessionCache> } | undefined {
  if (str(p, 'type') !== 'agent-turn-complete') return undefined;
  const sessionId = str(p, 'thread_id') ?? str(p, 'thread-id') ?? str(p, 'threadId');
  if (!sessionId) return undefined;
  const event: AgentEvent = { source: 'codex', sessionId, state: 'done', ts: now };
  const cwd = str(p, 'cwd');
  if (cwd) event.cwd = cwd;
  if (cache.pid) event.pid = cache.pid;
  const last = str(p, 'last_assistant_message') ?? str(p, 'last-assistant-message');
  const urls = extractPrUrls(last);
  if (urls.length) event.prUrls = urls;
  let cacheUpdate: Partial<SessionCache> | undefined;
  if (!cache.titled) {
    const inputs = p.input_messages ?? p['input-messages'];
    const first = Array.isArray(inputs) ? inputs.find((x): x is string => typeof x === 'string') : undefined;
    const t = firstLine(first, 80);
    if (t) {
      event.title = t;
      cacheUpdate = { titled: true };
    }
  }
  return cacheUpdate ? { event, cache: cacheUpdate } : { event };
}
