import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { describeSession, renderKey, type SessionKey } from '../plugin/src/render/index.ts';
import { SAMPLE_VIEWS } from './fixtures.ts';

function v(name: string) {
  const view = SAMPLE_VIEWS[name];
  if (!view) throw new Error(`no fixture ${name}`);
  return view;
}

const GOLDEN = join(import.meta.dirname, '__golden__');
const update = process.env.UPDATE_GOLDEN === '1';
/** Goldens come from Linux with the bundled Inter font; other OSes antialias slightly differently, hence a tolerance. */
const MAX_DIFF_RATIO = 0.02;

describe('layout snapshots (exact)', () => {
  for (const [name, view] of Object.entries(SAMPLE_VIEWS)) {
    if (view.kind !== 'session') continue;
    it(name, () => expect(describeSession(view)).toMatchSnapshot());
  }
  it('never exceeds two title lines and always ends truncated titles with an ellipsis', () => {
    const k = { ...(SAMPLE_VIEWS['long-word'] as SessionKey), title: 'word '.repeat(60) };
    const l = describeSession(k);
    expect(l.title.lines.length).toBeLessThanOrEqual(2);
    expect(l.title.lines.at(-1)?.endsWith('…')).toBe(true);
  });
  it('uses the largest size for short titles and shrinks for long ones', () => {
    expect(describeSession({ ...(SAMPLE_VIEWS.working as SessionKey), title: 'logi' }).title.size).toBe(21);
    expect(describeSession({ ...(SAMPLE_VIEWS.working as SessionKey), title: 'Hosted Frame Thumbnail Renderer Refactor' }).title.size).toBeLessThan(21);
  });
  it('caps the PR badge at 99 and omits it for zero', () => {
    expect(describeSession({ ...(SAMPLE_VIEWS.done as SessionKey), prCount: 500 }).prBadge).toBe('99');
    expect(describeSession({ ...(SAMPLE_VIEWS.done as SessionKey), prCount: 0 }).prBadge).toBe('');
  });
  it('falls back to "Untitled" for an empty title', () => {
    expect(describeSession({ ...(SAMPLE_VIEWS.done as SessionKey), title: '   ' }).title.lines).toEqual(['Untitled']);
  });
});

describe('rendered PNGs', () => {
  it('are 196x196 PNGs by default and scale with the requested size', () => {
    const png = PNG.sync.read(renderKey(v('working')));
    expect([png.width, png.height]).toEqual([196, 196]);
    const small = PNG.sync.read(renderKey(v('working'), 98));
    expect([small.width, small.height]).toEqual([98, 98]);
  });
  it('are deterministic for equal input', () => {
    expect(renderKey(v('done')).equals(renderKey(v('done')))).toBe(true);
  });
  it('differ between states (needs-you is orange, working is not)', () => {
    const px = (name: string) => PNG.sync.read(renderKey(v(name))).data.subarray(4 * (196 * 100 + 100), 4 * (196 * 100 + 100) + 3);
    const orange = px('needs-you');
    expect(orange[0]).toBeGreaterThan(200); // red channel high
    expect(orange[2]).toBeLessThan(120); // blue channel low
    const working = px('working');
    expect(working[0]).toBeLessThan(60);
  });

  for (const name of Object.keys(SAMPLE_VIEWS)) {
    it(`matches golden: ${name}`, () => {
      const actual = renderKey(v(name));
      const file = join(GOLDEN, `${name}.png`);
      if (update || !existsSync(file)) {
        if (!update) throw new Error(`missing golden ${name}.png (run with UPDATE_GOLDEN=1)`);
        mkdirSync(GOLDEN, { recursive: true });
        writeFileSync(file, actual);
        return;
      }
      const a = PNG.sync.read(actual);
      const g = PNG.sync.read(readFileSync(file));
      expect([a.width, a.height]).toEqual([g.width, g.height]);
      const diff = pixelmatch(a.data, g.data, undefined, a.width, a.height, { threshold: 0.15 });
      expect(diff / (a.width * a.height)).toBeLessThanOrEqual(MAX_DIFF_RATIO);
    });
  }
});
