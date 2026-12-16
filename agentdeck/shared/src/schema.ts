import { z } from 'zod';
import { SOURCES, STATES } from './types.ts';

const httpUrl = z
  .string()
  .max(500)
  .url()
  .refine((u) => /^https?:\/\//i.test(u), 'only http(s) URLs');

/**
 * Body of POST /event. Only source, sessionId and state are required, so adapters can send partial updates;
 * the hub merges them into the stored session. `remove: true` deletes the session (SessionEnd).
 */
export const EventSchema = z
  .object({
    source: z.enum(SOURCES),
    sessionId: z.string().min(1).max(200),
    state: z.enum(STATES),
    title: z.string().max(300).optional(),
    project: z.string().max(200).optional(),
    needsInput: z.boolean().optional(),
    prUrls: z.array(httpUrl).max(20).optional(),
    cwd: z.string().max(1000).optional(),
    /** Event time, epoch ms. Defaults to hub receive time. */
    ts: z.number().int().positive().optional(),
    pid: z.number().int().positive().optional(),
    model: z.string().max(100).optional(),
    remove: z.boolean().optional(),
  })
  .strict();

export type AgentEvent = z.infer<typeof EventSchema>;

export type ParseResult = { ok: true; event: AgentEvent } | { ok: false; error: string };

export function parseEvent(input: unknown): ParseResult {
  const r = EventSchema.safeParse(input);
  if (r.success) {
    const e = r.data;
    // needsInput is a hint that wins over a state that forgot it.
    if (e.needsInput === true && e.state !== 'needs-you') e.state = 'needs-you';
    if (e.state === 'needs-you') e.needsInput = true;
    return { ok: true, event: e };
  }
  const first = r.error.issues[0];
  return { ok: false, error: first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'invalid event' };
}
