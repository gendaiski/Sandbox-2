export const SOURCES = ['claude-code', 'codex', 'cursor'] as const;
export type Source = (typeof SOURCES)[number];

export const STATES = ['needs-you', 'working', 'starting', 'waiting', 'done', 'failed', 'stopped', 'idle'] as const;
export type AgentState = (typeof STATES)[number];

/** One agent session as stored and served by the hub. Times are epoch milliseconds. */
export interface Session {
  /** `${source}:${sessionId}` */
  id: string;
  source: Source;
  sessionId: string;
  title: string;
  project: string;
  state: AgentState;
  needsInput: boolean;
  prUrls: string[];
  cwd: string;
  /** Process id of the agent (or its hook parent) on the machine that reported it; used only to focus a window. */
  pid?: number;
  model?: string;
  createdAt: number;
  /** Last event received. */
  updatedAt: number;
  /** When `state` last changed. Elapsed time on the key counts from here. */
  stateSince: number;
}

/** Messages on WS /stream. */
export type StreamMessage =
  | { type: 'snapshot'; sessions: Session[]; serverTime: number }
  | { type: 'upsert'; session: Session; serverTime: number }
  | { type: 'remove'; id: string; serverTime: number };
