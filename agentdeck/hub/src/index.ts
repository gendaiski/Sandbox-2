import { loadConfig, type HubConfig } from './config.ts';
import { loadSessions, persistSessions } from './persist.ts';
import { startHubServer, type HubServer } from './server.ts';
import { SessionStore } from './store.ts';
import { loadOrCreateTokens, type Tokens } from './tokens.ts';

export { loadConfig, SessionStore, startHubServer, loadOrCreateTokens };
export type { HubConfig, HubServer, Tokens };

export async function runHub(config: HubConfig = loadConfig()): Promise<{ hub: HubServer; store: SessionStore; tokens: Tokens; stop(): Promise<void> }> {
  const tokens = loadOrCreateTokens(config.home);
  const store = new SessionStore({ ttlMs: config.ttlMs, staleMs: config.staleMs, needsYouStaleMs: config.needsYouStaleMs });
  store.load(loadSessions(config.home));
  store.prune();
  const persistence = persistSessions(store, config.home);
  const hub = await startHubServer({ host: config.host, port: config.port, tokens, store });
  const pruner = setInterval(() => store.prune(), 30_000);
  pruner.unref();
  return {
    hub,
    store,
    tokens,
    stop: async () => {
      clearInterval(pruner);
      persistence.flush();
      persistence.stop();
      await hub.close();
    },
  };
}
