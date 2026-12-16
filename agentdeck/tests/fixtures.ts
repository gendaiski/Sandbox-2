import type { KeyView, SessionKey } from '../plugin/src/render/types.ts';

const s = (o: Partial<SessionKey> & Pick<SessionKey, 'state' | 'title'>): SessionKey => ({
  kind: 'session', source: 'claude-code', project: 'api-gateway', elapsed: '3m', prCount: 0, ...o,
});

/** Every key design the plugin can show. Names are golden-file names. */
export const SAMPLE_VIEWS: Record<string, KeyView> = {
  'needs-you': s({ state: 'needs-you', title: 'Add rate limiting to the public API', prCount: 1, elapsed: '2m' }),
  'needs-you-pulse': s({ state: 'needs-you', title: 'Add rate limiting to the public API', prCount: 1, elapsed: '2m', pulse: 1 }),
  working: s({ state: 'working', title: 'Fix flaky login test', project: 'scratch', source: 'codex', elapsed: '7m' }),
  'working-long': s({ state: 'working', title: 'Refactor invoice PDF renderer', project: 'billing-service', source: 'cursor', prCount: 2, elapsed: '26m' }),
  starting: s({ state: 'starting', title: 'Summarise the weekly error logs', project: 'billing-service', elapsed: '4s' }),
  waiting: s({ state: 'waiting', title: 'Migrate dashboard to new charts', project: 'web-dashboard', source: 'codex', prCount: 12, elapsed: '14m' }),
  failed: s({ state: 'failed', title: 'Fix timezone bug in scheduler', project: 'scratch', elapsed: '41m' }),
  done: s({ state: 'done', title: 'Enable the staging environment', project: 'scratch', source: 'cursor', prCount: 2, elapsed: '1h' }),
  stopped: s({ state: 'stopped', title: 'Check disk usage', project: 'scratch', source: 'codex', elapsed: '3h' }),
  idle: s({ state: 'idle', title: 'Plan the database migration', project: 'data-pipeline', elapsed: '2d' }),
  'long-word': s({ state: 'done', title: 'ThisIsAnExtremelyLongSingleWordTitleWithoutAnySpacesToTestWrapping', project: 'a-very-long-project-name-that-needs-ellipsis', prCount: 20, elapsed: '12m' }),
  'identifier-title': s({ state: 'working', title: 'refactor/hub-session-store-and-persistence-layer', project: 'agentdeck', elapsed: '58s' }),
  cjk: s({ state: 'working', title: '修复登录页面的响应式布局问题', project: '网站', elapsed: '3m' }),
  'flash': { ...s({ state: 'done', title: 'Pressed key', project: 'agentdeck' }), flash: true },
  back: { kind: 'back', title: 'Add rate limiting to the public API' },
  pr: { kind: 'pr', url: 'https://github.com/acme/web-dashboard/pull/123' },
  'status-connecting': { kind: 'status', status: 'connecting' },
  'status-offline': { kind: 'status', status: 'offline' },
  'status-unauthorized': { kind: 'status', status: 'unauthorized' },
  'status-empty': { kind: 'status', status: 'empty' },
  blank: { kind: 'blank' },
};
