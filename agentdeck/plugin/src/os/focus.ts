import { spawn } from 'node:child_process';

/** Windows: bring the window owned by `pid` to the front (restores it if minimised). pid is a validated integer, never free text. */
export function windowsScript(pid: number): string {
  return [
    `$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if (-not $p) { exit 1 }`,
    `Add-Type @"`,
    `using System; using System.Runtime.InteropServices;`,
    `public class AgentDeckWin { [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);`,
    `[DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int c);`,
    `[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); }`,
    `"@`,
    `$h = $p.MainWindowHandle; if ($h -eq [IntPtr]::Zero) { exit 2 }`,
    `if ([AgentDeckWin]::IsIconic($h)) { [void][AgentDeckWin]::ShowWindowAsync($h, 9) }`,
    `[void](New-Object -ComObject WScript.Shell).AppActivate(${pid}); [void][AgentDeckWin]::SetForegroundWindow($h)`,
  ].join('\n');
}

/** macOS: make the app process that owns `pid` frontmost. Needs Automation permission for the app running this plugin. */
export function macScript(pid: number): string {
  return `tell application "System Events" to set frontmost of (first process whose unix id is ${pid}) to true`;
}

export interface FocusCommand {
  cmd: string;
  args: string[];
}

export function focusCommand(pid: number, platform: NodeJS.Platform = process.platform): FocusCommand | undefined {
  if (!Number.isInteger(pid) || pid <= 0) return undefined;
  if (platform === 'win32') return { cmd: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', windowsScript(pid)] };
  if (platform === 'darwin') return { cmd: 'osascript', args: ['-e', macScript(pid)] };
  return undefined; // Linux has no Ulanzi Studio; nothing to focus from
}

/** Fire-and-forget window focus. Resolves true when the OS command exited 0. Never throws. */
export function focusWindow(pid: number | undefined, log: (m: string) => void = () => undefined): Promise<boolean> {
  const c = pid === undefined ? undefined : focusCommand(pid);
  if (!c) {
    log(pid === undefined ? 'focus: session reported no window pid' : 'focus: unsupported platform');
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    try {
      const child = spawn(c.cmd, c.args, { stdio: 'ignore', windowsHide: true });
      const timer = setTimeout(() => child.kill(), 8000);
      child.on('error', (e) => {
        clearTimeout(timer);
        log(`focus: ${e.message}`);
        resolve(false);
      });
      child.on('exit', (code) => {
        clearTimeout(timer);
        if (code !== 0) log(`focus: exited with code ${String(code)}`);
        resolve(code === 0);
      });
    } catch (e) {
      log(`focus: ${(e as Error).message}`);
      resolve(false);
    }
  });
}
