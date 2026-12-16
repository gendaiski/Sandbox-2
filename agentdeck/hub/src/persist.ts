import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Session } from '@agentdeck/shared';
import type { SessionStore } from './store.ts';

export function loadSessions(home: string): Session[] {
  try {
    const raw = JSON.parse(readFileSync(join(home, 'sessions.json'), 'utf8')) as { sessions?: Session[] };
    return Array.isArray(raw.sessions) ? raw.sessions.filter((s) => typeof s?.id === 'string') : [];
  } catch {
    return [];
  }
}

/** Debounced atomic JSON persistence (write temp file, rename). Returns a flush function. */
export function persistSessions(store: SessionStore, home: string, delayMs = 500): { flush(): void; stop(): void } {
  const file = join(home, 'sessions.json');
  let timer: NodeJS.Timeout | undefined;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    try {
      mkdirSync(dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify({ version: 1, sessions: store.list() }), { mode: 0o600 });
      renameSync(tmp, file);
    } catch (e) {
      console.error('[hub] could not persist sessions:', (e as Error).message);
    }
  };
  const schedule = () => {
    timer ??= setTimeout(flush, delayMs);
    timer.unref();
  };
  store.on('upsert', schedule);
  store.on('remove', schedule);
  return {
    flush,
    stop: () => {
      store.off('upsert', schedule);
      store.off('remove', schedule);
      if (timer) clearTimeout(timer);
    },
  };
}
