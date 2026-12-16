import { EventEmitter } from 'node:events';
import { projectFromCwd, sortSessions, type AgentEvent, type Session } from '@agentdeck/shared';

export interface StoreOptions {
  ttlMs: number;
  staleMs: number;
  needsYouStaleMs: number;
  now?: () => number;
  /** Returns false when the reported host process is gone. Absent pid => always alive. */
  pidAlive?: (pid: number) => boolean;
  maxSessions?: number;
}

const ACTIVE = new Set(['working', 'starting', 'waiting', 'needs-you']);
const MAX_PR_URLS = 20;

export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** In-memory session table. Emits 'upsert' (Session) and 'remove' (id). */
export class SessionStore extends EventEmitter {
  private readonly sessions = new Map<string, Session>();
  private readonly now: () => number;
  private readonly pidAlive: (pid: number) => boolean;
  private readonly maxSessions: number;

  constructor(private readonly opts: StoreOptions) {
    super();
    this.now = opts.now ?? Date.now;
    this.pidAlive = opts.pidAlive ?? processAlive;
    this.maxSessions = opts.maxSessions ?? 500;
  }

  load(sessions: Session[]): void {
    for (const s of sessions) this.sessions.set(s.id, s);
  }

  get(id: string): Session | undefined {
    return this.sessions.get(id);
  }

  /** Sorted: key 1 first. */
  list(): Session[] {
    return sortSessions([...this.sessions.values()]);
  }

  apply(event: AgentEvent): Session | undefined {
    const id = `${event.source}:${event.sessionId}`;
    if (event.remove) {
      if (this.sessions.delete(id)) this.emit('remove', id);
      return undefined;
    }
    const ts = event.ts ?? this.now();
    const prev = this.sessions.get(id);
    if (!prev && this.sessions.size >= this.maxSessions) this.evictOldest();

    // Async hooks can arrive out of order: an event older than the last applied one may add metadata but not change state.
    const stale = prev !== undefined && ts < prev.updatedAt;
    const state = stale ? prev.state : event.state;
    const changed = !prev || state !== prev.state;
    const cwd = event.cwd ?? prev?.cwd ?? '';
    const prUrls = [...new Set([...(prev?.prUrls ?? []), ...(event.prUrls ?? [])])].slice(0, MAX_PR_URLS);

    const next: Session = {
      id,
      source: event.source,
      sessionId: event.sessionId,
      title: event.title || prev?.title || '',
      project: event.project || prev?.project || projectFromCwd(cwd),
      state,
      needsInput: state === 'needs-you',
      prUrls,
      cwd,
      createdAt: prev?.createdAt ?? ts,
      updatedAt: stale ? prev.updatedAt : ts,
      stateSince: !prev ? ts : changed ? ts : prev.stateSince,
    };
    const pid = event.pid ?? prev?.pid;
    if (pid !== undefined) next.pid = pid;
    const model = event.model ?? prev?.model;
    if (model !== undefined) next.model = model;
    if (!next.title) next.title = next.project || 'Untitled';

    this.sessions.set(id, next);
    this.emit('upsert', next);
    return next;
  }

  /** Degrades silent active sessions to idle, marks sessions whose host process died as stopped, drops expired ones. */
  prune(): void {
    const now = this.now();
    for (const s of [...this.sessions.values()]) {
      const age = now - s.updatedAt;
      if (!ACTIVE.has(s.state)) {
        if (age > this.opts.ttlMs) {
          this.sessions.delete(s.id);
          this.emit('remove', s.id);
        }
        continue;
      }
      let to: Session['state'] | undefined;
      if (s.pid !== undefined && !this.pidAlive(s.pid)) to = 'stopped';
      else if (age > (s.state === 'needs-you' ? this.opts.needsYouStaleMs : this.opts.staleMs)) to = 'idle';
      if (to) {
        const next: Session = { ...s, state: to, needsInput: false, stateSince: now };
        this.sessions.set(s.id, next);
        this.emit('upsert', next);
      }
    }
  }

  private evictOldest(): void {
    let oldest: Session | undefined;
    for (const s of this.sessions.values()) if (!oldest || s.updatedAt < oldest.updatedAt) oldest = s;
    if (oldest) {
      this.sessions.delete(oldest.id);
      this.emit('remove', oldest.id);
    }
  }
}
