import type { AgentState, Source } from '@agentdeck/shared';

export interface SessionKey {
  kind: 'session';
  source: Source;
  state: AgentState;
  title: string;
  project: string;
  /** Preformatted ("3m") so rendering stays a pure function of its input. */
  elapsed: string;
  prCount: number;
  /** 0 or 1: alternate frames of the optional needs-you pulse. */
  pulse?: 0 | 1;
  /** Brief press confirmation. */
  flash?: boolean;
}
export interface BackKey {
  kind: 'back';
  title: string;
  flash?: boolean;
}
export interface PrKey {
  kind: 'pr';
  url: string;
  flash?: boolean;
}
export type StatusKind = 'connecting' | 'offline' | 'unauthorized' | 'empty';
export interface StatusKey {
  kind: 'status';
  status: StatusKind;
}
export interface BlankKey {
  kind: 'blank';
}
export type KeyView = SessionKey | BackKey | PrKey | StatusKey | BlankKey;

/** Everything is drawn on a 116-unit square (the same grid as the reference plugin), scaled to the key's pixel size. */
export const SIDE = 116;
export const PAD = 10;
export const KEY_PIXELS = 196;
