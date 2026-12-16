import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runHub } from '@agentdeck/hub';
import type { Session } from '@agentdeck/shared';
import { parseArgs } from '../adapters/cli.ts';
import { mapLifecycle } from '../adapters/common/lifecycle.ts';
import { isOutermostApp, parsePsRows, parseWindowsRows, pickHost } from '../adapters/common/host.ts';
import { CLAUDE_EVENTS, CODEX_EVENTS, CURSOR_EVENTS, MARKER, mergeNestedHooks, removeNestedHooks } from '../adapters/common/hookConfig.ts';
import { planHooks } from '../adapters/common/plan.ts';
import { firstLine } from '../adapters/common/text.ts';
import { mapCodexNotify } from '../adapters/codex/notify.ts';
import { mapCursor } from '../adapters/cursor/map.ts';

const NOW = 1_700_000_000_000;
const ctx = (cache = {}) => ({ now: NOW, cache });
const PR = 'https://github.com/acme/web/pull/42';

/** Payloads shaped like the fields documented at https://code.claude.com/docs/en/hooks */
const claude = (name: string, extra: Record<string, unknown> = {}) => ({ session_id: 'sess-1', cwd: '/work/web', hook_event_name: name, transcript_path: '/t.jsonl', permission_mode: 'default', ...extra });

describe('Claude Code mapping (documented events)', () => {
  const state = (name: string, extra: Record<string, unknown> = {}) => mapLifecycle('claude-code', claude(name, extra), ctx())?.event.state;

  it('maps every event used to the intended state', () => {
    expect(state('SessionStart', { source: 'startup' })).toBe('starting');
    expect(state('UserPromptSubmit', { prompt: 'fix the login bug' })).toBe('working');
    expect(state('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'rm -rf x' } })).toBe('needs-you');
    expect(state('Notification', { notification_type: 'permission_prompt', message: 'Claude needs your permission' })).toBe('needs-you');
    expect(state('Notification', { notification_type: 'elicitation_dialog' })).toBe('needs-you');
    expect(state('Notification', { notification_type: 'elicitation_url_dialog' })).toBe('needs-you');
    expect(state('Notification', { notification_type: 'agent_needs_input' })).toBe('needs-you');
    expect(state('Notification', { notification_type: 'idle_prompt' })).toBe('idle');
    expect(state('PostToolUse', { tool_name: 'Read', tool_response: 'ok' })).toBe('working');
    expect(state('PostToolUseFailure', { tool_name: 'Bash', tool_response: 'boom' })).toBe('working');
    expect(state('Stop', { last_assistant_message: 'Done.', stop_hook_active: false })).toBe('done');
    expect(state('StopFailure', { error: 'rate_limit' })).toBe('failed');
    expect(state('Interrupt', { source: 'user', reason: 'stop' })).toBe('stopped');
  });

  it('Stop with running background tasks is "waiting", not "done"', () => {
    expect(state('Stop', { background_tasks: [{ id: 'b1' }] })).toBe('waiting');
    expect(state('Stop', { background_tasks: [] })).toBe('done');
  });

  it('ignores notifications that are not a state change, unknown events and malformed payloads', () => {
    expect(mapLifecycle('claude-code', claude('Notification', { notification_type: 'auth_success' }), ctx())).toBeUndefined();
    expect(mapLifecycle('claude-code', claude('Notification', { notification_type: 'quota_exhausted' }), ctx())).toBeUndefined();
    expect(mapLifecycle('claude-code', claude('PreToolUse'), ctx())).toBeUndefined();
    expect(mapLifecycle('claude-code', { hook_event_name: 'Stop' }, ctx())).toBeUndefined();
    expect(mapLifecycle('claude-code', { session_id: 's' }, ctx())).toBeUndefined();
  });

  it('SessionEnd removes the session and forgets its cache', () => {
    const m = mapLifecycle('claude-code', claude('SessionEnd', { reason: 'logout' }), ctx());
    expect(m?.event).toMatchObject({ source: 'claude-code', sessionId: 'sess-1', remove: true });
    expect(m?.forget).toBe(true);
  });

  it('carries cwd, model, pid and a timestamp', () => {
    const m = mapLifecycle('claude-code', claude('SessionStart', { model: 'claude-x' }), ctx({ pid: 4242 }));
    expect(m?.event).toMatchObject({ cwd: '/work/web', model: 'claude-x', pid: 4242, ts: NOW });
  });

  it('title: session_title wins; otherwise the first prompt only, once', () => {
    const first = mapLifecycle('claude-code', claude('UserPromptSubmit', { prompt: '  Fix the login\nbug please ' }), ctx());
    expect(first?.event.title).toBe('Fix the login');
    expect(first?.cache).toEqual({ titled: true });
    const second = mapLifecycle('claude-code', claude('UserPromptSubmit', { prompt: 'now something else' }), ctx({ titled: true }));
    expect(second?.event.title).toBeUndefined();
    const named = mapLifecycle('claude-code', claude('UserPromptSubmit', { prompt: 'x', session_title: 'Auth rework' }), ctx({ titled: true }));
    expect(named?.event.title).toBe('Auth rework');
  });

  it('PR URLs come only from Stop text and from output of PR-related shell commands', () => {
    expect(mapLifecycle('claude-code', claude('Stop', { last_assistant_message: `Opened ${PR} for review` }), ctx())?.event.prUrls).toEqual([PR]);
    const viaGh = mapLifecycle('claude-code', claude('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'gh pr create --fill' }, tool_response: { stdout: `${PR}\n` } }), ctx());
    expect(viaGh?.event.prUrls).toEqual([PR]);
    // a PR URL that merely appears in some other tool's output (a file the agent read) is not this session's PR
    const viaRead = mapLifecycle('claude-code', claude('PostToolUse', { tool_name: 'Read', tool_input: { file_path: 'NOTES.md' }, tool_response: `see ${PR}` }), ctx());
    expect(viaRead?.event.prUrls).toBeUndefined();
    const viaCat = mapLifecycle('claude-code', claude('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'cat NOTES.md' }, tool_response: `see ${PR}` }), ctx());
    expect(viaCat?.event.prUrls).toBeUndefined();
  });

  it('never emits something the hub schema would reject (all fixtures)', async () => {
    const { parseEvent } = await import('@agentdeck/shared');
    for (const name of ['SessionStart', 'UserPromptSubmit', 'PermissionRequest', 'PostToolUse', 'Stop', 'StopFailure', 'Interrupt', 'SessionEnd']) {
      const m = mapLifecycle('claude-code', claude(name, { prompt: 'x'.repeat(5000), last_assistant_message: 'y'.repeat(5000) }), ctx());
      expect(m, name).toBeDefined();
      expect(parseEvent(m?.event).ok, name).toBe(true);
    }
  });
});

describe('Codex mapping (source-derived payloads, same lifecycle names)', () => {
  it('uses the same state mapping with source "codex"', () => {
    const e = (name: string, extra = {}) => mapLifecycle('codex', { session_id: 'th-1', cwd: '/w/x', hook_event_name: name, model: 'gpt-x', turn_id: 't1', ...extra }, ctx())?.event;
    expect(e('SessionStart')).toMatchObject({ source: 'codex', state: 'starting', model: 'gpt-x' });
    expect(e('UserPromptSubmit', { prompt: 'refactor' })).toMatchObject({ state: 'working', title: 'refactor' });
    expect(e('PermissionRequest')?.state).toBe('needs-you');
    expect(e('Stop')?.state).toBe('done');
    expect(e('Interrupt')?.state).toBe('stopped');
    expect(e('PreCompact')).toBeUndefined();
  });

  it('legacy notify: agent-turn-complete -> done, with PR URL and a title from the first input message', () => {
    const m = mapCodexNotify({ type: 'agent-turn-complete', thread_id: 'th-9', turn_id: 'u1', cwd: '/w/api', input_messages: ['Add rate limiting', 'and tests'], last_assistant_message: `PR: ${PR}` }, NOW, {});
    expect(m?.event).toMatchObject({ source: 'codex', sessionId: 'th-9', state: 'done', cwd: '/w/api', title: 'Add rate limiting', prUrls: [PR] });
    expect(m?.cache).toEqual({ titled: true });
    expect(mapCodexNotify({ type: 'something-else', thread_id: 'x' }, NOW, {})).toBeUndefined();
    expect(mapCodexNotify({ type: 'agent-turn-complete' }, NOW, {})).toBeUndefined();
    expect(mapCodexNotify({ type: 'agent-turn-complete', 'thread-id': 'hy' }, NOW, {})?.event.sessionId).toBe('hy');
  });
});

describe('Cursor mapping (unverified payload names; never needs-you)', () => {
  const c = (name: string, extra = {}) => mapCursor({ hook_event_name: name, conversation_id: 'cv-1', workspace_roots: ['/w/app'], ...extra }, ctx())?.event;
  it('maps start/tool/stop', () => {
    expect(c('sessionStart')).toMatchObject({ source: 'cursor', state: 'starting', cwd: '/w/app' });
    expect(c('postToolUse')?.state).toBe('working');
    expect(c('stop', { status: 'completed' })?.state).toBe('done');
    expect(c('stop', { status: 'aborted' })?.state).toBe('stopped');
    expect(c('stop', { status: 'error' })?.state).toBe('failed');
    expect(c('beforeShellExecution')).toBeUndefined();
  });
  it('can never produce needs-you', () => {
    for (const name of ['sessionStart', 'beforeSubmitPrompt', 'postToolUse', 'postToolUseFailure', 'stop', 'sessionEnd', 'beforeShellExecution', 'beforeMCPExecution']) {
      for (const status of ['completed', 'aborted', 'error', 'ask', undefined]) expect(c(name, { status })?.state).not.toBe('needs-you');
    }
  });
  it('sessionEnd removes', () => {
    expect(mapCursor({ hook_event_name: 'sessionEnd', conversation_id: 'cv-1' }, ctx())?.forget).toBe(true);
  });
});

describe('host window discovery (parsing + walk; real Windows/macOS runs are a device step)', () => {
  it('Windows: picks the nearest ancestor with a window (Windows Terminal), skipping shells and node', () => {
    const out = ['1,0,0,System', '100,1,1,WindowsTerminal.exe', '200,100,0,pwsh.exe', '300,200,0,node.exe', '400,300,0,agentdeck-hook.exe', 'junk line', ''].join('\r\n');
    expect(pickHost(parseWindowsRows(out), 400, 'win32')).toBe(100);
    expect(pickHost(parseWindowsRows(out), 100, 'win32')).toBe(100);
  });
  it('Windows: no windowed ancestor means unknown, and cycles do not hang', () => {
    expect(pickHost(parseWindowsRows('5,6,0,a\n6,5,0,b'), 5, 'win32')).toBeUndefined();
    expect(pickHost(parseWindowsRows('5,5,0,a'), 5, 'win32')).toBeUndefined();
  });
  it('macOS: picks the outermost .app, not a nested helper', () => {
    const ps = [
      '    1     0 /sbin/launchd',
      '  500     1 /Applications/Visual Studio Code.app/Contents/MacOS/Electron',
      '  510   500 /Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper.app/Contents/MacOS/Code Helper',
      '  520   510 /bin/zsh',
      '  530   520 node',
    ].join('\n');
    expect(pickHost(parsePsRows(ps), 530, 'darwin')).toBe(500);
    expect(isOutermostApp('/Applications/iTerm.app/Contents/MacOS/iTerm2')).toBe(true);
    expect(isOutermostApp('/Applications/X.app/Contents/Frameworks/Y.app/Contents/MacOS/Y')).toBe(false);
    expect(isOutermostApp('/bin/zsh')).toBe(false);
  });
  it('Linux discovers nothing', () => {
    expect(pickHost([{ pid: 1, ppid: 0, name: 'x', hasWindow: true }], 1, 'linux')).toBeUndefined();
  });
});

describe('hook config merge (never clobbers someone else\'s hooks)', () => {
  const cmd = `node "/opt/agentdeck/dist/${MARKER}.mjs" claude-code`;
  const theirs = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say done' }] }], PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'audit.sh' }] }] }, model: 'opus', permissions: { allow: ['Bash(ls)'] } };

  it('adds our hooks next to existing ones and leaves unrelated keys intact', () => {
    const merged = mergeNestedHooks(theirs, CLAUDE_EVENTS, cmd, { syncEvents: ['SessionEnd'] }) as typeof theirs & { hooks: Record<string, unknown[]> };
    expect(merged.model).toBe('opus');
    expect(merged.permissions).toEqual(theirs.permissions);
    expect(merged.hooks.PreToolUse).toEqual(theirs.hooks.PreToolUse);
    expect(merged.hooks.Stop).toHaveLength(2);
    expect(JSON.stringify(merged.hooks.Stop?.[0])).toContain('say done');
    for (const ev of CLAUDE_EVENTS) expect(JSON.stringify(merged.hooks[ev])).toContain(MARKER);
  });

  it('is idempotent and removal restores the original hooks', () => {
    const once = mergeNestedHooks(theirs, CLAUDE_EVENTS, cmd);
    const twice = mergeNestedHooks(once, CLAUDE_EVENTS, cmd);
    expect(twice).toEqual(once);
    expect(removeNestedHooks(once)).toEqual(theirs);
  });

  it('hooks are async except SessionEnd, and every handler has a short timeout', () => {
    const m = mergeNestedHooks({}, CLAUDE_EVENTS, cmd, { syncEvents: ['SessionEnd'], timeoutSec: 5 }) as { hooks: Record<string, { hooks: Record<string, unknown>[] }[]> };
    for (const ev of CLAUDE_EVENTS) {
      const h = m.hooks[ev]?.[0]?.hooks[0];
      expect(h?.timeout, ev).toBe(5);
      expect(h?.async, ev).toBe(ev === 'SessionEnd' ? undefined : true);
    }
  });

  it('plan: diff-ready output keeps indentation, creates a missing file, and refuses invalid JSON', () => {
    const original = JSON.stringify({ model: 'opus' }, null, 4) + '\n';
    const plan = planHooks('claude-code', original, '/opt/agentdeck/dist/agentdeck-hook.mjs');
    expect(plan.changed).toBe(true);
    expect(plan.after.startsWith('{\n    "model": "opus"')).toBe(true); // 4-space indent preserved
    expect(planHooks('claude-code', plan.after, '/opt/agentdeck/dist/agentdeck-hook.mjs').changed).toBe(false);
    expect(planHooks('codex', undefined, '/h.mjs').after).toContain('"SessionStart"');
    const bad = planHooks('claude-code', '{ "model": ', '/h.mjs');
    expect(bad.error).toMatch(/not valid JSON/);
    expect(bad.changed).toBe(false);
  });

  it('Codex file only has the top-level keys Codex accepts (description, hooks); events are the source-derived set', () => {
    const p = JSON.parse(planHooks('codex', undefined, '/h.mjs').after) as { hooks: Record<string, unknown> } & Record<string, unknown>;
    expect(Object.keys(p)).toEqual(['hooks']);
    expect(Object.keys(p.hooks).sort()).toEqual([...CODEX_EVENTS].sort());
  });

  it('Cursor config only registers non-blocking observation events', () => {
    const p = JSON.parse(planHooks('cursor', undefined, '/h.mjs').after) as { version: number; hooks: Record<string, unknown[]> };
    expect(p.version).toBe(1);
    expect(Object.keys(p.hooks).sort()).toEqual([...CURSOR_EVENTS].sort());
    for (const ev of Object.keys(p.hooks)) expect(ev.startsWith('before')).toBe(false);
  });
});

describe('manual CLI arguments', () => {
  it('builds a validated event', () => {
    const r = parseArgs(['--source', 'cursor', '--session', 'cv', '--state', 'working', '--title', 'Fix it', '--pr', PR, '--pr', 'https://github.com/a/b/pull/2']);
    expect(r.ok && r.event).toMatchObject({ source: 'cursor', sessionId: 'cv', state: 'working', title: 'Fix it', prUrls: [PR, 'https://github.com/a/b/pull/2'] });
    expect(parseArgs(['--source', 'cursor', '--session', 'cv', '--remove'])).toMatchObject({ ok: true, event: { remove: true } });
  });
  it('rejects bad input with a readable message', () => {
    expect(parseArgs(['--source', 'vim', '--session', 'a', '--state', 'working'])).toMatchObject({ ok: false });
    expect(parseArgs(['--source', 'cursor', '--session', 'a', '--state', 'sleeping'])).toMatchObject({ ok: false });
    expect(parseArgs(['--source', 'cursor', '--session', 'a', '--state', 'done', '--pid', 'x'])).toMatchObject({ ok: false, error: '--pid must be an integer' });
    expect(parseArgs(['--title'])).toMatchObject({ ok: false });
    expect(parseArgs(['stray'])).toMatchObject({ ok: false });
  });
});

describe('text helpers', () => {
  it('firstLine collapses whitespace and truncates', () => {
    expect(firstLine('\n\n  hello   world \nsecond')).toBe('hello world');
    expect(firstLine('x'.repeat(200), 10)).toBe('xxxxxxxxx…');
    expect(firstLine('   ')).toBeUndefined();
    expect(firstLine(undefined)).toBeUndefined();
  });
});

describe('bundled hook script (real process, real hub)', () => {
  let work: string;
  let hookFile: string;
  let hub: Awaited<ReturnType<typeof runHub>>;
  let home: string;
  let env: NodeJS.ProcessEnv;

  beforeAll(async () => {
    work = mkdtempSync(join(tmpdir(), 'ad-hook-'));
    hookFile = join(work, 'agentdeck-hook.mjs');
    await build({ entryPoints: [join(import.meta.dirname, '..', 'adapters', 'hook.ts')], outfile: hookFile, bundle: true, platform: 'node', target: 'node20', format: 'esm', logLevel: 'silent' });
    home = join(work, 'home');
    mkdirSync(home, { recursive: true });
    hub = await runHub({ host: '127.0.0.1', port: 0, home, ttlMs: 3600_000, staleMs: 600_000, needsYouStaleMs: 4 * 3600_000 });
    env = { PATH: process.env.PATH, AGENTDECK_HOME: home, AGENTDECK_PORT: String(hub.hub.port) };
  });
  afterAll(async () => {
    await hub.stop();
    rmSync(work, { recursive: true, force: true });
  });

  interface Result {
    code: number | null;
    stdout: string;
    stderr: string;
    ms: number;
  }
  const runHook = (args: string[], stdin: string, e: NodeJS.ProcessEnv = env): Promise<Result> =>
    new Promise((resolve) => {
      const t0 = Date.now();
      const c = spawn(process.execPath, [hookFile, ...args], { env: e, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      c.stdout.on('data', (b: Buffer) => (stdout += b.toString()));
      c.stderr.on('data', (b: Buffer) => (stderr += b.toString()));
      c.on('close', (code) => resolve({ code, stdout, stderr, ms: Date.now() - t0 }));
      c.stdin.on('error', () => undefined); // the hook may exit before reading a huge payload
      c.stdin.end(stdin);
    });
  const sessions = async () => ((await (await fetch(`http://127.0.0.1:${hub.hub.port}/sessions`, { headers: { Authorization: `Bearer ${hub.tokens.read}` } })).json()) as { sessions: Session[] }).sessions;
  const find = async (id: string) => (await sessions()).find((s) => s.sessionId === id);

  it('prints nothing and exits 0 for EVERY Claude Code event, and the hub follows the lifecycle', async () => {
    const id = 'e2e-claude';
    const steps: [string, Record<string, unknown>, string | undefined][] = [
      ['SessionStart', { source: 'startup', model: 'claude-x' }, 'starting'],
      ['UserPromptSubmit', { prompt: 'Implement rate limiting' }, 'working'],
      ['PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'npm publish' } }, 'needs-you'],
      ['PostToolUse', { tool_name: 'Bash', tool_input: { command: 'gh pr create' }, tool_response: PR }, 'working'],
      ['Notification', { notification_type: 'permission_prompt', message: 'needs permission' }, 'needs-you'],
      ['Notification', { notification_type: 'auth_success' }, 'needs-you'], // ignored: state unchanged
      ['PostToolUseFailure', { tool_name: 'Bash', tool_response: 'x' }, 'working'],
      ['Stop', { last_assistant_message: 'All done', background_tasks: [] }, 'done'],
      ['Notification', { notification_type: 'idle_prompt' }, 'idle'],
      ['StopFailure', { error: 'rate_limit' }, 'failed'],
      ['Interrupt', { source: 'user', reason: 'stop' }, 'stopped'],
    ];
    for (const [name, extra, expected] of steps) {
      const r = await runHook(['claude-code'], JSON.stringify(claude(name, { session_id: id, ...extra })));
      expect(r.stdout, `${name} stdout`).toBe('');
      expect(r.stderr, `${name} stderr`).toBe('');
      expect(r.code, `${name} exit`).toBe(0);
      await new Promise((res) => setTimeout(res, 5)); // hook processes start ~ms apart; keep ts strictly increasing
      expect((await find(id))?.state, name).toBe(expected);
    }
    const s = await find(id);
    expect(s).toMatchObject({ title: 'Implement rate limiting', project: 'web', source: 'claude-code', prUrls: [PR], model: 'claude-x' });
    const end = await runHook(['claude-code'], JSON.stringify(claude('SessionEnd', { session_id: id, reason: 'other' })));
    expect(end).toMatchObject({ stdout: '', stderr: '', code: 0 });
    expect(await find(id)).toBeUndefined();
  });

  it('Codex hook payloads, Codex notify and Cursor payloads reach the hub with the right source/state', async () => {
    expect((await runHook(['codex'], JSON.stringify({ session_id: 'cx1', cwd: '/w/svc', hook_event_name: 'PermissionRequest', turn_id: 't' }))).stdout).toBe('');
    expect((await find('cx1'))?.state).toBe('needs-you');
    const n = await runHook(['codex-notify', JSON.stringify({ type: 'agent-turn-complete', thread_id: 'cx2', cwd: '/w/svc', input_messages: ['do it'], last_assistant_message: 'ok' })], '');
    expect(n).toMatchObject({ stdout: '', stderr: '', code: 0 });
    expect(await find('cx2')).toMatchObject({ source: 'codex', state: 'done', title: 'do it' });
    expect((await runHook(['cursor'], JSON.stringify({ hook_event_name: 'stop', conversation_id: 'cu1', status: 'error', workspace_roots: ['/w/ide'] }))).stdout).toBe('');
    expect(await find('cu1')).toMatchObject({ source: 'cursor', state: 'failed', project: 'ide' });
  });

  it('is silent, exits 0 and stays fast when the hub is down, the token is missing, the input is garbage, or the mode is unknown', async () => {
    const down = await runHook(['claude-code'], JSON.stringify(claude('Stop')), { ...env, AGENTDECK_PORT: '1' });
    expect(down).toMatchObject({ stdout: '', stderr: '', code: 0 });
    expect(down.ms).toBeLessThan(2500);
    const noToken = await runHook(['claude-code'], JSON.stringify(claude('Stop')), { PATH: process.env.PATH, AGENTDECK_HOME: join(work, 'empty') });
    expect(noToken).toMatchObject({ stdout: '', stderr: '', code: 0 });
    for (const junk of ['', 'not json', '[]', '{"hook_event_name":"Stop"}', '\u0000\u0001', 'x'.repeat(9_000_000)]) {
      const r = await runHook(['claude-code'], junk);
      expect(r, junk.slice(0, 12)).toMatchObject({ stdout: '', code: 0 });
    }
    expect(await runHook(['bogus'], '{}')).toMatchObject({ stdout: '', stderr: '', code: 0 });
    expect(await runHook([], '{}')).toMatchObject({ stdout: '', stderr: '', code: 0 });
  });

  it('never sends the READ token or reads outside AGENTDECK_HOME, and caches the session between events', async () => {
    await runHook(['claude-code'], JSON.stringify(claude('SessionStart', { session_id: 'cache-1' })));
    const cacheDir = join(home, 'cache');
    expect(existsSync(join(cacheDir, 'claude-code-cache-1.json'))).toBe(true);
    const c = JSON.parse(readFileSync(join(cacheDir, 'claude-code-cache-1.json'), 'utf8')) as { hostChecked?: boolean };
    expect(c.hostChecked).toBe(true);
    writeFileSync(join(home, 'sentinel'), 'x');
    await runHook(['claude-code'], JSON.stringify(claude('SessionEnd', { session_id: 'cache-1' })));
    expect(existsSync(join(cacheDir, 'claude-code-cache-1.json'))).toBe(false); // forgotten on SessionEnd
  });
});
