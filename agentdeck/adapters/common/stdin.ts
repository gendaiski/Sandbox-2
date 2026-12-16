/**
 * Reads stdin to the end. Gives up after `timeoutMs`. Payloads over `maxBytes` are drained but not kept (returns ""), so the
 * agent never gets a broken pipe from us while it is still writing a large tool result.
 */
export function readStdin(timeoutMs = 1500, maxBytes = 8_000_000): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let overflow = false;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      process.stdin.pause();
      resolve(overflow ? '' : Buffer.concat(chunks).toString('utf8'));
    };
    const timer = setTimeout(finish, timeoutMs);
    process.stdin.on('data', (c: Buffer) => {
      size += c.length;
      if (size > maxBytes) {
        overflow = true;
        chunks.length = 0;
        return;
      }
      chunks.push(c);
    });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
  });
}
