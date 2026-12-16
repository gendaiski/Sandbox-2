import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { parseEvent, type Session, type StreamMessage } from '@agentdeck/shared';
import { bearer, hasScope, type Tokens } from './tokens.ts';
import type { SessionStore } from './store.ts';

const MAX_BODY = 64 * 1024;

export interface HubServer {
  server: Server;
  port: number;
  close(): Promise<void>;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(text);
}

/** Only loopback Host headers pass: blocks DNS-rebinding from a web page. Any Origin header (i.e. a browser) is refused. */
export function hostAllowed(req: IncomingMessage, port: number): boolean {
  if (req.headers.origin !== undefined) return false;
  const host = req.headers.host;
  if (!host) return false;
  return [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(host.toLowerCase());
}

async function readBody(req: IncomingMessage): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    const b = chunk as Buffer;
    size += b.length;
    if (size > MAX_BODY) throw Object.assign(new Error('body too large'), { status: 413 });
    chunks.push(b);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function startHubServer(opts: { host: string; port: number; tokens: Tokens; store: SessionStore }): Promise<HubServer> {
  const { tokens, store } = opts;
  let boundPort = opts.port;
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set<WebSocket>();

  const broadcast = (msg: StreamMessage) => {
    const text = JSON.stringify(msg);
    for (const c of clients) if (c.readyState === c.OPEN) c.send(text);
  };
  store.on('upsert', (session: Session) => broadcast({ type: 'upsert', session, serverTime: Date.now() }));
  store.on('remove', (id: string) => broadcast({ type: 'remove', id, serverTime: Date.now() }));

  const server = createServer((req, res) => {
    void (async () => {
      try {
        if (!hostAllowed(req, boundPort)) return send(res, 403, { error: 'forbidden host' });
        const url = new URL(req.url ?? '/', 'http://x');
        const token = bearer(req.headers.authorization);

        if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, { ok: true });

        if (req.method === 'POST' && url.pathname === '/event') {
          if (!hasScope(tokens, token, 'ingest')) return send(res, 401, { error: 'unauthorized' });
          let json: unknown;
          try {
            json = JSON.parse(await readBody(req));
          } catch (e) {
            const status = (e as { status?: number }).status ?? 400;
            return send(res, status, { error: status === 413 ? 'body too large' : 'invalid JSON' });
          }
          const parsed = parseEvent(json);
          if (!parsed.ok) return send(res, 422, { error: parsed.error });
          const session = store.apply(parsed.event);
          return send(res, 202, { ok: true, id: session?.id ?? `${parsed.event.source}:${parsed.event.sessionId}` });
        }

        if (req.method === 'GET' && url.pathname === '/sessions') {
          if (!hasScope(tokens, token, 'read')) return send(res, 401, { error: 'unauthorized' });
          return send(res, 200, { sessions: store.list(), serverTime: Date.now() });
        }

        send(res, 404, { error: 'not found' });
      } catch (e) {
        send(res, 500, { error: (e as Error).message });
      }
    })();
  });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const token = bearer(req.headers.authorization) ?? url.searchParams.get('token') ?? undefined;
    if (url.pathname !== '/stream' || !hostAllowed(req, boundPort) || !hasScope(tokens, token, 'read')) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      clients.add(ws);
      ws.on('close', () => clients.delete(ws));
      ws.on('error', () => clients.delete(ws));
      // Clients are read-only: anything they send is ignored.
      ws.on('message', () => undefined);
      ws.send(JSON.stringify({ type: 'snapshot', sessions: store.list(), serverTime: Date.now() } satisfies StreamMessage));
    });
  });

  const heartbeat = setInterval(() => {
    for (const c of clients) if (c.readyState === c.OPEN) c.ping();
  }, 30_000);
  heartbeat.unref();

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port, opts.host, () => resolve());
  });
  boundPort = (server.address() as AddressInfo).port;

  return {
    server,
    port: boundPort,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(heartbeat);
        for (const c of clients) c.terminate();
        wss.close();
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
