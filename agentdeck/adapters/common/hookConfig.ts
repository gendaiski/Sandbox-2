/**
 * Builds and merges the hook entries AgentDeck adds to an agent's config file. Pure functions: nothing here touches the disk;
 * scripts/install.ts shows a diff first and only writes with --apply (after making a backup).
 */
export const MARKER = 'agentdeck-hook';

/** Claude Code events used (docs: https://code.claude.com/docs/en/hooks). */
export const CLAUDE_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PermissionRequest', 'Notification', 'PostToolUse', 'PostToolUseFailure', 'Stop', 'StopFailure', 'Interrupt', 'SessionEnd'] as const;
/** Codex events (open-source codex-rs `HookEventsToml`; official docs were not reachable). */
export const CODEX_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PermissionRequest', 'PostToolUse', 'Stop', 'Interrupt', 'SessionEnd'] as const;
/** Cursor events (UNVERIFIED docs). Only non-blocking observation events: no beforeSubmitPrompt / before* hooks that can veto. */
export const CURSOR_EVENTS = ['sessionStart', 'postToolUse', 'postToolUseFailure', 'stop', 'sessionEnd'] as const;

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `node "<path>" <mode>`; double quotes work in cmd, PowerShell, bash and zsh. */
export function hookCommand(hookPath: string, mode: string, nodePath = 'node'): string {
  return `${nodePath} "${hookPath}" ${mode}`;
}

const ours = (h: Json): boolean => isObj(h) && typeof h.command === 'string' && h.command.includes(MARKER);

function stripOurs(groups: Json): Json[] {
  if (!Array.isArray(groups)) return [];
  const out: Json[] = [];
  for (const g of groups) {
    if (!isObj(g) || !Array.isArray(g.hooks)) {
      out.push(g);
      continue;
    }
    const rest = g.hooks.filter((h) => !ours(h));
    if (rest.length === g.hooks.length) out.push(g);
    else if (rest.length > 0) out.push({ ...g, hooks: rest });
  }
  return out;
}

export interface MergeOptions {
  /** Events whose hook must run synchronously (e.g. SessionEnd: the agent exits right after it). */
  syncEvents?: readonly string[];
  timeoutSec?: number;
}

/** Claude Code / Codex shape: { hooks: { Event: [ { hooks: [ { type, command, async, timeout } ] } ] } }. Other hooks are left alone. */
export function mergeNestedHooks(existing: unknown, events: readonly string[], command: string, opts: MergeOptions = {}): Obj {
  const root: Obj = isObj(existing) ? { ...existing } : {};
  const hooks: Obj = isObj(root.hooks) ? { ...root.hooks } : {};
  for (const ev of events) {
    const sync = opts.syncEvents?.includes(ev) ?? false;
    const handler: Obj = { type: 'command', command, ...(sync ? {} : { async: true }), timeout: opts.timeoutSec ?? 5 };
    hooks[ev] = [...stripOurs(hooks[ev] ?? []), { hooks: [handler] }];
  }
  root.hooks = hooks;
  return root;
}

export function removeNestedHooks(existing: unknown): Obj {
  const root: Obj = isObj(existing) ? { ...existing } : {};
  if (!isObj(root.hooks)) return root;
  const hooks: Obj = {};
  for (const [ev, groups] of Object.entries(root.hooks)) {
    const kept = stripOurs(groups);
    if (kept.length > 0) hooks[ev] = kept;
  }
  if (Object.keys(hooks).length > 0) root.hooks = hooks;
  else delete root.hooks;
  return root;
}

/** Cursor shape (UNVERIFIED): { version: 1, hooks: { event: [ { command } ] } }. */
export function mergeCursorHooks(existing: unknown, events: readonly string[], command: string): Obj {
  const root: Obj = isObj(existing) ? { ...existing } : {};
  if (root.version === undefined) root.version = 1;
  const hooks: Obj = isObj(root.hooks) ? { ...root.hooks } : {};
  for (const ev of events) {
    const prev = Array.isArray(hooks[ev]) ? (hooks[ev] as Json[]) : [];
    hooks[ev] = [...prev.filter((h) => !ours(h)), { command }];
  }
  root.hooks = hooks;
  return root;
}

export function removeCursorHooks(existing: unknown): Obj {
  const root: Obj = isObj(existing) ? { ...existing } : {};
  if (!isObj(root.hooks)) return root;
  const hooks: Obj = {};
  for (const [ev, list] of Object.entries(root.hooks)) {
    const kept = Array.isArray(list) ? list.filter((h) => !ours(h)) : [];
    if (kept.length > 0) hooks[ev] = kept;
  }
  root.hooks = hooks;
  return root;
}

/** Keeps the file's existing indentation (2 spaces if unknown) so the diff shows only our change. */
export function serialize(value: Obj, originalText?: string): string {
  const m = originalText ? /^\{\r?\n([ \t]+)"/.exec(originalText) : null;
  const indent = m?.[1] ?? '  ';
  const eol = originalText?.includes('\r\n') ? '\r\n' : '\n';
  return JSON.stringify(value, null, indent).replace(/\n/g, eol) + eol;
}
