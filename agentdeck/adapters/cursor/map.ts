import type { AgentEvent } from '@agentdeck/shared';
import type { SessionCache } from '../common/cache.ts';
import type { Mapped } from '../common/lifecycle.ts';
import { firstLine, str, type Payload } from '../common/text.ts';

/**
 * Cursor hook payloads. UNVERIFIED: cursor.com/docs returned 403 and redirected to a different host, so field and event names
 * come from a model-summarised page (see docs/AGENT_DOCS.md). Treat this adapter as best effort.
 * Cursor has no documented "waiting for approval" event, so this adapter can never produce `needs-you`.
 */
export function mapCursor(p: Payload, ctx: { now: number; cache: SessionCache }): Mapped | undefined {
  const name = str(p, 'hook_event_name');
  const sessionId = str(p, 'conversation_id');
  if (!name || !sessionId) return undefined;
  const event: AgentEvent = { source: 'cursor', sessionId, state: 'working', ts: ctx.now };
  const roots = p.workspace_roots;
  const cwd = Array.isArray(roots) && typeof roots[0] === 'string' ? roots[0] : undefined;
  if (cwd) event.cwd = cwd;
  if (ctx.cache.pid) event.pid = ctx.cache.pid;
  const cache: Partial<SessionCache> = {};

  switch (name) {
    case 'sessionStart':
      event.state = 'starting';
      break;
    case 'beforeSubmitPrompt': {
      event.state = 'working';
      const t = ctx.cache.titled ? undefined : firstLine(str(p, 'prompt'), 80);
      if (t) {
        event.title = t;
        cache.titled = true;
      }
      break;
    }
    case 'postToolUse':
    case 'postToolUseFailure':
      event.state = 'working';
      break;
    case 'stop': {
      const status = str(p, 'status');
      event.state = status === 'error' ? 'failed' : status === 'aborted' ? 'stopped' : 'done';
      break;
    }
    case 'sessionEnd':
      return { event: { source: 'cursor', sessionId, state: 'idle', remove: true, ts: ctx.now }, forget: true };
    default:
      return undefined;
  }
  return Object.keys(cache).length ? { event, cache } : { event };
}
