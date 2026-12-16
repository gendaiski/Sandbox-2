import { createCanvas, type CanvasGradient, type SKRSContext2D } from '@napi-rs/canvas';
import type { AgentState, Source } from '@agentdeck/shared';
import { ensureFonts, font } from './fonts.ts';
import { ellipsize, layoutSession, prLabel, layoutTitle } from './layout.ts';
import { C, LOOK } from './theme.ts';
import { KEY_PIXELS, PAD, SIDE, type KeyView, type SessionKey, type StatusKind } from './types.ts';

type Ctx = SKRSContext2D;

const SOURCE_NAME: Record<Source, string> = { 'claude-code': 'Claude', codex: 'Codex', cursor: 'Cursor' };

const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};

function ring(ctx: Ctx, stroke: string | CanvasGradient, width = 2.6, dash?: number[]) {
  ctx.save();
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.roundRect(3.5, 3.5, SIDE - 7, SIDE - 7, 14);
  ctx.stroke();
  ctx.restore();
}

function aura(ctx: Ctx, color: string, strength: number) {
  if (strength <= 0) return;
  const g = ctx.createRadialGradient(18, 19, 2, 18, 19, 100);
  g.addColorStop(0, alpha(color, strength));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIDE, SIDE);
}

/** Label with letter spacing (canvas letterSpacing support differs by build, so spaced by hand). */
function spaced(ctx: Ctx, text: string, x: number, y: number, tracking: number) {
  for (const ch of text) {
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + tracking;
  }
}

function stroke(ctx: Ctx, color: string, w: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** State glyphs, 16 x 16 units centred on (cx, cy). */
function stateGlyph(ctx: Ctx, state: AgentState, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  stroke(ctx, color, 1.9);
  switch (state) {
    case 'needs-you': {
      ctx.beginPath();
      ctx.roundRect(-7.5, -7, 15, 11.5, 3.6);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-5, 3);
      ctx.lineTo(-5.8, 8.2);
      ctx.lineTo(0, 4);
      ctx.fill();
      ctx.fillStyle = C.orange;
      for (const x of [-3.6, 0, 3.6]) {
        ctx.beginPath();
        ctx.arc(x, -1.3, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'working':
      [[-6, 1.6, 1], [0, 2.4, 0.75], [6, 3.1, 0.5]].forEach(([x, r, a]) => {
        ctx.fillStyle = alpha(color, a ?? 1);
        ctx.beginPath();
        ctx.arc(x ?? 0, 0, r ?? 2, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    case 'starting':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = alpha(color, 0.25 + 0.75 * (i / 7));
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 6.4, Math.sin(a) * 6.4, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'waiting':
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -3.8);
      ctx.lineTo(0, 0);
      ctx.lineTo(3.4, 2);
      ctx.stroke();
      break;
    case 'done':
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, C.bg, 2);
      ctx.beginPath();
      ctx.moveTo(-3.6, 0.4);
      ctx.lineTo(-0.9, 3.2);
      ctx.lineTo(4, -2.8);
      ctx.stroke();
      break;
    case 'failed':
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(8, 6.4);
      ctx.lineTo(-8, 6.4);
      ctx.closePath();
      ctx.fill();
      stroke(ctx, C.bg, 1.9);
      ctx.beginPath();
      ctx.moveTo(0, -2.6);
      ctx.lineTo(0, 2);
      ctx.stroke();
      ctx.fillStyle = C.bg;
      ctx.beginPath();
      ctx.arc(0, 4.2, 1, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'stopped':
      ctx.beginPath();
      ctx.roundRect(-6, -6, 12, 12, 2.6);
      ctx.fill();
      break;
    case 'idle':
      stroke(ctx, color, 2.2);
      ctx.beginPath();
      ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** Generic (not brand) source glyphs, about 9 units square, top-left at (x, y). */
function sourceGlyph(ctx: Ctx, source: Source, x: number, y: number, color: string) {
  ctx.save();
  ctx.translate(x + 4.5, y + 4.5);
  stroke(ctx, color, 1.3);
  ctx.fillStyle = color;
  if (source === 'claude-code') {
    // eight-ray burst
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -4.4);
      ctx.lineTo(0, 4.4);
      ctx.stroke();
    }
  } else if (source === 'codex') {
    // terminal prompt  >_
    ctx.beginPath();
    ctx.moveTo(-4.2, -3);
    ctx.lineTo(-0.6, 0);
    ctx.lineTo(-4.2, 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.8, 3.4);
    ctx.lineTo(4.4, 3.4);
    ctx.stroke();
  } else {
    // pointer arrow (Cursor)
    ctx.beginPath();
    ctx.moveTo(-3.6, -4.2);
    ctx.lineTo(4, 0.4);
    ctx.lineTo(0.6, 1.4);
    ctx.lineTo(-0.8, 4.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Pull-request glyph, 9 x 9 units from (x, y). */
function prIcon(ctx: Ctx, x: number, y: number, color: string) {
  ctx.save();
  stroke(ctx, color, 1.25);
  for (const [cx, cy] of [[1.8, 1.8], [1.8, 7.4], [7.2, 7.4]] as const) {
    ctx.beginPath();
    ctx.arc(x + cx, y + cy, 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x + 1.8, y + 3.3);
  ctx.lineTo(x + 1.8, y + 5.9);
  ctx.moveTo(x + 7.2, y + 5.9);
  ctx.lineTo(x + 7.2, y + 3.6);
  ctx.quadraticCurveTo(x + 7.2, y + 1.8, x + 5, y + 1.8);
  ctx.stroke();
  ctx.restore();
}

function drawSession(ctx: Ctx, k: SessionKey) {
  const look = LOOK[k.state];
  const lay = layoutSession(ctx, k, look.label);
  const needs = k.state === 'needs-you';
  const pulse = k.pulse === 1;
  const ink = look.title;
  const sub = needs ? alpha(C.darkInk, 0.72) : C.dim;

  if (needs) {
    const g = ctx.createLinearGradient(0, 0, 0, SIDE);
    g.addColorStop(0, '#ffb23a');
    g.addColorStop(1, '#ff7a00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIDE, SIDE);
    if (pulse) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, 0, SIDE, SIDE);
    }
    ring(ctx, `rgba(255,255,255,${pulse ? 1 : 0.8})`, 2.8);
  } else {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, SIDE, SIDE);
    aura(ctx, look.color, look.aura);
    switch (k.state) {
      case 'working': {
        const g = ctx.createLinearGradient(0, SIDE, SIDE, 0);
        g.addColorStop(0, alpha(look.color, 0.18));
        g.addColorStop(0.55, alpha(look.color, 0.45));
        g.addColorStop(1, alpha(look.color, 1));
        ring(ctx, g);
        break;
      }
      case 'starting':
        ring(ctx, alpha(look.color, 0.75), 2.6, [7, 7]);
        break;
      case 'waiting':
        ring(ctx, alpha(look.color, 0.8));
        break;
      case 'done':
      case 'failed':
        ring(ctx, alpha(look.color, 0.92));
        break;
      case 'stopped':
        ring(ctx, alpha(look.color, 0.47));
        break;
      default:
        ring(ctx, alpha(look.color, 0.22));
    }
  }

  // header
  stateGlyph(ctx, k.state, 18, 19, needs ? C.darkInk : look.color);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = needs ? C.darkInk : look.color;
  ctx.font = font('bold', 9.5);
  spaced(ctx, lay.label, 29, 22.6, lay.labelTracking);
  ctx.fillStyle = sub;
  ctx.font = font('regular', 10);
  ctx.textAlign = 'right';
  ctx.fillText(lay.elapsed, SIDE - PAD, 22.6);
  ctx.textAlign = 'left';

  // title, vertically centred in 30..85
  ctx.fillStyle = ink;
  ctx.font = font('semi', lay.title.size);
  const top = 30 + (55 - lay.title.lines.length * lay.title.lineHeight) / 2;
  lay.title.lines.forEach((line, i) => ctx.fillText(line, PAD, top + i * lay.title.lineHeight + (lay.title.lineHeight + lay.title.size * 0.7) / 2));

  // footer row 1: project. row 2: "who is calling" pill (source glyph + name) on the left, PR pill on the right
  ctx.fillStyle = sub;
  ctx.font = font('regular', 10.5);
  ctx.fillText(lay.project, PAD, 93.5);
  const pillTop = 98.4;
  const pillH = 11.8;
  const chip = needs ? alpha(C.darkInk, 0.16) : alpha(C.ink, 0.13);
  const chipInk = needs ? C.darkInk : C.softInk;
  ctx.font = font('semi', 9);
  const nameW = ctx.measureText(SOURCE_NAME[k.source]).width;
  ctx.fillStyle = chip;
  ctx.beginPath();
  ctx.roundRect(PAD, pillTop, 5 + 9 + 3 + nameW + 6, pillH, 4);
  ctx.fill();
  sourceGlyph(ctx, k.source, PAD + 5, pillTop + (pillH - 9) / 2, chipInk);
  ctx.fillStyle = chipInk;
  ctx.fillText(SOURCE_NAME[k.source], PAD + 5 + 9 + 3, pillTop + 8.6);
  if (lay.prBadge) {
    ctx.font = font('bold', 10);
    const w = ctx.measureText(lay.prBadge).width;
    const pw = 5 + 9 + 3 + w + 6;
    ctx.fillStyle = chip;
    ctx.beginPath();
    ctx.roundRect(SIDE - PAD - pw, pillTop, pw, pillH, 4);
    ctx.fill();
    prIcon(ctx, SIDE - PAD - pw + 5, pillTop + (pillH - 9) / 2, ink);
    ctx.fillStyle = ink;
    ctx.fillText(lay.prBadge, SIDE - PAD - pw + 5 + 9 + 3, pillTop + 8.8);
  }
}

function drawBack(ctx: Ctx, title: string) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, SIDE, SIDE);
  ring(ctx, alpha(C.ink, 0.28));
  stroke(ctx, C.ink, 4.2);
  ctx.beginPath();
  ctx.moveTo(75, 43);
  ctx.lineTo(42, 43);
  ctx.moveTo(54, 31);
  ctx.lineTo(42, 43);
  ctx.lineTo(54, 55);
  ctx.stroke();
  ctx.fillStyle = C.ink;
  ctx.font = font('semi', 17);
  ctx.textAlign = 'center';
  ctx.fillText('Back', SIDE / 2, 79);
  ctx.fillStyle = C.dim;
  ctx.font = font('regular', 10.5);
  ctx.fillText(ellipsize(ctx, title, SIDE - 2 * PAD), SIDE / 2, 97);
  ctx.textAlign = 'left';
}

function drawPr(ctx: Ctx, url: string) {
  const { number, repo } = prLabel(url);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, SIDE, SIDE);
  aura(ctx, C.purple, 0.2);
  ring(ctx, alpha(C.purple, 0.6));
  ctx.save();
  ctx.translate(13.5, 14.5);
  ctx.scale(1.35, 1.35);
  prIcon(ctx, 0, 0, C.purple);
  ctx.restore();
  ctx.fillStyle = C.purple;
  ctx.font = font('bold', 9.5);
  spaced(ctx, 'PULL REQUEST', 29, 22.6, 0.4);
  const t = layoutTitle(ctx, number, true);
  ctx.fillStyle = C.ink;
  ctx.font = font('semi', 24);
  ctx.fillText(number, PAD, 62);
  ctx.fillStyle = C.dim;
  ctx.font = font('regular', 10.5);
  ctx.fillText(ellipsize(ctx, repo, SIDE - 2 * PAD), PAD, 103);
  void t;
}

const STATUS: Record<StatusKind, { title: string; hint: string; color: string }> = {
  connecting: { title: 'Connecting', hint: 'AgentDeck hub', color: C.sky },
  offline: { title: 'Hub offline', hint: 'Start AgentDeck hub', color: C.gray },
  unauthorized: { title: 'Check token', hint: 'Open the inspector', color: C.red },
  empty: { title: 'All clear', hint: 'No active agents', color: C.green },
};

function drawStatus(ctx: Ctx, status: StatusKind) {
  const s = STATUS[status];
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, SIDE, SIDE);
  aura(ctx, s.color, 0.16);
  ring(ctx, alpha(s.color, 0.4));
  stroke(ctx, s.color, 2.6);
  const x = SIDE / 2;
  ctx.beginPath();
  if (status === 'connecting') ctx.arc(x, 38, 11, 0.4, 0.4 + Math.PI * 1.5);
  else ctx.arc(x, 38, 11, 0, Math.PI * 2);
  ctx.stroke();
  if (status === 'empty') {
    ctx.beginPath();
    ctx.moveTo(x - 5.2, 38.4);
    ctx.lineTo(x - 1.4, 42.2);
    ctx.lineTo(x + 5.6, 34.2);
    ctx.stroke();
  } else if (status === 'offline') {
    ctx.beginPath();
    ctx.moveTo(x - 7.8, 45.8);
    ctx.lineTo(x + 7.8, 30.2);
    ctx.stroke();
  } else if (status === 'unauthorized') {
    ctx.beginPath();
    ctx.moveTo(x, 32.5);
    ctx.lineTo(x, 39);
    ctx.stroke();
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(x, 43.2, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = C.ink;
  ctx.font = font('semi', 15.5);
  ctx.fillText(s.title, x, 74);
  ctx.fillStyle = C.dim;
  ctx.font = font('regular', 10.5);
  ctx.fillText(s.hint, x, 91);
  ctx.textAlign = 'left';
}

/** Draws one key to a PNG. Pure: same input gives the same pixels on one machine (fonts are bundled). */
export function renderKey(view: KeyView, pixels: number = KEY_PIXELS): Buffer {
  ensureFonts();
  const canvas = createCanvas(pixels, pixels);
  const ctx = canvas.getContext('2d');
  ctx.scale(pixels / SIDE, pixels / SIDE);
  switch (view.kind) {
    case 'session':
      drawSession(ctx, view);
      break;
    case 'back':
      drawBack(ctx, view.title);
      break;
    case 'pr':
      drawPr(ctx, view.url);
      break;
    case 'status':
      drawStatus(ctx, view.status);
      break;
    case 'blank':
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, SIDE, SIDE);
      break;
  }
  if ('flash' in view && view.flash) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 0, SIDE, SIDE);
  }
  return canvas.toBuffer('image/png');
}

/** Layout of a session key as plain data, for snapshot tests. */
export function describeSession(k: SessionKey) {
  ensureFonts();
  const ctx = createCanvas(KEY_PIXELS, KEY_PIXELS).getContext('2d');
  ctx.scale(KEY_PIXELS / SIDE, KEY_PIXELS / SIDE);
  return layoutSession(ctx, k, LOOK[k.state].label);
}
