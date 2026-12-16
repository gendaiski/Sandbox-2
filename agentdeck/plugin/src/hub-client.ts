import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import type { Session, StreamMessage } from '@agentdeck/shared';

export type HubStatus = 'connecting' | 'online' | 'offline' | 'unauthorized';

export interface HubTarget {
  url: URL;
  token: string;
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** Resolves hub URL + READ token from settings, falling back to ~/.agentdeck/tokens.json. Never returns a non-loopback target. */
export function resolveTarget(settings: { hubUrl: string; token: string }, env: NodeJS.ProcessEnv = process.env): HubTarget | { error: string } {
  let url: URL;
  try {
    url = new URL(settings.hubUrl || `http://127.0.0.1:${env.AGENTDECK_PORT ?? '39270'}`);
  } catch {
    return { error: 'invalid hub URL' };
  }
  if (!LOOPBACK.has(url.hostname)) return { error: 'hub URL must be a loopback address' };
  let token = settings.token;
  if (!token) {
    try {
      const home = env.AGENTDECK_HOME ?? join(homedir(), '.agentdeck');
      token = (JSON.parse(readFileSync(join(home, 'tokens.json'), 'utf8')) as { read?: string }).read ?? '';
    } catch {
      token = '';
    }
  }
  return token ? { url, token } : { error: 'no read token' };
}

/**
 * Read-only WebSocket client for the hub's /stream. Emits 'update' (status, sessions). Reconnects with backoff.
 * It only ever receives: the read token cannot POST /event.
 */
export class HubClient extends EventEmitter {
  status: HubStatus = 'connecting';
  private sessions = new Map<string, Session>();
  private ws?: WebSocket;
  private retry?: NodeJS.Timeout;
  private watchdog?: NodeJS.Timeout;
  private backoff = 1000;
  private stopped = false;

  constructor(private readonly target: () => HubTarget | { error: string }) {
    super();
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  /** Reconnect now (settings changed). */
  restart(): void {
    this.teardown();
    this.backoff = 1000;
    if (!this.stopped) this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.teardown();
  }

  private teardown(): void {
    clearTimeout(this.retry);
    clearTimeout(this.watchdog);
    const ws = this.ws;
    delete this.ws;
    ws?.removeAllListeners();
    ws?.on('error', () => undefined);
    ws?.terminate();
  }

  private set(status: HubStatus): void {
    if (status !== 'online') this.sessions.clear();
    this.status = status;
    this.emit('update', status, [...this.sessions.values()]);
  }

  private connect(): void {
    const t = this.target();
    if ('error' in t) {
      this.set('unauthorized');
      this.scheduleRetry();
      return;
    }
    this.set('connecting');
    const ws = new WebSocket(`ws://${t.url.host}/stream`, { headers: { Authorization: `Bearer ${t.token}` }, handshakeTimeout: 5000 });
    this.ws = ws;
    const arm = () => {
      clearTimeout(this.watchdog);
      this.watchdog = setTimeout(() => ws.terminate(), 75_000); // hub pings every 30 s
    };
    ws.on('open', () => {
      this.backoff = 1000;
      arm();
    });
    ws.on('ping', arm);
    ws.on('message', (data) => {
      arm();
      let msg: StreamMessage;
      try {
        msg = JSON.parse(String(data)) as StreamMessage;
      } catch {
        return;
      }
      if (msg.type === 'snapshot') {
        this.sessions = new Map(msg.sessions.map((s) => [s.id, s]));
      } else if (msg.type === 'upsert') {
        this.sessions.set(msg.session.id, msg.session);
      } else if (msg.type === 'remove') {
        this.sessions.delete(msg.id);
      } else return;
      this.status = 'online';
      this.emit('update', 'online', [...this.sessions.values()]);
    });
    ws.on('unexpected-response', (_req, res) => {
      res.resume();
      this.fail(res.statusCode === 401 ? 'unauthorized' : 'offline');
    });
    ws.on('error', () => undefined); // 'close' follows
    ws.on('close', () => {
      if (this.ws === ws) this.fail('offline');
    });
  }

  private fail(status: HubStatus): void {
    clearTimeout(this.watchdog);
    this.ws?.removeAllListeners();
    this.ws?.on('error', () => undefined);
    this.ws?.terminate();
    delete this.ws;
    this.set(status);
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (this.stopped) return;
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.connect(), this.backoff);
    this.backoff = Math.min(this.backoff * 2, 15_000);
  }
}
