import { prNumber } from '@agentdeck/shared';
import type { SKRSContext2D } from '@napi-rs/canvas';
import { font } from './fonts.ts';
import { PAD, SIDE, type KeyView, type SessionKey } from './types.ts';

export interface TitleLayout {
  size: number;
  lineHeight: number;
  lines: string[];
}

export interface SessionLayout {
  label: string;
  labelTracking: number;
  elapsed: string;
  title: TitleLayout;
  project: string;
  prBadge: string;
}

const TITLE_STEPS: ReadonlyArray<{ size: number; lineHeight: number }> = [
  { size: 21, lineHeight: 23 },
  { size: 17, lineHeight: 19.5 },
  { size: 14, lineHeight: 16 },
];
export const MAX_TITLE_LINES = 2;
export const TITLE_WIDTH = SIDE - 2 * PAD;

const measure = (ctx: SKRSContext2D, text: string) => ctx.measureText(text).width;

export function ellipsize(ctx: SKRSContext2D, text: string, width: number, always = false): string {
  if (!always && measure(ctx, text) <= width) return text;
  let n = text.length;
  while (n > 0 && measure(ctx, text.slice(0, n).trimEnd() + '…') > width) n--;
  return text.slice(0, n).trimEnd() + '…';
}

/** Splits a word that is wider than a line (also breaks after - / _ so identifiers wrap nicely). */
function pieces(word: string): string[] {
  return word.split(/(?<=[\w][-/_])(?=\w)/u);
}

/** Greedy wrap. Returns null when a single word cannot fit and breakWords is false. */
function wrap(ctx: SKRSContext2D, text: string, width: number, breakWords: boolean): string[] | null {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const parts = pieces(word);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i] ?? '';
      const joined = line === '' ? part : line + (i === 0 ? ' ' : '') + part;
      if (measure(ctx, joined) <= width) {
        line = joined;
        continue;
      }
      if (line !== '') lines.push(line);
      line = part;
      while (measure(ctx, line) > width) {
        if (!breakWords) return null;
        let n = [...line].length - 1;
        const chars = [...line];
        while (n > 1 && measure(ctx, chars.slice(0, n).join('')) > width) n--;
        lines.push(chars.slice(0, n).join(''));
        line = chars.slice(n).join('');
      }
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

/** Picks the biggest text size whose wrapped title fits in at most two lines; at the smallest size the rest is truncated with "…". */
export function layoutTitle(ctx: SKRSContext2D, title: string, allowLarge = true): TitleLayout {
  const text = title.trim() || 'Untitled';
  for (let i = allowLarge ? 0 : 1; i < TITLE_STEPS.length; i++) {
    const step = TITLE_STEPS[i];
    if (!step) continue;
    const last = i === TITLE_STEPS.length - 1;
    ctx.font = font('semi', step.size);
    const lines = wrap(ctx, text, TITLE_WIDTH, last);
    if (!lines) continue;
    if (lines.length <= MAX_TITLE_LINES) return { ...step, lines };
    if (last) {
      const rest = lines.slice(MAX_TITLE_LINES - 1).reduce((acc, p) => (acc === '' || /[-/_]$/.test(acc) ? acc + p : `${acc} ${p}`), '');
      return { ...step, lines: [...lines.slice(0, MAX_TITLE_LINES - 1), ellipsize(ctx, rest, TITLE_WIDTH, true)] };
    }
  }
  return { size: 14, lineHeight: 16, lines: [text] };
}

/** Pure layout for a session key: everything the drawing step needs, as plain data (snapshot-testable). */
export function layoutSession(ctx: SKRSContext2D, k: SessionKey, labelFor: string): SessionLayout {
  // Header: icon + label on the left, elapsed on the right. Shrink label tracking before they could touch.
  ctx.font = font('regular', 10);
  const elapsedWidth = measure(ctx, k.elapsed);
  ctx.font = font('bold', 9.5);
  let tracking = 0.5;
  const labelWidth = () => measure(ctx, labelFor) + tracking * (labelFor.length - 1);
  while (tracking > 0 && 29 + labelWidth() > SIDE - PAD - elapsedWidth - 6) tracking = Math.max(0, tracking - 0.1);

  const prBadge = k.prCount > 0 ? String(Math.min(k.prCount, 99)) : '';
  ctx.font = font('regular', 10.5);
  return {
    label: labelFor,
    labelTracking: Math.round(tracking * 10) / 10,
    elapsed: k.elapsed,
    title: layoutTitle(ctx, k.title),
    project: ellipsize(ctx, k.project, SIDE - 2 * PAD),
    prBadge,
  };
}

/** Number and owner/repo for a PR key, from its URL. */
export function prLabel(url: string): { number: string; repo: string } {
  const m = /^https?:\/\/[^/]+\/([^/]+\/[^/]+)\//.exec(url);
  return { number: prNumber(url), repo: m?.[1] ?? '' };
}

export type { KeyView };
