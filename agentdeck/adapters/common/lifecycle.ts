import type { AgentEvent, Source } from '@agentdeck/shared';
import { extractPrUrls } from '../../shared/src/pr.ts';
import type { SessionCache } from './cache.ts';
import { asRecord, firstLine, str, stringify, type Payload } from './text.ts';

export interface MapContext {
  now: number;
  cache: SessionCache;
}

export interface Mapped {
  event: AgentEvent;
  /** Cache fields to remember afterwards. */
  cache?: Partial<SessionCache>;
  /** True for SessionEnd: forget the session. */
  forget?: boolean;
}

/** Commands whose output can contain the URL of a pull/merge request the agent just opened or pushed. */
const PR_COMMAND = /\b(gh\s+pr|glab\s+mr|hub\s+pull-request|git\s+push)\b/;

/** Notification types that mean a human has to act (Claude Code docs: `notification_type`). */
const NEEDS_YOU = new Set(['permission_prompt', 'elicitation_dialog', 'elicitation_url_dialog', 'agent_needs_input']);

/**
 * Maps a Claude Code hook payload (documented) or a Codex hook payload (same field names per the open-source schemas,
 * NOT per official docs) to a hub event. Returns undefined for events AgentDeck does not use.
 * Nothing here ever decides, approves or answers anything: the hook script prints nothing.
 */
export function mapLifecycle(source: Extract<Source, 'claude-code' | 'codex'>, p: Payload, ctx: MapContext): Mapped | undefined {
  const name = str(p, 'hook_event_name');
  const sessionId = str(p, 'session_id');
  if (!name || !sessionId) return undefined;

  const event: AgentEvent = { source, sessionId, state: 'working', ts: ctx.now };
  const cwd = str(p, 'cwd');
  if (cwd) event.cwd = cwd;
  const model = str(p, 'model');
  if (model) event.model = model;
  if (ctx.cache.pid) event.pid = ctx.cache.pid;

  const cache: Partial<SessionCache> = {};
  const sessionTitle = firstLine(str(p, 'session_title'), 120);
  if (sessionTitle) event.title = sessionTitle;

  switch (name) {
    case 'SessionStart':
      event.state = 'starting';
      break;
    case 'UserPromptSubmit': {
      event.state = 'working';
      if (!event.title && !ctx.cache.titled) {
        const t = firstLine(str(p, 'prompt'), 80);
        if (t) {
          event.title = t;
          cache.titled = true;
        }
      }
      break;
    }
    case 'PermissionRequest':
      event.state = 'needs-you';
      break;
    case 'Notification': {
      const type = str(p, 'notification_type');
      if (type && NEEDS_YOU.has(type)) event.state = 'needs-you';
      else if (type === 'idle_prompt') event.state = 'idle';
      else return undefined; // auth_success, quota_*, agent_completed, ...: not a state change
      break;
    }
    case 'PostToolUse':
    case 'PostToolUseFailure': {
      event.state = 'working'; // also what clears needs-you once the user answered
      const command = stringify(asRecord(p.tool_input)?.command, 2000);
      if (PR_COMMAND.test(command)) {
        const urls = extractPrUrls(stringify(p.tool_response));
        if (urls.length) event.prUrls = urls;
      }
      break;
    }
    case 'Stop': {
      const background = Array.isArray(p.background_tasks) && p.background_tasks.length > 0;
      event.state = background ? 'waiting' : 'done';
      const urls = extractPrUrls(str(p, 'last_assistant_message'));
      if (urls.length) event.prUrls = urls;
      break;
    }
    case 'StopFailure':
      event.state = 'failed';
      break;
    case 'Interrupt':
      event.state = 'stopped';
      break;
    case 'SessionEnd':
      return { event: { source, sessionId, state: 'idle', remove: true, ts: ctx.now }, forget: true };
    default:
      return undefined;
  }
  return Object.keys(cache).length ? { event, cache } : { event };
}
