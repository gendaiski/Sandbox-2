import type { KeyView } from './render/types.ts';

export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}
const realTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as NodeJS.Timeout) };

interface Slot {
  lastHash?: string;
  lastSent: number;
  pending?: { view: KeyView; hash: string };
  timer?: unknown;
}

/**
 * Per-key update gate. A key image is sent only when its content changed, and at most once per `minIntervalMs`
 * (default 500 ms = 2 updates/s/key). Updates arriving faster are coalesced: the newest view is sent when the interval ends.
 */
export class KeyUpdater {
  private readonly slots = new Map<string, Slot>();
  sent = 0;

  constructor(
    private readonly send: (context: string, view: KeyView) => void,
    private readonly now: () => number = Date.now,
    private readonly minIntervalMs = 500,
    private readonly timers: Timers = realTimers,
  ) {}

  push(context: string, view: KeyView): void {
    const hash = JSON.stringify(view);
    const slot = this.slots.get(context) ?? { lastSent: -Infinity };
    this.slots.set(context, slot);
    if (slot.pending) {
      // something is already waiting: just replace it with the newest content (or drop it if it equals what is on screen)
      if (hash === slot.lastHash) {
        this.timers.clear(slot.timer);
        delete slot.pending;
        delete slot.timer;
      } else slot.pending = { view, hash };
      return;
    }
    if (hash === slot.lastHash) return;
    const wait = slot.lastSent + this.minIntervalMs - this.now();
    if (wait <= 0) return this.flush(context, slot, { view, hash });
    slot.pending = { view, hash };
    slot.timer = this.timers.set(() => {
      const p = slot.pending;
      delete slot.pending;
      delete slot.timer;
      if (p) this.flush(context, slot, p);
    }, wait);
  }

  /** Forget a key (action removed); cancels pending sends. */
  forget(context: string): void {
    const slot = this.slots.get(context);
    if (slot?.timer) this.timers.clear(slot.timer);
    this.slots.delete(context);
  }

  /** Forces the next push to be sent even if content is unchanged (e.g. after the host re-attached the key). */
  invalidate(context: string): void {
    const slot = this.slots.get(context);
    if (slot) delete slot.lastHash;
  }

  dispose(): void {
    for (const c of [...this.slots.keys()]) this.forget(c);
  }

  private flush(context: string, slot: Slot, p: { view: KeyView; hash: string }): void {
    slot.lastHash = p.hash;
    slot.lastSent = this.now();
    this.sent++;
    this.send(context, p.view);
  }
}
