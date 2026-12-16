import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GlobalFonts } from '@napi-rs/canvas';

export const FACE = { regular: 'AgentDeckInter400', semi: 'AgentDeckInter600', bold: 'AgentDeckInter700' } as const;
const FALLBACK = 'sans-serif';
let registered = false;

/** Candidate font folders: next to the bundle (packaged plugin) or in the source tree (dev, tests). */
function fontDir(): string | undefined {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const rel of ['resources/fonts', '../resources/fonts', '../../resources/fonts', '../../../resources/fonts']) {
    const d = join(here, rel);
    if (existsSync(join(d, 'inter-latin-400-normal.woff2'))) return d;
  }
  return undefined;
}

/** Registers the bundled Inter weights once. Falls back to the system sans-serif if they cannot be found. */
export function ensureFonts(): boolean {
  if (registered) return true;
  const dir = fontDir();
  if (!dir) return false;
  GlobalFonts.registerFromPath(join(dir, 'inter-latin-400-normal.woff2'), FACE.regular);
  GlobalFonts.registerFromPath(join(dir, 'inter-latin-600-normal.woff2'), FACE.semi);
  GlobalFonts.registerFromPath(join(dir, 'inter-latin-700-normal.woff2'), FACE.bold);
  registered = true;
  return true;
}

export const font = (weight: keyof typeof FACE, sizeUnits: number) => `${sizeUnits}px "${FACE[weight]}", ${FALLBACK}`;
