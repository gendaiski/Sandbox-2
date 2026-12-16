/**
 * Emits fake sessions in every state so the plugin can be tested without live agents.
 *   npm run mock            seed + keep moving states until Ctrl+C (removes its sessions on exit)
 *   npm run mock -- --once  seed once and exit (sessions stay until the hub TTL)
 */
import type { AgentEvent, AgentState, Source } from '@agentdeck/shared';
import { postEvent, readIngestConfig } from '../adapters/common/client.ts';

interface Fake {
  id: string;
  source: Source;
  title: string;
  project: string;
  state: AgentState;
  agoMin: number;
  prs: number;
}

const FAKES: Fake[] = [
  { id: 'mock-1', source: 'claude-code', title: 'Polish inline resume editing UX', project: 'resume-tailor', state: 'needs-you', agoMin: 2, prs: 1 },
  { id: 'mock-2', source: 'codex', title: 'logi options', project: 'scratch', state: 'working', agoMin: 7, prs: 0 },
  { id: 'mock-3', source: 'cursor', title: 'Hosted Frame Thumbnail Renderer Refactor', project: 'subhanio-platform', state: 'working', agoMin: 26, prs: 2 },
  { id: 'mock-4', source: 'claude-code', title: 'Identify high-performing posts', project: 'subhanio-platform', state: 'starting', agoMin: 0, prs: 0 },
  { id: 'mock-5', source: 'codex', title: 'Open linked pull requests', project: 't3code', state: 'waiting', agoMin: 14, prs: 12 },
  { id: 'mock-6', source: 'claude-code', title: 'cat feed tracker', project: 'scratch', state: 'failed', agoMin: 41, prs: 0 },
  { id: 'mock-7', source: 'cursor', title: 'Enable linked environments', project: 'scratch', state: 'done', agoMin: 95, prs: 2 },
  { id: 'mock-8', source: 'codex', title: 'tv adb', project: 'scratch', state: 'stopped', agoMin: 190, prs: 0 },
  { id: 'mock-9', source: 'claude-code', title: 'Pre-AI transcript style model migration plan', project: 'content-platform', state: 'idle', agoMin: 300, prs: 0 },
  { id: 'mock-10', source: 'claude-code', title: '修复登录页面的响应式布局问题 🚀', project: '网站', state: 'working', agoMin: 3, prs: 1 },
  { id: 'mock-11', source: 'codex', title: 'ThisIsAnExtremelyLongSingleWordTitleWithoutAnySpacesToTestWrapping', project: 'a-very-long-project-name-that-needs-ellipsis', state: 'done', agoMin: 12, prs: 20 },
];

const cfg = readIngestConfig();
if (!cfg) {
  console.error('No ingest token. Start the hub once (npm run dev) so ~/.agentdeck/tokens.json exists.');
  process.exit(1);
}
const once = process.argv.includes('--once');
const now = Date.now();

function event(f: Fake, state: AgentState, since: number): AgentEvent {
  return {
    source: f.source,
    sessionId: f.id,
    state,
    title: f.title,
    project: f.project,
    cwd: `/mock/${f.project}`,
    ts: since,
    prUrls: Array.from({ length: f.prs }, (_, i) => `https://github.com/example/${f.project.replace(/[^\w-]/g, 'x')}/pull/${100 + i}`),
  };
}

for (const f of FAKES) {
  if (!(await postEvent(event(f, f.state, now - f.agoMin * 60_000), cfg))) console.error(`[mock] hub rejected or unreachable for ${f.id}`);
}
console.log(`[mock] seeded ${FAKES.length} sessions in every state`);
if (once) process.exit(0);

// Transitions every 8 s: working -> needs-you -> working -> done -> working ...
const cycle: AgentState[] = ['working', 'needs-you', 'working', 'done', 'failed', 'working'];
let step = 0;
const timer = setInterval(() => {
  step++;
  const f = FAKES[(step * 3) % FAKES.length];
  if (!f) return;
  const state = cycle[step % cycle.length] ?? 'working';
  void postEvent(event(f, state, Date.now()), cfg);
  console.log(`[mock] ${f.id} -> ${state}`);
}, 8000);

const cleanup = async () => {
  clearInterval(timer);
  for (const f of FAKES) await postEvent({ source: f.source, sessionId: f.id, state: 'idle', remove: true }, cfg);
  process.exit(0);
};
process.on('SIGINT', () => void cleanup());
process.on('SIGTERM', () => void cleanup());
console.log('[mock] cycling states every 8 s; Ctrl+C removes the mock sessions');
