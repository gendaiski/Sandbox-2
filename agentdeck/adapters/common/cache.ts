import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** What a hook remembers about a session between invocations (each hook is a fresh process). */
export interface SessionCache {
  /** Window-owning process, found once per session (finding it spawns a process, so it is not repeated). */
  pid?: number;
  hostChecked?: boolean;
  /** A title was already derived from the first prompt; later prompts do not replace it. */
  titled?: boolean;
}

const home = () => process.env.AGENTDECK_HOME ?? join(homedir(), '.agentdeck');
const dir = () => join(home(), 'cache');
const safe = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100);
const file = (source: string, id: string) => join(dir(), `${safe(source)}-${safe(id)}.json`);

export function readCache(source: string, id: string): SessionCache {
  try {
    const v = JSON.parse(readFileSync(file(source, id), 'utf8')) as SessionCache;
    return typeof v === 'object' && v ? v : {};
  } catch {
    return {};
  }
}

export function writeCache(source: string, id: string, c: SessionCache): void {
  try {
    mkdirSync(dir(), { recursive: true, mode: 0o700 });
    const f = file(source, id);
    const tmp = `${f}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(c), { mode: 0o600 });
    renameSync(tmp, f);
  } catch {
    /* a hook must never fail because of its cache */
  }
}

export function removeCache(source: string, id: string): void {
  rmSync(file(source, id), { force: true });
}

/** Deletes cache files untouched for `maxAgeMs` (sessions that ended without a SessionEnd). */
export function pruneCache(maxAgeMs = 7 * 24 * 3600_000, now = Date.now()): void {
  try {
    for (const f of readdirSync(dir())) {
      const p = join(dir(), f);
      if (now - statSync(p).mtimeMs > maxAgeMs) rmSync(p, { force: true });
    }
  } catch {
    /* no cache dir yet */
  }
}
