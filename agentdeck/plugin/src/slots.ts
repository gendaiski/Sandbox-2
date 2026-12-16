import { formatElapsed, sortSessions, type Session } from '@agentdeck/shared';
import type { KeyView, StatusKind } from './render/types.ts';
import type { Settings } from './settings.ts';

export interface SlotContext {
  context: string;
  /** Parsed from Studio's "col_row" key id; unknown format sorts last. */
  row: number;
  col: number;
  active: boolean;
  /** Optional 1-based slot chosen in the Property Inspector. */
  override?: number;
}

export function parseKey(key: string): { col: number; row: number } {
  const m = /^(\d+)_(\d+)$/.exec(key);
  return m ? { col: Number(m[1]), row: Number(m[2]) } : { col: 9999, row: 9999 };
}

/**
 * Slot order = reading order (row, then column) of the active Agent Slot keys. A key with a Property Inspector
 * override takes that slot; the others fill the remaining slots in order. Returns context -> 0-based slot.
 */
export function assignSlots(contexts: readonly SlotContext[]): Map<string, number> {
  const active = contexts.filter((c) => c.active);
  const taken = new Set<number>();
  const result = new Map<string, number>();
  for (const c of active) {
    if (c.override !== undefined && c.override >= 1 && !taken.has(c.override - 1)) {
      taken.add(c.override - 1);
      result.set(c.context, c.override - 1);
    }
  }
  const rest = active.filter((c) => !result.has(c.context)).sort((a, b) => a.row - b.row || a.col - b.col || (a.context < b.context ? -1 : 1));
  let next = 0;
  for (const c of rest) {
    while (taken.has(next)) next++;
    taken.add(next);
    result.set(c.context, next);
  }
  return result;
}

/** Elapsed label: seconds are bucketed to 5 s so a fresh session does not repaint every second. */
export function elapsedLabel(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return s < 60 ? `${Math.floor(s / 5) * 5}s` : formatElapsed(ms);
}

export interface PrView {
  sessionId: string;
  urls: string[];
  title: string;
}

export interface ViewInput {
  slot: number;
  sessions: readonly Session[];
  status: StatusKind | 'online';
  pr?: PrView | undefined;
  now: number;
  settings: Settings;
  pulse: 0 | 1;
  flash: boolean;
}

/** Pure: what one slot shows right now. */
export function viewForSlot(i: ViewInput): KeyView {
  if (i.pr) {
    if (i.slot === 0) return { kind: 'back', title: i.pr.title, ...(i.flash ? { flash: true } : {}) };
    const url = i.pr.urls[i.slot - 1];
    return url ? { kind: 'pr', url, ...(i.flash ? { flash: true } : {}) } : { kind: 'blank' };
  }
  if (i.status !== 'online') return i.slot === 0 ? { kind: 'status', status: i.status } : { kind: 'blank' };
  const s = i.sessions[i.slot];
  if (!s) return i.slot === 0 ? { kind: 'status', status: 'empty' } : { kind: 'blank' };
  return {
    kind: 'session',
    source: s.source,
    state: s.state,
    title: s.title,
    project: s.project,
    elapsed: elapsedLabel(i.now - s.stateSince),
    prCount: s.prUrls.length,
    ...(i.settings.pulse && s.state === 'needs-you' ? { pulse: i.pulse } : {}),
    ...(i.flash ? { flash: true } : {}),
  };
}

/** Applies source filters and the shared sort. */
export function visibleSessions(sessions: Iterable<Session>, settings: Settings): Session[] {
  return sortSessions([...sessions].filter((s) => settings.sources[s.source]));
}

