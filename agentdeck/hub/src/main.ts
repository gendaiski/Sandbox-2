import { join } from 'node:path';
import { loadConfig } from './config.ts';
import { runHub } from './index.ts';

const config = loadConfig();
const { hub, stop } = await runHub(config);
console.log(`[agentdeck-hub] listening on http://${config.host}:${hub.port} (loopback only)`);
console.log(`[agentdeck-hub] tokens: ${join(config.home, 'tokens.json')}`);
const shutdown = () => void stop().then(() => process.exit(0));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
