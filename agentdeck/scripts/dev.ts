/** Starts the hub with auto-restart on change. Add --mock to also run the mock session generator. */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tsx = join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
const run = (args: string[]) => spawn(tsx, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });

const hub = run(['watch', 'hub/src/main.ts']);
const children = [hub];
if (process.argv.includes('--mock')) setTimeout(() => children.push(run(['scripts/mock.ts'])), 1500);
const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
