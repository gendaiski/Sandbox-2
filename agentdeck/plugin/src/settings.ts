import { SOURCES, type Source } from '@agentdeck/shared';

export interface Settings {
  /** Empty = autodiscover (http://127.0.0.1:39270 and the read token in ~/.agentdeck/tokens.json). */
  hubUrl: string;
  token: string;
  sources: Record<Source, boolean>;
  soundOnNeedsYou: boolean;
  /** Alternate two frames on needs-you keys (about 2 updates/s on those keys only). */
  pulse: boolean;
  /** 'prs' makes a short press on a key that has PRs open the PR view (fallback when long press is not delivered). */
  shortPressWithPrs: 'focus' | 'prs';
  longPressMs: number;
  debug: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  hubUrl: '',
  token: '',
  sources: { 'claude-code': true, codex: true, cursor: true },
  soundOnNeedsYou: false,
  pulse: false,
  shortPressWithPrs: 'focus',
  longPressMs: 500,
  debug: false,
};

const bool = (v: unknown, d: boolean) => (v === true || v === 'true' || v === 'on' ? true : v === false || v === 'false' ? false : d);

/** Property Inspector forms deliver strings; coerce and clamp everything. Unknown input falls back to defaults. */
export function normalizeSettings(input: unknown): Settings {
  const o = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const sources = { ...DEFAULT_SETTINGS.sources };
  for (const s of SOURCES) sources[s] = bool(o[`source_${s}`] ?? (o.sources as Record<string, unknown> | undefined)?.[s], true);
  // a blank PI field arrives as "" (Number("") is 0): treat it as unset
  const press = typeof o.longPressMs === 'string' && o.longPressMs.trim() === '' ? Number.NaN : Number(o.longPressMs);
  return {
    hubUrl: typeof o.hubUrl === 'string' ? o.hubUrl.trim() : '',
    token: typeof o.token === 'string' ? o.token.trim() : '',
    sources,
    soundOnNeedsYou: bool(o.soundOnNeedsYou, false),
    pulse: bool(o.pulse, false),
    shortPressWithPrs: o.shortPressWithPrs === 'prs' ? 'prs' : 'focus',
    longPressMs: Number.isFinite(press) ? Math.min(2000, Math.max(250, Math.trunc(press))) : 500,
    debug: bool(o.debug, false),
  };
}
