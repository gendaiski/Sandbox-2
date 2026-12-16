import { describe, expect, it } from 'vitest';
import { extractPrUrls, formatElapsed, parseEvent, projectFromCwd, sortSessions, type AgentState } from '@agentdeck/shared';

const s = (id: string, state: AgentState, updatedAt: number) => ({ id, state, updatedAt });

describe('sortSessions', () => {
  it('orders needs-you > failed > working > waiting > done > idle', () => {
    const input = [
      s('idle', 'idle', 9), s('done', 'done', 9), s('wait', 'waiting', 9), s('work', 'working', 9),
      s('fail', 'failed', 9), s('need', 'needs-you', 1),
    ];
    expect(sortSessions(input).map((x) => x.id)).toEqual(['need', 'fail', 'work', 'wait', 'done', 'idle']);
  });
  it('puts starting right after working and stopped with idle', () => {
    const out = sortSessions([s('a', 'stopped', 5), s('b', 'starting', 5), s('c', 'working', 5), s('d', 'waiting', 5)]);
    expect(out.map((x) => x.id)).toEqual(['c', 'b', 'd', 'a']);
  });
  it('breaks ties by most recent, then id, and does not mutate input', () => {
    const input = [s('b', 'done', 10), s('a', 'done', 10), s('c', 'done', 20)];
    const copy = [...input];
    expect(sortSessions(input).map((x) => x.id)).toEqual(['c', 'a', 'b']);
    expect(input).toEqual(copy);
  });
  it('key 1 is the needs-you session even if older than a working one', () => {
    const out = sortSessions([s('w', 'working', 1000), s('n', 'needs-you', 1)]);
    expect(out[0]?.id).toBe('n');
  });
  it('handles empty input', () => {
    expect(sortSessions([])).toEqual([]);
  });
});

describe('parseEvent', () => {
  const base = { source: 'claude-code', sessionId: 'abc', state: 'working' };
  it('accepts a minimal event', () => {
    expect(parseEvent(base).ok).toBe(true);
  });
  it('accepts the full documented shape', () => {
    const r = parseEvent({ ...base, title: 'T', project: 'p', needsInput: false, prUrls: ['https://github.com/o/r/pull/1'], cwd: '/x', ts: 1700000000000 });
    expect(r.ok).toBe(true);
  });
  it('rejects unknown source, state, missing id and extra keys', () => {
    expect(parseEvent({ ...base, source: 'vim' }).ok).toBe(false);
    expect(parseEvent({ ...base, state: 'exploding' }).ok).toBe(false);
    expect(parseEvent({ source: 'codex', state: 'idle' }).ok).toBe(false);
    expect(parseEvent({ ...base, sudo: true }).ok).toBe(false);
    expect(parseEvent(null).ok).toBe(false);
    expect(parseEvent('x').ok).toBe(false);
  });
  it('rejects non-http PR urls and oversize fields', () => {
    expect(parseEvent({ ...base, prUrls: ['javascript:alert(1)'] }).ok).toBe(false);
    expect(parseEvent({ ...base, prUrls: ['file:///etc/passwd'] }).ok).toBe(false);
    expect(parseEvent({ ...base, title: 'x'.repeat(301) }).ok).toBe(false);
    expect(parseEvent({ ...base, sessionId: '' }).ok).toBe(false);
  });
  it('needsInput:true forces needs-you, and needs-you sets needsInput', () => {
    const a = parseEvent({ ...base, needsInput: true });
    expect(a.ok && a.event.state).toBe('needs-you');
    const b = parseEvent({ ...base, state: 'needs-you' });
    expect(b.ok && b.event.needsInput).toBe(true);
  });
  it('reports a path in the error', () => {
    const r = parseEvent({ ...base, state: 'nope' });
    expect(!r.ok && r.error).toContain('state');
  });
});

describe('helpers', () => {
  it('formatElapsed', () => {
    expect(formatElapsed(-5)).toBe('0s');
    expect(formatElapsed(42_000)).toBe('42s');
    expect(formatElapsed(3 * 60_000 + 5)).toBe('3m');
    expect(formatElapsed(2 * 3600_000)).toBe('2h');
    expect(formatElapsed(50 * 3600_000)).toBe('2d');
  });
  it('projectFromCwd handles both slash styles', () => {
    expect(projectFromCwd('/home/u/proj/')).toBe('proj');
    expect(projectFromCwd('C:\\Users\\u\\my-app')).toBe('my-app');
    expect(projectFromCwd(undefined)).toBe('');
  });
  it('extractPrUrls finds, dedupes, ignores junk', () => {
    const t = 'Opened https://github.com/o/r/pull/12. See also https://github.com/o/r/pull/12 and https://gitlab.com/g/p/-/merge_requests/3)';
    expect(extractPrUrls(t)).toEqual(['https://github.com/o/r/pull/12', 'https://gitlab.com/g/p/-/merge_requests/3']);
    expect(extractPrUrls('nothing here')).toEqual([]);
    expect(extractPrUrls(undefined)).toEqual([]);
  });
});
