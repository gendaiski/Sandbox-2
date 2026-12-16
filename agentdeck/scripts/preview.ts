/** Writes a contact sheet of every key design to docs/key-states.png (and out/keys/*.png). `npm run build -- --preview` or: tsx scripts/preview.ts */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { renderKey, type KeyView } from '../plugin/src/render/index.ts';
import { SAMPLE_VIEWS } from '../tests/fixtures.ts';

const out = join(import.meta.dirname, '..', 'out', 'keys');
mkdirSync(out, { recursive: true });
const entries = Object.entries(SAMPLE_VIEWS) as [string, KeyView][];
const cols = 6;
const cell = 196 + 16;
const sheet = createCanvas(cols * cell + 16, Math.ceil(entries.length / cols) * cell + 16);
const ctx = sheet.getContext('2d');
ctx.fillStyle = '#1b1c20';
ctx.fillRect(0, 0, sheet.width, sheet.height);
for (const [i, [name, view]] of entries.entries()) {
  const png = renderKey(view);
  writeFileSync(join(out, `${name}.png`), png);
  ctx.drawImage(await loadImage(png), 16 + (i % cols) * cell, 16 + Math.floor(i / cols) * cell);
}
writeFileSync(join(import.meta.dirname, '..', 'docs', 'key-states.png'), sheet.toBuffer('image/png'));
console.log(`wrote ${entries.length} keys to out/keys and docs/key-states.png`);
