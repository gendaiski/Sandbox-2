import type { Timers } from './throttle.ts';

export type PressKind = 'short' | 'long';

const realTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as NodeJS.Timeout) };

/**
 * Turns Studio's key events into short/long presses.
 *  - keydown starts a timer; if it fires first it is a LONG press (reported immediately, while held);
 *  - keyup before the timer is a SHORT press;
 *  - `run` ("single click confirmed") is only used when no keydown/keyup was seen for that key in the last 2 s,
 *    so one physical press never triggers twice. Whether Studio sends `run` after a long press is undocumented.
 */
export class PressTracker {
  private readonly holds = new Map<string, { timer: unknown; fired: boolean }>();
  private readonly lastKeyEvent = new Map<string, number>();

  constructor(
    private readonly onPress: (context: string, kind: PressKind) => void,
    private readonly longMs: () => number,
    private readonly now: () => number = Date.now,
    private readonly timers: Timers = realTimers,
  ) {}

  keyDown(context: string): void {
    this.lastKeyEvent.set(context, this.now());
    const prev = this.holds.get(context);
    if (prev) this.timers.clear(prev.timer);
    const hold = { timer: undefined as unknown, fired: false };
    hold.timer = this.timers.set(() => {
      hold.fired = true;
      this.onPress(context, 'long');
    }, this.longMs());
    this.holds.set(context, hold);
  }

  keyUp(context: string): void {
    this.lastKeyEvent.set(context, this.now());
    const hold = this.holds.get(context);
    if (!hold) return;
    this.holds.delete(context);
    this.timers.clear(hold.timer);
    if (!hold.fired) this.onPress(context, 'short');
  }

  run(context: string): void {
    const seen = this.lastKeyEvent.get(context);
    if (seen !== undefined && this.now() - seen < 2000) return;
    this.onPress(context, 'short');
  }

  forget(context: string): void {
    const hold = this.holds.get(context);
    if (hold) this.timers.clear(hold.timer);
    this.holds.delete(context);
    this.lastKeyEvent.delete(context);
  }
}
