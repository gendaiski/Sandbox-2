import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** `ingest` may only POST /event (hook scripts). `read` may only GET /sessions and open WS /stream (the plugin). */
export interface Tokens {
  ingest: string;
  read: string;
}
export type Scope = keyof Tokens;

const newToken = () => randomBytes(32).toString('hex');

export function loadOrCreateTokens(home: string): Tokens {
  const file = join(home, 'tokens.json');
  if (existsSync(file)) {
    const t = JSON.parse(readFileSync(file, 'utf8')) as Partial<Tokens>;
    if (typeof t.ingest === 'string' && typeof t.read === 'string' && t.ingest.length >= 32 && t.read.length >= 32) {
      return { ingest: t.ingest, read: t.read };
    }
  }
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const tokens: Tokens = { ingest: newToken(), read: newToken() };
  writeFileSync(file, JSON.stringify(tokens, null, 2), { mode: 0o600 });
  try {
    chmodSync(file, 0o600); // no-op on Windows, where the user profile ACL applies
  } catch {
    /* ignore */
  }
  return tokens;
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Extracts a bearer token from an Authorization header value. */
export function bearer(header: string | undefined): string | undefined {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? '');
  return m?.[1];
}

export function hasScope(tokens: Tokens, token: string | undefined, scope: Scope): boolean {
  return token !== undefined && safeEqual(token, tokens[scope]);
}
