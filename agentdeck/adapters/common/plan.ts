import { homedir } from 'node:os';
import { join } from 'node:path';
import { CLAUDE_EVENTS, CODEX_EVENTS, CURSOR_EVENTS, hookCommand, mergeCursorHooks, mergeNestedHooks, removeCursorHooks, removeNestedHooks, serialize } from './hookConfig.ts';

export type HookTarget = 'claude-code' | 'codex' | 'cursor';

export function defaultConfigPath(target: HookTarget, env: NodeJS.ProcessEnv = process.env): string {
  if (target === 'claude-code') return join(env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'settings.json');
  if (target === 'codex') return join(env.CODEX_HOME ?? join(homedir(), '.codex'), 'hooks.json');
  return join(homedir(), '.cursor', 'hooks.json');
}

export interface Plan {
  before: string;
  after: string;
  changed: boolean;
  /** Present when the existing file is not valid JSON: nothing is proposed. */
  error?: string;
}

/** What `install` would do to a hooks config file. Pure: the caller shows the diff and decides about writing. */
export function planHooks(target: HookTarget, existingText: string | undefined, hookPath: string, remove = false): Plan {
  const before = existingText ?? '';
  let existing: unknown = {};
  if (existingText !== undefined && existingText.trim() !== '') {
    try {
      existing = JSON.parse(existingText);
    } catch (e) {
      return { before, after: before, changed: false, error: `existing file is not valid JSON (${(e as Error).message}); refusing to touch it` };
    }
  }
  const mode = target;
  const command = hookCommand(hookPath, mode);
  let next;
  if (target === 'cursor') next = remove ? removeCursorHooks(existing) : mergeCursorHooks(existing, CURSOR_EVENTS, command);
  else if (remove) next = removeNestedHooks(existing);
  else next = mergeNestedHooks(existing, target === 'claude-code' ? CLAUDE_EVENTS : CODEX_EVENTS, command, { syncEvents: ['SessionEnd'], timeoutSec: 5 });
  const after = serialize(next, existingText);
  return { before, after, changed: before !== after };
}
