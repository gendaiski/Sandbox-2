import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { AgentEvent } from '@agentdeck/shared';

export interface IngestConfig {
  url: URL;
  token: string;
}

const home = () => process.env.AGENTDECK_HOME ?? join(homedir(), '.agentdeck');

/** Hub URL and ingest token. Env overrides: AGENTDECK_URL, AGENTDECK_INGEST_TOKEN. Returns undefined if no token is available. */
export function readIngestConfig(env: NodeJS.ProcessEnv = process.env): IngestConfig | undefined {
  let token = env.AGENTDECK_INGEST_TOKEN;
  if (!token) {
    try {
      token = (JSON.parse(readFileSync(join(home(), 'tokens.json'), 'utf8')) as { ingest?: string }).ingest;
    } catch {
      return undefined;
    }
  }
  if (!token) return undefined;
  const url = new URL(env.AGENTDECK_URL ?? `http://127.0.0.1:${env.AGENTDECK_PORT ?? '39270'}`);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return undefined; // loopback only, by design
  return { url, token };
}

/** POSTs one event to the hub. Never throws and never waits longer than timeoutMs: agent hooks must not slow the agent down. */
export function postEvent(event: AgentEvent, cfg: IngestConfig | undefined = readIngestConfig(), timeoutMs = 800): Promise<boolean> {
  if (!cfg) return Promise.resolve(false);
  return new Promise((resolve) => {
    const body = JSON.stringify(event);
    const req = request(
      {
        host: cfg.url.hostname.replace(/^\[|\]$/g, ''),
        port: cfg.url.port || 80,
        path: '/event',
        method: 'POST',
        timeout: timeoutMs,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), Authorization: `Bearer ${cfg.token}` },
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve((res.statusCode ?? 500) < 300));
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
    req.end(body);
  });
}
