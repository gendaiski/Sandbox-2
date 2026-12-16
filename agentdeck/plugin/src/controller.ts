import type { Session } from '@agentdeck/shared';
import type { HubStatus } from './hub-client.ts';
import type { KeyView, StatusKind } from './render/types.ts';
import { DEFAULT_SETTINGS, type Settings } from './settings.ts';
import { assignSlots, parseKey, viewForSlot, visibleSessions, type PrView, type SlotContext } from './slots.ts';
import type { PressKind } from './press.ts';
import { KeyUpdater, type Timers } from './throttle.ts';

/** What the controller needs from the outside world; faked in tests. */
export interface Deps {
  setIcon(context: string, view: KeyView): void;
  openUrl(url: string): void;
  toast(message: string): void;
  focus(session: Session): void;
  playSound(): void;
  log(message: string): void;
  now(): number;
  timers: Timers;
}

const PR_VIEW_MS = 30_000;
const FLASH_MS = 350;

/** All plugin behaviour except I/O: slots, views, PR view, press handling, throttled updates. */
export class Controller {
  settings: Settings = DEFAULT_SETTINGS;
  private readonly contexts = new Map<string, SlotContext>();
  private sessions: Session[] = [];
  private hubStatus: HubStatus = 'connecting';
  private pr?: PrView & { until: number };
  private readonly flashUntil = new Map<string, number>();
  private readonly seenNeeds = new Set<string>();
  private snapshotSeen = false;
  private lastSound = 0;
  readonly updater: KeyUpdater;

  constructor(private readonly d: Deps, minIntervalMs = 500) {
    this.updater = new KeyUpdater((c, v) => d.setIcon(c, v), d.now, minIntervalMs, d.timers);
  }

  setSettings(s: Settings): void {
    this.settings = s;
    this.render();
  }

  // ---- Studio events -------------------------------------------------------------------------------------------
  add(context: string, key: string, override?: number): void {
    const { col, row } = parseKey(key);
    const c: SlotContext = { context, col, row, active: true };
    if (override !== undefined) c.override = override;
    this.contexts.set(context, c);
    this.updater.invalidate(context);
    this.render();
  }

  setActive(context: string, active: boolean): void {
    const c = this.contexts.get(context);
    if (!c) return;
    c.active = active;
    if (active) this.updater.invalidate(context);
    this.render();
  }

  setOverride(context: string, override: number | undefined): void {
    const c = this.contexts.get(context);
    if (!c) return;
    if (override === undefined) delete c.override;
    else c.override = override;
    this.render();
  }

  clear(context: string): void {
    this.contexts.delete(context);
    this.updater.forget(context);
    this.flashUntil.delete(context);
    this.render();
  }

  // ---- hub data ------------------------------------------------------------------------------------------------
  setHub(status: HubStatus, sessions: Session[]): void {
    this.hubStatus = status;
    this.sessions = sessions;
    this.detectNeedsYou();
    if (status !== 'online') this.pr = undefined;
    this.render();
  }

  private detectNeedsYou(): void {
    const now = new Set(this.sessions.filter((s) => s.state === 'needs-you').map((s) => s.id));
    const fresh = [...now].filter((id) => !this.seenNeeds.has(id));
    this.seenNeeds.clear();
    for (const id of now) this.seenNeeds.add(id);
    // The first snapshot after (re)connecting is not news: only transitions seen while connected make a sound.
    if (this.hubStatus === 'online') {
      if (this.snapshotSeen && fresh.length > 0 && this.settings.soundOnNeedsYou && this.d.now() - this.lastSound > 3000) {
        this.lastSound = this.d.now();
        this.d.playSound();
      }
      this.snapshotSeen = true;
    } else this.snapshotSeen = false;
  }

  // ---- presses -------------------------------------------------------------------------------------------------
  press(context: string, kind: PressKind): void {
    const slot = this.slotOf(context);
    if (slot === undefined) return;
    this.flashUntil.set(context, this.d.now() + FLASH_MS);
    this.d.timers.set(() => this.render(), FLASH_MS + 50);

    if (this.pr) {
      if (slot === 0) this.pr = undefined;
      else {
        const url = this.pr.urls[slot - 1];
        if (url) {
          this.d.openUrl(url);
          this.pr.until = this.d.now() + PR_VIEW_MS;
        }
      }
    } else if (this.hubStatus !== 'online') {
      this.d.toast(this.statusHint());
    } else {
      const s = this.visible()[slot];
      if (!s) {
        if (slot === 0) this.d.toast('AgentDeck: no active agent sessions');
      } else {
        const hasPrs = s.prUrls.length > 0;
        const wantsPrs = hasPrs && (kind === 'long' || this.settings.shortPressWithPrs === 'prs');
        if (wantsPrs) this.pr = { sessionId: s.id, urls: s.prUrls.slice(0, Math.max(0, this.slotCount() - 1)), title: s.title, until: this.d.now() + PR_VIEW_MS };
        else this.d.focus(s);
      }
    }
    this.render();
  }

  private statusHint(): string {
    return this.hubStatus === 'unauthorized'
      ? 'AgentDeck: hub token missing or wrong (open the Property Inspector)'
      : 'AgentDeck: hub offline. Start it with: npm run dev';
  }

  // ---- rendering -----------------------------------------------------------------------------------------------
  /** Called about once a second: expires the PR view and refreshes elapsed times / pulse frames. */
  tick(): void {
    if (this.pr && (this.d.now() > this.pr.until || !this.sessions.some((s) => s.id === this.pr?.sessionId))) this.pr = undefined;
    this.render();
  }

  private visible(): Session[] {
    return visibleSessions(this.sessions, this.settings);
  }

  private assignment(): Map<string, number> {
    return assignSlots([...this.contexts.values()]);
  }

  private slotOf(context: string): number | undefined {
    return this.assignment().get(context);
  }

  private slotCount(): number {
    return this.assignment().size;
  }

  render(): void {
    const slots = this.assignment();
    const now = this.d.now();
    const sessions = this.visible();
    const pulse = (Math.floor(now / 500) % 2) as 0 | 1;
    const status: StatusKind | 'online' = this.hubStatus === 'online' ? 'online' : this.hubStatus;
    for (const [context, slot] of slots) {
      const view = viewForSlot({ slot, sessions, status, pr: this.pr, now, settings: this.settings, pulse, flash: (this.flashUntil.get(context) ?? 0) > now });
      this.updater.push(context, view);
    }
    // keys that were deactivated (other page) are left alone: their last image stays until they become active again
  }

  get inPrView(): boolean {
    return this.pr !== undefined;
  }
}
