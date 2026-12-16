import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Session } from '@agentdeck/shared';
import { Controller, type Deps } from '../plugin/src/controller.ts';
import { resolveTarget } from '../plugin/src/hub-client.ts';
import { focusCommand, macScript, windowsScript } from '../plugin/src/os/focus.ts';
import { PressTracker, type PressKind } from '../plugin/src/press.ts';
import type { KeyView } from '../plugin/src/render/types.ts';
import { DEFAULT_SETTINGS, normalizeSettings } from '../plugin/src/settings.ts';
import { assignSlots, elapsedLabel, parseKey, viewForSlot } from '../plugin/src/slots.ts';
import { KeyUpdater, type Timers } from '../plugin/src/throttle.ts';

/** Deterministic clock + timer queue. */
class Clock implements Timers {
  t = 1_000_000;
  private next = 1;
  private readonly q = new Map<number, { at: number; fn: () => void }>();
  now = () => this.t;
  set(fn: () => void, ms: number): unknown {
    const id = this.next++;
    this.q.set(id, { at: this.t + ms, fn });
    return id;
  }
  clear(h: unknown): void {
    this.q.delete(h as number);
  }
  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      const due = [...this.q.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      this.q.delete(due[0]);
      this.t = due[1].at;
      due[1].fn();
    }
    this.t = end;
  }
  get pending(): number {
    return this.q.size;
  }
}

const sess = (o: Partial<Session> & { sessionId: string }): Session => ({
  id: `claude-code:${o.sessionId}`,
  source: 'claude-code',
  title: 'title',
  project: 'proj',
  state: 'working',
  needsInput: false,
  prUrls: [],
  cwd: '/x',
  createdAt: 0,
  updatedAt: 1,
  stateSince: 0,
  ...o,
});

describe('KeyUpdater', () => {
  const view = (n: number): KeyView => ({ kind: 'session', source: 'codex', state: 'working', title: `t${n}`, project: 'p', elapsed: '1s', prCount: 0 });

  it('sends at most 2 updates per second per key and coalesces to the newest content', () => {
    const c = new Clock();
    const sent: string[] = [];
    const u = new KeyUpdater((ctx, v) => sent.push(`${ctx}:${v.kind === 'session' ? v.title : v.kind}`), c.now, 500, c);
    for (let i = 0; i < 100; i++) {
      u.push('k', view(i));
      c.advance(10); // 100 pushes in 1 s
    }
    c.advance(1000);
    expect(u.sent).toBeLessThanOrEqual(3); // t=0, then 500 ms apart
    expect(sent.at(-1)).toBe('k:t99'); // newest content wins
    expect(sent.at(0)).toBe('k:t0'); // first one is immediate
  });

  it('drops unchanged content and keys are independent', () => {
    const c = new Clock();
    const u = new KeyUpdater(() => undefined, c.now, 500, c);
    u.push('a', view(1));
    u.push('a', view(1));
    u.push('b', view(1));
    expect(u.sent).toBe(2);
    c.advance(5000);
    u.push('a', view(1));
    expect(u.sent).toBe(2);
  });

  it('cancels a pending update when content returns to what is on screen', () => {
    const c = new Clock();
    const u = new KeyUpdater(() => undefined, c.now, 500, c);
    u.push('a', view(1));
    u.push('a', view(2)); // pending
    u.push('a', view(1)); // back to what is shown
    c.advance(2000);
    expect(u.sent).toBe(1);
    expect(c.pending).toBe(0);
  });

  it('invalidate forces a resend; forget cancels timers', () => {
    const c = new Clock();
    const u = new KeyUpdater(() => undefined, c.now, 500, c);
    u.push('a', view(1));
    c.advance(600);
    u.invalidate('a');
    u.push('a', view(1));
    expect(u.sent).toBe(2);
    u.push('a', view(2));
    u.forget('a');
    expect(c.pending).toBe(0);
  });
});

describe('PressTracker', () => {
  const setup = (longMs = 500) => {
    const c = new Clock();
    const got: PressKind[] = [];
    const p = new PressTracker((_ctx, k) => got.push(k), () => longMs, c.now, c);
    return { c, got, p };
  };

  it('keyup before the threshold is a short press', () => {
    const { c, got, p } = setup();
    p.keyDown('k');
    c.advance(120);
    p.keyUp('k');
    expect(got).toEqual(['short']);
  });

  it('holding past the threshold fires one long press while held, and not a short press on release', () => {
    const { c, got, p } = setup();
    p.keyDown('k');
    c.advance(501);
    expect(got).toEqual(['long']);
    c.advance(2000);
    p.keyUp('k');
    expect(got).toEqual(['long']);
  });

  it('a `run` right after keydown/keyup does not double-fire; a lone `run` counts as short', () => {
    const { c, got, p } = setup();
    p.keyDown('k');
    c.advance(100);
    p.keyUp('k');
    p.run('k');
    expect(got).toEqual(['short']);
    c.advance(5000);
    p.run('k');
    expect(got).toEqual(['short', 'short']);
    p.run('other');
    expect(got).toHaveLength(3);
  });

  it('forget clears a held key', () => {
    const { c, got, p } = setup();
    p.keyDown('k');
    p.forget('k');
    c.advance(2000);
    expect(got).toEqual([]);
  });
});

describe('slots', () => {
  it('parses col_row key ids and tolerates unknown formats', () => {
    expect(parseKey('2_1')).toEqual({ col: 2, row: 1 });
    expect(parseKey('weird')).toEqual({ col: 9999, row: 9999 });
  });

  const ctx = (context: string, key: string, extra: { active?: boolean; override?: number } = {}) => ({ context, ...parseKey(key), active: extra.active ?? true, ...(extra.override ? { override: extra.override } : {}) });

  it('orders by reading order (row, then column), regardless of insertion order', () => {
    const m = assignSlots([ctx('c', '0_1'), ctx('b', '1_0'), ctx('a', '0_0'), ctx('d', '1_1')]);
    expect([...m.entries()].sort((x, y) => x[1] - y[1]).map(([k]) => k)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('ignores inactive keys and closes the gap', () => {
    const m = assignSlots([ctx('a', '0_0', { active: false }), ctx('b', '1_0'), ctx('c', '2_0')]);
    expect(m.get('b')).toBe(0);
    expect(m.get('c')).toBe(1);
    expect(m.has('a')).toBe(false);
  });

  it('honours Property Inspector overrides and fills around them; duplicates fall back to order', () => {
    const m = assignSlots([ctx('a', '0_0', { override: 3 }), ctx('b', '1_0'), ctx('c', '2_0', { override: 3 }), ctx('d', '0_1')]);
    expect(m.get('a')).toBe(2);
    const others = ['b', 'c', 'd'].map((k) => m.get(k));
    expect(new Set(others).size).toBe(3);
    expect(others).not.toContain(2);
  });

  it('buckets elapsed seconds to 5 s and delegates longer spans', () => {
    expect(elapsedLabel(0)).toBe('0s');
    expect(elapsedLabel(4999)).toBe('0s');
    expect(elapsedLabel(7000)).toBe('5s');
    expect(elapsedLabel(180_000)).toBe('3m');
  });

  it('viewForSlot: sessions, empty hub, offline, pr view', () => {
    const base = { sessions: [sess({ sessionId: 'a', prUrls: ['https://github.com/o/r/pull/1'] })], status: 'online' as const, now: 60_000, settings: DEFAULT_SETTINGS, pulse: 0 as const, flash: false };
    expect(viewForSlot({ ...base, slot: 0 })).toMatchObject({ kind: 'session', state: 'working', prCount: 1, elapsed: '1m' });
    expect(viewForSlot({ ...base, slot: 1 })).toEqual({ kind: 'blank' });
    expect(viewForSlot({ ...base, sessions: [], slot: 0 })).toEqual({ kind: 'status', status: 'empty' });
    expect(viewForSlot({ ...base, status: 'offline', slot: 0 })).toEqual({ kind: 'status', status: 'offline' });
    expect(viewForSlot({ ...base, status: 'offline', slot: 2 })).toEqual({ kind: 'blank' });
    const pr = { sessionId: 'x', urls: ['https://github.com/o/r/pull/1'], title: 'T' };
    expect(viewForSlot({ ...base, pr, slot: 0 })).toMatchObject({ kind: 'back' });
    expect(viewForSlot({ ...base, pr, slot: 1 })).toMatchObject({ kind: 'pr', url: 'https://github.com/o/r/pull/1' });
    expect(viewForSlot({ ...base, pr, slot: 2 })).toEqual({ kind: 'blank' });
  });

  it('only pulses needs-you keys, and only when enabled', () => {
    const needs = sess({ sessionId: 'n', state: 'needs-you' });
    const on = { ...DEFAULT_SETTINGS, pulse: true };
    const base = { slot: 0, status: 'online' as const, now: 5000, pulse: 1 as const, flash: false };
    expect(viewForSlot({ ...base, sessions: [needs], settings: on })).toMatchObject({ pulse: 1 });
    expect(viewForSlot({ ...base, sessions: [needs], settings: DEFAULT_SETTINGS })).not.toHaveProperty('pulse');
    expect(viewForSlot({ ...base, sessions: [sess({ sessionId: 'w' })], settings: on })).not.toHaveProperty('pulse');
  });
});

describe('Controller', () => {
  const setup = (opts: { keys?: string[] } = {}) => {
    const clock = new Clock();
    const icons = new Map<string, KeyView>();
    const calls = { open: [] as string[], toast: [] as string[], focus: [] as string[], sound: 0 };
    const deps: Deps = {
      setIcon: (c, v) => icons.set(c, v),
      openUrl: (u) => calls.open.push(u),
      toast: (m) => calls.toast.push(m),
      focus: (s) => calls.focus.push(s.id),
      playSound: () => calls.sound++,
      log: () => undefined,
      now: clock.now,
      timers: clock,
    };
    const ctl = new Controller(deps, 0);
    const keys = opts.keys ?? ['0_0', '1_0', '2_0', '0_1'];
    keys.forEach((k, i) => ctl.add(`ctx${i}`, k));
    return { clock, ctl, icons, calls };
  };
  const kind = (icons: Map<string, KeyView>, c: string) => icons.get(c)?.kind;
  const title = (icons: Map<string, KeyView>, c: string) => {
    const v = icons.get(c);
    return v?.kind === 'session' ? v.title : v?.kind;
  };

  it('shows the connecting status until the hub reports in', () => {
    const { icons } = setup();
    expect(kind(icons, 'ctx0')).toBe('status');
  });

  it('puts the session that most needs you on slot 1, the rest in sort order', () => {
    const { ctl, icons } = setup();
    ctl.setHub('online', [
      sess({ sessionId: 'w', title: 'working', state: 'working', updatedAt: 9 }),
      sess({ sessionId: 'd', title: 'done', state: 'done', updatedAt: 10 }),
      sess({ sessionId: 'n', title: 'needs', state: 'needs-you', updatedAt: 1 }),
      sess({ sessionId: 'f', title: 'failed', state: 'failed', updatedAt: 2 }),
    ]);
    expect(['ctx0', 'ctx1', 'ctx2', 'ctx3'].map((c) => title(icons, c))).toEqual(['needs', 'failed', 'working', 'done']);
  });

  it('applies source filters', () => {
    const { ctl, icons } = setup();
    ctl.setSettings({ ...DEFAULT_SETTINGS, sources: { 'claude-code': false, codex: true, cursor: true } });
    ctl.setHub('online', [sess({ sessionId: 'a', title: 'cc' }), sess({ sessionId: 'b', id: 'codex:b', source: 'codex', title: 'cx' })]);
    expect(title(icons, 'ctx0')).toBe('cx');
    expect(kind(icons, 'ctx1')).toBe('blank');
  });

  it('short press focuses the session window; with no sessions it toasts; offline toasts a hint', () => {
    const { ctl, calls } = setup();
    ctl.setHub('online', [sess({ sessionId: 'a' })]);
    ctl.press('ctx0', 'short');
    expect(calls.focus).toEqual(['claude-code:a']);
    ctl.press('ctx1', 'short');
    expect(calls.focus).toHaveLength(1);
    ctl.setHub('online', []);
    ctl.press('ctx0', 'short');
    expect(calls.toast.at(-1)).toMatch(/no active agent/);
    ctl.setHub('offline', []);
    ctl.press('ctx0', 'short');
    expect(calls.toast.at(-1)).toMatch(/hub offline/);
    ctl.setHub('unauthorized', []);
    ctl.press('ctx0', 'short');
    expect(calls.toast.at(-1)).toMatch(/token/);
  });

  const prs = ['https://github.com/o/r/pull/1', 'https://github.com/o/r/pull/2'];

  it('long press on a session with PRs shows the PR view: Back first, then PRs; pressing a PR opens it; Back returns', () => {
    const { ctl, icons, calls } = setup();
    ctl.setHub('online', [sess({ sessionId: 'a', title: 'feat', prUrls: prs })]);
    ctl.press('ctx0', 'long');
    expect(ctl.inPrView).toBe(true);
    expect(calls.focus).toEqual([]);
    expect(kind(icons, 'ctx0')).toBe('back');
    expect(icons.get('ctx1')).toMatchObject({ kind: 'pr', url: prs[0] });
    expect(icons.get('ctx2')).toMatchObject({ kind: 'pr', url: prs[1] });
    expect(kind(icons, 'ctx3')).toBe('blank');
    ctl.press('ctx2', 'short');
    expect(calls.open).toEqual([prs[1]]);
    expect(ctl.inPrView).toBe(true);
    ctl.press('ctx0', 'short');
    expect(ctl.inPrView).toBe(false);
    expect(title(icons, 'ctx0')).toBe('feat');
  });

  it('PR list is capped to the slots that exist (Back takes one)', () => {
    const { ctl, icons } = setup({ keys: ['0_0', '1_0'] });
    ctl.setHub('online', [sess({ sessionId: 'a', prUrls: prs })]);
    ctl.press('ctx0', 'long');
    expect(icons.get('ctx1')).toMatchObject({ kind: 'pr', url: prs[0] });
  });

  it('long press without PRs falls back to focus', () => {
    const { ctl, calls } = setup();
    ctl.setHub('online', [sess({ sessionId: 'a' })]);
    ctl.press('ctx0', 'long');
    expect(calls.focus).toEqual(['claude-code:a']);
    expect(ctl.inPrView).toBe(false);
  });

  it('shortPressWithPrs=prs opens the PR view on short press', () => {
    const { ctl } = setup();
    ctl.setSettings({ ...DEFAULT_SETTINGS, shortPressWithPrs: 'prs' });
    ctl.setHub('online', [sess({ sessionId: 'a', prUrls: prs })]);
    ctl.press('ctx0', 'short');
    expect(ctl.inPrView).toBe(true);
  });

  it('PR view expires after 30 s of inactivity, and when the session disappears or the hub drops', () => {
    const { ctl, clock } = setup();
    ctl.setHub('online', [sess({ sessionId: 'a', prUrls: prs })]);
    ctl.press('ctx0', 'long');
    clock.advance(29_000);
    ctl.tick();
    expect(ctl.inPrView).toBe(true);
    ctl.press('ctx1', 'short'); // activity extends it
    clock.advance(29_000);
    ctl.tick();
    expect(ctl.inPrView).toBe(true);
    clock.advance(2000);
    ctl.tick();
    expect(ctl.inPrView).toBe(false);

    ctl.press('ctx0', 'long');
    expect(ctl.inPrView).toBe(true);
    ctl.setHub('online', []);
    ctl.tick();
    expect(ctl.inPrView).toBe(false);

    ctl.setHub('online', [sess({ sessionId: 'a', prUrls: prs })]);
    ctl.press('ctx0', 'long');
    ctl.setHub('offline', []);
    expect(ctl.inPrView).toBe(false);
  });

  it('plays the sound only for sessions that newly need you while connected (not on the first snapshot)', () => {
    const { ctl, calls, clock } = setup();
    ctl.setSettings({ ...DEFAULT_SETTINGS, soundOnNeedsYou: true });
    const needs = sess({ sessionId: 'n', state: 'needs-you' });
    ctl.setHub('online', [needs]);
    expect(calls.sound).toBe(0); // already needed you before we looked
    ctl.setHub('online', [needs, sess({ sessionId: 'w' })]);
    expect(calls.sound).toBe(0);
    clock.advance(5000);
    ctl.setHub('online', [needs, sess({ sessionId: 'w', state: 'needs-you' })]);
    expect(calls.sound).toBe(1);
    ctl.setHub('offline', []);
    ctl.setHub('online', [needs]); // reconnect snapshot: silent
    expect(calls.sound).toBe(1);
  });

  it('never plays a sound when disabled', () => {
    const { ctl, calls } = setup();
    ctl.setHub('online', []);
    ctl.setHub('online', [sess({ sessionId: 'n', state: 'needs-you' })]);
    expect(calls.sound).toBe(0);
  });

  it('removed keys stop receiving updates; deactivated keys keep their last image', () => {
    const { ctl, icons } = setup();
    ctl.setHub('online', [sess({ sessionId: 'a', title: 'one' }), sess({ sessionId: 'b', title: 'two' })]);
    ctl.setActive('ctx0', false);
    expect(title(icons, 'ctx1')).toBe('one'); // closes the gap
    ctl.clear('ctx1');
    ctl.setHub('online', []);
    expect(title(icons, 'ctx1')).toBe('one'); // cleared key no longer updated
  });

  it('flashes the pressed key briefly, then returns to normal', () => {
    const { ctl, icons, clock } = setup();
    ctl.setHub('online', [sess({ sessionId: 'a' })]);
    ctl.press('ctx0', 'short');
    expect(icons.get('ctx0')).toMatchObject({ flash: true });
    clock.advance(500);
    expect(icons.get('ctx0')).not.toHaveProperty('flash');
  });
});

describe('settings', () => {
  it('coerces Property Inspector strings and clamps ranges', () => {
    const s = normalizeSettings({ hubUrl: ' http://127.0.0.1:1 ', token: ' t ', 'source_codex': false, 'source_cursor': 'false', pulse: 'on', soundOnNeedsYou: true, shortPressWithPrs: 'prs', longPressMs: '99999', debug: 'true' });
    expect(s).toMatchObject({ hubUrl: 'http://127.0.0.1:1', token: 't', pulse: true, soundOnNeedsYou: true, shortPressWithPrs: 'prs', longPressMs: 2000, debug: true });
    expect(s.sources).toEqual({ 'claude-code': true, codex: false, cursor: false });
    expect(normalizeSettings({ longPressMs: '10' }).longPressMs).toBe(250);
    expect(normalizeSettings({ longPressMs: '' }).longPressMs).toBe(500); // blank Property Inspector field = default, not 0 -> 250
    expect(normalizeSettings({ longPressMs: '  ' }).longPressMs).toBe(500);
  });

  it('falls back to defaults for junk', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('x')).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ longPressMs: 'abc', shortPressWithPrs: 'bogus', hubUrl: 5 })).toEqual(DEFAULT_SETTINGS);
  });
});

describe('resolveTarget', () => {
  const home = mkdtempSync(join(tmpdir(), 'ad-rt-'));
  writeFileSync(join(home, 'tokens.json'), JSON.stringify({ ingest: 'I', read: 'R' }));
  const env = { AGENTDECK_HOME: home } as NodeJS.ProcessEnv;

  it('uses the READ token from tokens.json by default and never the ingest token', () => {
    const t = resolveTarget({ hubUrl: '', token: '' }, env);
    expect('error' in t).toBe(false);
    if (!('error' in t)) {
      expect(t.token).toBe('R');
      expect(t.url.href).toBe('http://127.0.0.1:39270/');
    }
  });

  it('prefers the token from settings and honours a custom loopback URL', () => {
    const t = resolveTarget({ hubUrl: 'http://localhost:5000', token: 'mine' }, env);
    expect(t).toMatchObject({ token: 'mine' });
  });

  it('refuses non-loopback hubs and bad URLs', () => {
    expect(resolveTarget({ hubUrl: 'http://192.168.1.5:39270', token: 'x' }, env)).toEqual({ error: 'hub URL must be a loopback address' });
    expect(resolveTarget({ hubUrl: 'https://evil.example', token: 'x' }, env)).toHaveProperty('error');
    expect(resolveTarget({ hubUrl: 'not a url', token: 'x' }, env)).toEqual({ error: 'invalid hub URL' });
  });

  it('reports a missing token', () => {
    const empty = mkdtempSync(join(tmpdir(), 'ad-rt-'));
    expect(resolveTarget({ hubUrl: '', token: '' }, { AGENTDECK_HOME: empty } as NodeJS.ProcessEnv)).toEqual({ error: 'no read token' });
    rmSync(empty, { recursive: true });
    rmSync(home, { recursive: true });
  });
});

describe('OS focus commands', () => {
  it('builds per-platform commands from an integer pid only', () => {
    expect(focusCommand(4242, 'win32')?.cmd).toBe('powershell.exe');
    expect(focusCommand(4242, 'win32')?.args.join(' ')).toContain('4242');
    expect(focusCommand(4242, 'darwin')).toEqual({ cmd: 'osascript', args: ['-e', macScript(4242)] });
    expect(macScript(4242)).toContain('unix id is 4242');
    expect(windowsScript(7)).toContain('Get-Process -Id 7');
    expect(focusCommand(4242, 'linux')).toBeUndefined();
  });

  it('rejects pids that are not positive integers (no injection through the pid)', () => {
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(focusCommand(bad, 'win32')).toBeUndefined();
    expect(focusCommand('1; calc' as unknown as number, 'win32')).toBeUndefined();
  });
});
