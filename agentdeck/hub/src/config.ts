import { homedir } from 'node:os';
import { join } from 'node:path';

export interface HubConfig {
  host: string;
  port: number;
  home: string;
  ttlMs: number;
  staleMs: number;
  /** needs-you sessions wait for a human, so they are kept far longer than working ones. */
  needsYouStaleMs: number;
}

export const DEFAULT_PORT = 39270;

export function agentdeckHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.AGENTDECK_HOME ?? join(homedir(), '.agentdeck');
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): HubConfig {
  const num = (v: string | undefined, d: number) => {
    const n = Number(v);
    return v !== undefined && Number.isFinite(n) && n > 0 ? n : d;
  };
  const host = env.AGENTDECK_HOST ?? '127.0.0.1';
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error(`AGENTDECK_HOST must be a loopback address, got "${host}"`);
  }
  return {
    host,
    port: Math.trunc(num(env.AGENTDECK_PORT, DEFAULT_PORT)),
    home: agentdeckHome(env),
    ttlMs: num(env.AGENTDECK_TTL_HOURS, 12) * 3600_000,
    staleMs: num(env.AGENTDECK_STALE_MINUTES, 20) * 60_000,
    needsYouStaleMs: 4 * 3600_000,
  };
}
