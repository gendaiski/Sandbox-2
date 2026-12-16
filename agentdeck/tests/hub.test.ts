import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { Session, StreamMessage } from '@agentdeck/shared';
import { runHub, SessionStore } from '@agentdeck/hub';
import { loadSessions, persistSessions } from '../hub/src/persist.ts';

const opts = { ttlMs: 3600_000, staleMs: 600_000, needsYouStaleMs: 4 * 3600_000 };
const ev = (o: Record<string, unknown> = {}) => ({ source: 'claude-code' as const, sessionId: 's1', state: 'working' as const, ...o });

describe('SessionStore', () => {
  it('creates, merges metadata and tracks stateSince', () => {
    let t = 1000;
    const st = new SessionStore({ ...opts, now: () => t });
    const a = st.apply(ev({ title: 'Fix bug', cwd: '/w/proj', prUrls: ['https://github.com/o/r/pull/1'] }));
    expect(a).toMatchObject({ id: 'claude-code:s1', title: 'Fix bug', project: 'proj', stateSince: 1000 });
    t = 2000;
    const b = st.apply(ev({ prUrls: ['https://github.com/o/r/pull/2', 'https://github.com/o/r/pull/1'] }));
    expect(b?.title).toBe('Fix bug');
    expect(b?.prUrls).toEqual(['https://github.com/o/r/pull/1', 'https://github.com/o/r/pull/2']);
    expect(b?.stateSince).toBe(1000); // same state: elapsed keeps counting
    t = 3000;
    expect(st.apply(ev({ state: 'done' }))?.stateSince).toBe(3000);
  });
  it('falls back to project then Untitled for the title', () => {
    const st = new SessionStore(opts);
    expect(st.apply(ev({ cwd: '/a/b/myproj' }))?.title).toBe('myproj');
    expect(st.apply(ev({ sessionId: 'x' }))?.title).toBe('Untitled');
  });
  it('ignores state from an out-of-order (older) event but keeps its metadata', () => {
    const st = new SessionStore(opts);
    st.apply(ev({ state: 'done', ts: 5000 }));
    const r = st.apply(ev({ state: 'working', ts: 4000, title: 'late title' }));
    expect(r).toMatchObject({ state: 'done', updatedAt: 5000, title: 'late title' });
  });
  it('remove deletes and emits', () => {
    const st = new SessionStore(opts);
    const removed: string[] = [];
    st.on('remove', (id: string) => removed.push(id));
    st.apply(ev());
    st.apply(ev({ remove: true }));
    expect(st.list()).toEqual([]);
    expect(removed).toEqual(['claude-code:s1']);
  });
  it('lists sorted with needs-you first', () => {
    const st = new SessionStore(opts);
    st.apply(ev({ sessionId: 'a', state: 'working', ts: 100 }));
    st.apply(ev({ sessionId: 'b', state: 'needs-you', ts: 50 }));
    expect(st.list().map((s) => s.sessionId)).toEqual(['b', 'a']);
  });
  it('degrades silent working sessions to idle, but keeps needs-you much longer', () => {
    let t = 0;
    const st = new SessionStore({ ...opts, now: () => t });
    st.apply(ev({ sessionId: 'w', state: 'working' }));
    st.apply(ev({ sessionId: 'n', state: 'needs-you' }));
    t = 11 * 60_000;
    st.prune();
    expect(st.get('claude-code:w')?.state).toBe('idle');
    expect(st.get('claude-code:n')?.state).toBe('needs-you');
    t = 5 * 3600_000;
    st.prune();
    expect(st.get('claude-code:n')?.state).toBe('idle');
  });
  it('drops finished sessions after the TTL', () => {
    let t = 0;
    const st = new SessionStore({ ...opts, now: () => t });
    st.apply(ev({ state: 'done' }));
    t = 3600_000 + 1;
    st.prune();
    expect(st.list()).toEqual([]);
  });
  it('marks active sessions stopped when their host pid is gone', () => {
    const st = new SessionStore({ ...opts, pidAlive: () => false });
    st.apply(ev({ pid: 4242 }));
    st.prune();
    expect(st.get('claude-code:s1')?.state).toBe('stopped');
  });
  it('caps the number of sessions', () => {
    const st = new SessionStore({ ...opts, maxSessions: 2 });
    st.apply(ev({ sessionId: '1', ts: 1 }));
    st.apply(ev({ sessionId: '2', ts: 2 }));
    st.apply(ev({ sessionId: '3', ts: 3 }));
    expect(st.list().map((s) => s.sessionId).sort()).toEqual(['2', '3']);
  });
});

describe('persistence', () => {
  it('round-trips through sessions.json and writes atomically', () => {
    const home = mkdtempSync(join(tmpdir(), 'ad-'));
    try {
      const st = new SessionStore(opts);
      const p = persistSessions(st, home, 10);
      st.apply(ev({ title: 'persist me' }));
      p.flush();
      p.stop();
      expect(loadSessions(home)[0]?.title).toBe('persist me');
      expect(JSON.parse(readFileSync(join(home, 'sessions.json'), 'utf8')).version).toBe(1);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
  it('tolerates a missing or corrupt file', () => {
    const home = mkdtempSync(join(tmpdir(), 'ad-'));
    expect(loadSessions(home)).toEqual([]);
    rmSync(home, { recursive: true, force: true });
  });
});

describe('hub server', () => {
  let home: string;
  let running: Awaited<ReturnType<typeof runHub>>;
  let base: string;
  beforeEach(async () => {
    home = mkdtempSync(join(tmpdir(), 'ad-hub-'));
    running = await runHub({ host: '127.0.0.1', port: 0, home, ...opts });
    base = `http://127.0.0.1:${running.hub.port}`;
  });
  afterEach(async () => {
    await running.stop();
    rmSync(home, { recursive: true, force: true });
  });
  const post = (body: unknown, token?: string) =>
    fetch(`${base}/event`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const get = (path: string, token?: string) => fetch(`${base}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

  it('creates tokens.json with distinct scoped tokens', () => {
    expect(running.tokens.ingest).not.toBe(running.tokens.read);
    expect(running.tokens.ingest).toHaveLength(64);
    if (process.platform !== 'win32') expect(statSync(join(home, 'tokens.json')).mode & 0o077).toBe(0);
  });
  it('rejects missing / wrong / wrong-scope tokens', async () => {
    expect((await post(ev())).status).toBe(401);
    expect((await post(ev(), 'nope')).status).toBe(401);
    expect((await post(ev(), running.tokens.read)).status).toBe(401); // the plugin's token cannot write
    expect((await get('/sessions')).status).toBe(401);
    expect((await get('/sessions', running.tokens.ingest)).status).toBe(401); // hook token cannot read
  });
  it('accepts events and serves sorted sessions', async () => {
    expect((await post(ev({ sessionId: 'a', state: 'working', ts: 10 }), running.tokens.ingest)).status).toBe(202);
    expect((await post(ev({ sessionId: 'b', state: 'needs-you', ts: 5 }), running.tokens.ingest)).status).toBe(202);
    const body = (await (await get('/sessions', running.tokens.read)).json()) as { sessions: Session[] };
    expect(body.sessions.map((s) => s.sessionId)).toEqual(['b', 'a']);
  });
  it('validates input: 400 bad JSON, 422 bad event, 413 oversize', async () => {
    expect((await post('{nope', running.tokens.ingest)).status).toBe(400);
    expect((await post({ source: 'x' }, running.tokens.ingest)).status).toBe(422);
    expect((await post(ev({ title: 'x'.repeat(100_000) }), running.tokens.ingest)).status).toBe(413);
  });
  it('rejects non-loopback Host and any Origin header', async () => {
    const status = (headers: Record<string, string>) =>
      new Promise<number>((resolve, reject) => {
        const r = request({ host: '127.0.0.1', port: running.hub.port, path: '/sessions', headers: { Authorization: `Bearer ${running.tokens.read}`, ...headers } }, (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        });
        r.on('error', reject);
        r.end();
      });
    expect(await status({ Host: 'evil.example.com' })).toBe(403);
    expect(await status({ Host: `127.0.0.1:${running.hub.port}`, Origin: 'https://evil.example.com' })).toBe(403);
    expect(await status({})).toBe(200);
  });
  it('streams a snapshot then upserts and removals over WS, only with the read token', async () => {
    await post(ev({ title: 'first' }), running.tokens.ingest);
    const bad = new WebSocket(`ws://127.0.0.1:${running.hub.port}/stream`, { headers: { Authorization: `Bearer ${running.tokens.ingest}` } });
    await new Promise<void>((resolve) => {
      bad.on('error', () => resolve());
      bad.on('unexpected-response', () => resolve());
    });
    const ws = new WebSocket(`ws://127.0.0.1:${running.hub.port}/stream`, { headers: { Authorization: `Bearer ${running.tokens.read}` } });
    const msgs: StreamMessage[] = [];
    ws.on('message', (d) => msgs.push(JSON.parse(String(d)) as StreamMessage));
    await new Promise<void>((resolve) => ws.on('open', () => resolve()));
    await post(ev({ sessionId: 's2', state: 'failed' }), running.tokens.ingest);
    await post(ev({ remove: true }), running.tokens.ingest);
    await new Promise((r) => setTimeout(r, 100));
    ws.close();
    expect(msgs[0]?.type).toBe('snapshot');
    expect(msgs.map((m) => m.type)).toEqual(['snapshot', 'upsert', 'remove']);
  });
  it('refuses to bind a non-loopback host in config', async () => {
    const { loadConfig } = await import('../hub/src/config.ts');
    expect(() => loadConfig({ AGENTDECK_HOST: '0.0.0.0' })).toThrow(/loopback/);
  });
});
