import type { AgentState, Session } from './types.ts';

/** Lower = more urgent. needs-you > failed > working (starting) > waiting > done > idle (stopped). */
export const STATE_RANK: Record<AgentState, number> = {
  'needs-you': 0,
  failed: 1,
  working: 2,
  starting: 2.5,
  waiting: 3,
  done: 4,
  stopped: 5,
  idle: 5,
};

type Sortable = Pick<Session, 'id' | 'state' | 'updatedAt'>;

/** Returns a new array: by state rank, then most recent update first, then id (stable and deterministic). */
export function sortSessions<T extends Sortable>(sessions: readonly T[]): T[] {
  return [...sessions].sort(
    (a, b) =>
      STATE_RANK[a.state] - STATE_RANK[b.state] ||
      b.updatedAt - a.updatedAt ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
