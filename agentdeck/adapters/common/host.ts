import { execFile } from 'node:child_process';

/**
 * Finds the process that owns the terminal/editor WINDOW an agent runs in, so the plugin can bring it to the front.
 * Hooks only know their own parent chain; the plugin needs a process with a window. The result is the session's `pid`:
 * it is used for focusing and also for "host is gone => stopped".
 *
 * Windows: first ancestor with a main window handle (PowerShell + CIM). macOS: first ancestor that is an outermost
 * `.app` bundle process (ps). Linux has no Ulanzi Studio, so nothing is discovered there.
 * NOT verified on real Windows/macOS from the Linux development box: parsing is unit-tested with sample tables.
 */
export interface ProcRow {
  pid: number;
  ppid: number;
  name: string;
  hasWindow: boolean;
}

export const WINDOWS_TABLE_SCRIPT = [
  `$w = @{}; Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { $w[[int]$_.Id] = 1 }`,
  `Get-CimInstance Win32_Process | ForEach-Object { '{0},{1},{2},{3}' -f $_.ProcessId, $_.ParentProcessId, [int]$w.ContainsKey([int]$_.ProcessId), $_.Name }`,
].join('; ');

/** Lines of `pid,ppid,hasWindow(0|1),name`. */
export function parseWindowsRows(out: string): ProcRow[] {
  const rows: ProcRow[] = [];
  for (const line of out.split(/\r?\n/)) {
    const m = /^(\d+),(\d+),([01]),(.*)$/.exec(line.trim());
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), hasWindow: m[3] === '1', name: m[4] ?? '' });
  }
  return rows;
}

/** Output of `ps -axo pid=,ppid=,comm=`. */
export function parsePsRows(out: string): ProcRow[] {
  const rows: ProcRow[] = [];
  for (const line of out.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line);
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), name: m[3] ?? '', hasWindow: false });
  }
  return rows;
}

/** An app's main process lives in exactly one `.app` bundle; helper processes (e.g. "Code Helper") sit in a nested one. */
export function isOutermostApp(command: string): boolean {
  return command.includes('.app/Contents/MacOS/') && (command.match(/\.app\//g) ?? []).length === 1;
}

/** Walks from `start` towards the root and returns the first ancestor that owns a window. */
export function pickHost(rows: readonly ProcRow[], start: number, platform: NodeJS.Platform): number | undefined {
  const byPid = new Map(rows.map((r) => [r.pid, r]));
  const seen = new Set<number>();
  let cur = byPid.get(start);
  for (let hops = 0; cur && hops < 64 && !seen.has(cur.pid); hops++) {
    seen.add(cur.pid);
    if (platform === 'win32' ? cur.hasWindow : platform === 'darwin' ? isOutermostApp(cur.name) : false) return cur.pid;
    cur = byPid.get(cur.ppid);
  }
  return undefined;
}

type Run = (cmd: string, args: string[]) => Promise<string>;

const defaultRun: Run = (cmd, args) =>
  new Promise((resolve) => {
    try {
      execFile(cmd, args, { timeout: 5000, maxBuffer: 4_000_000, windowsHide: true }, (err, stdout) => resolve(err ? '' : stdout));
    } catch {
      resolve('');
    }
  });

export async function discoverHostPid(start: number = process.ppid, platform: NodeJS.Platform = process.platform, run: Run = defaultRun): Promise<number | undefined> {
  if (platform === 'win32') {
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', WINDOWS_TABLE_SCRIPT]);
    return pickHost(parseWindowsRows(out), start, platform);
  }
  if (platform === 'darwin') return pickHost(parsePsRows(await run('ps', ['-axo', 'pid=,ppid=,comm='])), start, platform);
  return undefined;
}
