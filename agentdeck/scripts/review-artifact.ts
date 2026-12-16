/**
 * Generates the data for the AgentDeck review console (an interactive page for checking the system, front end and UX):
 *   out/review/tiles/*.png   key images from the REAL renderer (plugin/src/render), every demo session in every state
 *   out/review/gold/*.png    the renderer's golden images (all key designs)
 *   out/review/data.json     hook -> hub event rows from the REAL adapter mappers, verification matrix, checklist
 *   out/review/index.html    copy of docs/review/template.html
 */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderKey } from '../plugin/src/render/index.ts';
import type { KeyView } from '../plugin/src/render/types.ts';
import { mapLifecycle } from '../adapters/common/lifecycle.ts';
import { mapCodexNotify } from '../adapters/codex/notify.ts';
import { mapCursor } from '../adapters/cursor/map.ts';
import { SAMPLE_VIEWS } from '../tests/fixtures.ts';
import { STATES, type AgentState } from '@agentdeck/shared';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'out', 'review');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'tiles'), { recursive: true });
mkdirSync(join(out, 'gold'), { recursive: true });

// ---- demo sessions (same flavour as `npm run mock`) -------------------------------------------------------------
const pr = (repo: string, ns: number[]) => ns.map((n) => `https://github.com/acme/${repo}/pull/${n}`);
const SESSIONS = [
  { id: 'cc-resume', source: 'claude-code', title: 'Add rate limiting to the public API', project: 'api-gateway', prs: pr('api-gateway', [214]), start: 'needs-you' },
  { id: 'cu-frames', source: 'cursor', title: 'Refactor invoice PDF renderer', project: 'billing-service', prs: pr('platform', [88, 91]), start: 'working' },
  { id: 'cx-logi', source: 'codex', title: 'Fix flaky login test', project: 'scratch', prs: [], start: 'working' },
  { id: 'cx-prs', source: 'codex', title: 'Migrate dashboard to new charts', project: 'web-dashboard', prs: pr('web-dashboard', [31, 32, 35]), start: 'waiting' },
  { id: 'cc-posts', source: 'claude-code', title: 'Summarise the weekly error logs', project: 'billing-service', prs: [], start: 'starting' },
  { id: 'cc-cat', source: 'claude-code', title: 'Fix timezone bug in scheduler', project: 'scratch', prs: [], start: 'failed' },
  { id: 'cu-env', source: 'cursor', title: 'Enable the staging environment', project: 'scratch', prs: pr('scratch', [7, 9]), start: 'done' },
  { id: 'cc-cjk', source: 'claude-code', title: '修复登录页面的响应式布局问题', project: '网站', prs: [], start: 'working' },
] as const;
const ELAPSED: Record<AgentState, string> = { 'needs-you': '2m', working: '7m', starting: '4s', waiting: '14m', done: '1h', failed: '41m', stopped: '3h', idle: '2d' };

const write = (rel: string, v: KeyView) => {
  writeFileSync(join(out, rel), renderKey(v, 196));
  return rel;
};

const tiles: Record<string, Record<string, string>> = {};
for (const s of SESSIONS) {
  const t: Record<string, string> = {};
  tiles[s.id] = t;
  for (const st of STATES) {
    t[st] = write(`tiles/${s.id}-${st}.png`, { kind: 'session', source: s.source, state: st, title: s.title, project: s.project, elapsed: ELAPSED[st], prCount: s.prs.length });
  }
  t['needs-you-pulse'] = write(`tiles/${s.id}-needs-you-pulse.png`, { kind: 'session', source: s.source, state: 'needs-you', title: s.title, project: s.project, elapsed: ELAPSED['needs-you'], prCount: s.prs.length, pulse: 1 });
}
const back: Record<string, string> = {};
const prTiles: Record<string, string> = {};
for (const s of SESSIONS) {
  if (!s.prs.length) continue;
  back[s.id] = write(`tiles/back-${s.id}.png`, { kind: 'back', title: s.title });
  s.prs.forEach((u) => (prTiles[u] = write(`tiles/pr-${/(\d+)$/.exec(u)?.[1] ?? 'x'}-${s.id}.png`, { kind: 'pr', url: u })));
}
const status: Record<string, string> = {};
for (const k of ['connecting', 'offline', 'unauthorized', 'empty'] as const) status[k] = write(`tiles/status-${k}.png`, { kind: 'status', status: k });
const blank = write('tiles/blank.png', { kind: 'blank' });

// ---- golden gallery --------------------------------------------------------------------------------------------
const goldDir = join(root, 'tests', '__golden__');
const GOLD_LABEL: Record<string, string> = {
  'needs-you': 'Needs you', 'needs-you-pulse': 'Needs you, pulse frame', working: 'Working', 'working-long': 'Working, long title and 2 PRs', starting: 'Starting', waiting: 'Waiting, 12 PRs',
  failed: 'Failed', done: 'Done', stopped: 'Stopped', idle: 'Idle', 'long-word': 'Unbreakable long word, 20 PRs', 'identifier-title': 'Identifier-style title', cjk: 'Chinese title',
  flash: 'Press flash', back: 'Back key', pr: 'PR key', 'status-connecting': 'Hub connecting', 'status-offline': 'Hub offline', 'status-unauthorized': 'Token problem', 'status-empty': 'No agents', blank: 'Blank key',
};
const gold = Object.keys(SAMPLE_VIEWS).map((name) => {
  const file = `gold/${name}.png`;
  copyFileSync(join(goldDir, `${name}.png`), join(out, file));
  return { name, label: GOLD_LABEL[name] ?? name, file };
});

// ---- hook rows from the REAL mappers ---------------------------------------------------------------------------
const NOW = 1_700_000_000_000;
const PRURL = 'https://github.com/acme/web/pull/42';
type Row = { agent: string; event: string; trust: string; payload: unknown; mapped: unknown; state: string; note: string };
const rows: Row[] = [];
const cc = (name: string, extra: Record<string, unknown> = {}) => ({ session_id: 'sess-1', cwd: '/work/web', hook_event_name: name, transcript_path: '/t.jsonl', permission_mode: 'default', ...extra });
const strip = (e: unknown) => {
  if (!e || typeof e !== 'object') return e;
  const { ts: _ts, ...rest } = e as Record<string, unknown>;
  return rest;
};
function addLifecycle(agent: 'claude-code' | 'codex', trust: string, event: string, extra: Record<string, unknown>, note: string) {
  const payload = agent === 'codex' ? { session_id: 'th-1', cwd: '/work/web', hook_event_name: event, model: 'gpt-x', turn_id: 'turn-1', ...extra } : cc(event, extra);
  const m = mapLifecycle(agent, payload, { now: NOW, cache: { titled: false } });
  rows.push({ agent, event, trust, payload, mapped: m ? strip(m.event) : null, state: m ? (m.event.remove ? 'removed' : m.event.state) : 'ignored', note });
}
const CC: [string, Record<string, unknown>, string][] = [
  ['SessionStart', { source: 'startup', model: 'claude-x' }, 'A session appears on a key.'],
  ['UserPromptSubmit', { prompt: 'Implement rate limiting for the API' }, 'First prompt becomes the title when the session has no session_title.'],
  ['PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'npm publish' } }, 'Fires immediately. This event can allow or deny, so the script prints nothing.'],
  ['Notification', { notification_type: 'permission_prompt', message: 'Claude needs your permission' }, 'Same state, arrives about 6 s later.'],
  ['Notification', { notification_type: 'elicitation_dialog' }, 'A question for you.'],
  ['Notification', { notification_type: 'idle_prompt' }, 'About 60 s after finishing.'],
  ['Notification', { notification_type: 'auth_success' }, 'Not a state change, so it is ignored.'],
  ['PostToolUse', { tool_name: 'Bash', tool_input: { command: 'gh pr create --fill' }, tool_response: { stdout: `${PRURL}\n` } }, 'Also what clears needs-you once you answered. PR link taken from the output of a PR command.'],
  ['PostToolUseFailure', { tool_name: 'Bash', tool_response: 'exit 1' }, 'A failed tool call is still activity.'],
  ['Stop', { last_assistant_message: `Opened ${PRURL} for review`, background_tasks: [] }, 'PR link taken from the final message.'],
  ['Stop', { last_assistant_message: 'Tests are running in the background', background_tasks: [{ id: 'b1' }] }, 'Background tasks still running.'],
  ['StopFailure', { error: 'rate_limit' }, 'The turn ended on an API error.'],
  ['Interrupt', { source: 'user', reason: 'stop' }, 'You pressed Esc.'],
  ['SessionEnd', { reason: 'logout' }, 'The key is released.'],
];
for (const [e, x, n] of CC) addLifecycle('claude-code', 'Documented by Anthropic', e, x, n);
const CX: [string, Record<string, unknown>, string][] = [
  ['SessionStart', {}, ''], ['UserPromptSubmit', { prompt: 'Refactor the billing module' }, ''], ['PermissionRequest', { tool_name: 'shell' }, 'Whether this fires for every approval prompt is an open question.'],
  ['PostToolUse', {}, ''], ['Stop', { last_assistant_message: 'Done' }, ''], ['Interrupt', {}, ''], ['SessionEnd', {}, ''],
];
for (const [e, x, n] of CX) addLifecycle('codex', 'Source code only, docs unreachable', e, x, n);
{
  const p = { type: 'agent-turn-complete', thread_id: 'th-2', turn_id: 'u1', cwd: '/work/api', input_messages: ['Add rate limiting'], last_assistant_message: `PR: ${PRURL}` };
  const m = mapCodexNotify(p, NOW, {});
  rows.push({ agent: 'codex', event: 'notify: agent-turn-complete', trust: 'Source code only, docs unreachable', payload: p, mapped: m ? strip(m.event) : null, state: m?.event.state ?? 'ignored', note: 'Legacy notify program. It can only say "done", never "needs you".' });
}
const CU: [string, Record<string, unknown>, string][] = [
  ['sessionStart', {}, ''], ['postToolUse', {}, ''], ['stop', { status: 'completed' }, ''], ['stop', { status: 'aborted' }, ''], ['stop', { status: 'error' }, ''], ['sessionEnd', {}, ''],
];
for (const [e, x, n] of CU) {
  const p = { hook_event_name: e, conversation_id: 'cv-1', workspace_roots: ['/work/app'], ...x };
  const m = mapCursor(p, { now: NOW, cache: {} });
  rows.push({ agent: 'cursor', event: e + (x.status ? ` (${String(x.status)})` : ''), trust: 'Unverified, docs redirected', payload: p, mapped: m ? strip(m.event) : null, state: m ? (m.event.remove ? 'removed' : m.event.state) : 'ignored', note: n || 'Cursor documents no "waiting for approval" event, so a Cursor key never turns orange.' });
}

// ---- verification facts ----------------------------------------------------------------------------------------
const simSrc = readFileSync(join(root, 'scripts', 'sim-check.ts'), 'utf8');
const simChecks = [...simSrc.matchAll(/await check\((?:'([^']+)'|`([^`]+)`)/g)].map((m) => (m[1] ?? m[2] ?? '').replace(/ under \$\{pluginNode\}/, ''));
const tests = [
  { file: 'shared', n: 14, what: 'sorter, schema, PR links, elapsed time' },
  { file: 'hub', n: 18, what: 'token scopes, loopback and Origin checks, persistence, TTL, stale handling' },
  { file: 'render', n: 42, what: 'layout snapshots, PNG size, 21 golden images' },
  { file: 'plugin', n: 36, what: 'update throttle, press tracker, slots, PR view, sound, settings, focus commands' },
  { file: 'adapters', n: 30, what: 'event mapping, config merge, real hook script against a real hub' },
];

const data = {
  generated: new Date().toISOString().slice(0, 10),
  sessions: SESSIONS, states: STATES, elapsed: ELAPSED, tiles, back, prTiles, status, blank, gold, rows, simChecks, tests,
};
writeFileSync(join(out, 'data.json'), JSON.stringify(data));
const inline = (v: unknown): unknown => {
  if (typeof v === 'string') return /^(tiles|gold)\/.+\.png$/.test(v) ? `data:image/png;base64,${readFileSync(join(out, v)).toString('base64')}` : v;
  if (Array.isArray(v)) return v.map(inline);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, inline(x)]));
  return v;
};
const page = readFileSync(join(root, 'docs', 'review', 'template.html'), 'utf8').replace('/*__DATA__*/null', () => JSON.stringify(inline(data)).replace(/</g, '\\u003c'));
writeFileSync(join(out, 'index.html'), page);
console.log(`review data: ${readdirSync(join(out, 'tiles')).length} tiles, ${gold.length} golden, ${rows.length} hook rows, ${simChecks.length} simulator checks -> ${out}`);
