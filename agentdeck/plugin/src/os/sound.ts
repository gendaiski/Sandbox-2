import { spawn } from 'node:child_process';

export function soundCommand(platform: NodeJS.Platform = process.platform): { cmd: string; args: string[] } | undefined {
  if (platform === 'win32') {
    return { cmd: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', '[System.Media.SystemSounds]::Exclamation.Play(); Start-Sleep -Milliseconds 800'] };
  }
  if (platform === 'darwin') return { cmd: 'afplay', args: ['/System/Library/Sounds/Glass.aiff'] };
  return undefined;
}

/** Plays a short system sound (optional feature; failures are ignored). */
export function playNeedsYouSound(): void {
  const c = soundCommand();
  if (!c) return;
  try {
    spawn(c.cmd, c.args, { stdio: 'ignore', windowsHide: true }).on('error', () => undefined);
  } catch {
    /* ignore */
  }
}
