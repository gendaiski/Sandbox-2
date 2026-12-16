/** First non-empty line, whitespace collapsed, cut to `max` characters (with an ellipsis). */
export function firstLine(text: string | undefined, max = 80): string | undefined {
  if (!text) return undefined;
  const line = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .find((l) => l.length > 0);
  if (!line) return undefined;
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

export type Payload = Record<string, unknown>;

export const str = (p: Payload, k: string): string | undefined => {
  const v = p[k];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
};

export const asRecord = (v: unknown): Payload | undefined => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Payload) : undefined);

/** Best-effort text of an opaque tool result (its exact shape differs per tool and is not specified by the agents). */
export function stringify(v: unknown, limit = 200_000): string {
  if (typeof v === 'string') return v.slice(0, limit);
  try {
    return (JSON.stringify(v) ?? '').slice(0, limit);
  } catch {
    return '';
  }
}
