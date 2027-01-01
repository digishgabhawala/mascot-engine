import * as THREE from 'three';
import { Chance } from '../shapes/chance.ts';
import { Sketch, type P2 } from './sketch.ts';

/** Bright colours shared by screens, boards, notes and small props, so all pictures look like one family. */
export const ACCENT = { blue: '#3b86d6', coral: '#ee6b4d', yellow: '#f5b93f', teal: '#2fa9a4', violet: '#8b76d4' } as const;

export interface Paper { sheet: string; card: string; faint: string; mid: string; ink: string; fill: Record<'blue' | 'coral', string> }
export const PAPER = {
  light: { sheet: '#f4f8fb', card: '#ffffff', faint: '#d9e3ec', mid: '#a7b6c5', ink: '#3b475b', fill: { blue: '#c9e0f6', coral: '#fbd5cb' } },
  dark: { sheet: '#27344f', card: '#31405f', faint: '#3f5075', mid: '#7688ad', ink: '#e4ecf7', fill: { blue: '#2f568a', coral: '#6d4152' } },
} as const satisfies Record<string, Paper>;
export type PaperName = keyof typeof PAPER;

/** What can be shown. No words, digits or logos: shapes only. */
export const DESIGNS = ['line', 'falling', 'bars', 'nodes', 'flow', 'notes', 'terminal', 'error', 'off'] as const;
export type Design = (typeof DESIGNS)[number];

interface Sheet { w: number; h: number; paper: Paper; chance: Chance; s: Sketch; u: number }

/** Four faint level lines and a floor, as in any chart. */
function chart({ w, h, paper, s, u }: Sheet): { x0: number; x1: number; y0: number; y1: number } {
  const x0 = -w * 0.40, x1 = w * 0.40, y0 = -h * 0.34, y1 = h * 0.36;
  for (let i = 1; i <= 3; i++) s.line([[x0, y0 + ((y1 - y0) * i) / 3], [x1, y0 + ((y1 - y0) * i) / 3]], u * 0.10, paper.faint);
  s.line([[x0, y0], [x1, y0]], u * 0.18, paper.mid, 3);
  return { x0, x1, y0, y1 };
}

/** A trend in clear steps: mostly one way, with one small setback, ending in an arrow. */
function trend(sheet: Sheet, up: boolean): void {
  const { s, u, paper, chance } = sheet, { x0, x1, y0, y1 } = chart(sheet);
  const n = 6, setback = chance.whole(2, 3), wide = x1 - x0, high = y1 - y0;
  let level = 0;
  const levels = Array.from({ length: n }, (_, i) => (i === 0 ? 0 : (level += i === setback ? -chance.between(0.10, 0.22) : chance.between(0.75, 1.25) * (i > setback ? 1.35 : 1))));
  const top = Math.max(...levels), low = Math.min(...levels);
  const points = levels.map((v, i): P2 => {
    const share = 0.10 + (0.84 * (v - low)) / (top - low);
    return [x0 + wide * (0.03 + (0.92 * i) / (n - 1)), y0 + high * (up ? share : 1.04 - share)];
  });
  const colour = up ? 'blue' : 'coral';
  s.appear(0, 1).poly([[points[0]![0], y0], ...points, [points.at(-1)![0], y0]], paper.fill[colour], 2);
  s.arrow(points, u * 0.52, ACCENT[colour], 4, u * 1.15);
  points.slice(0, -1).forEach(([x, y]) => s.disc(x, y, u * 0.50, ACCENT[colour], 5).disc(x, y, u * 0.24, paper.card, 6));
}

const DRAW: Record<Design, (sheet: Sheet) => void> = {
  line: (sheet) => trend(sheet, true),
  falling: (sheet) => trend(sheet, false),

  bars(sheet) {
    const { s, chance, w } = sheet, { x0, x1, y0, y1 } = chart(sheet), n = w > sheet.h * 1.3 ? 6 : 5;
    const step = (x1 - x0) / n, best = chance.whole(n - 2, n - 1);
    for (let i = 0; i < n; i++) {
      const share = i === best ? 0.97 : 0.24 + (0.44 * i) / (n - 1) + chance.between(-0.08, 0.10), tall = (y1 - y0) * share;
      s.appear(i * 0.09, i * 0.09 + 0.55, 'up').box(x0 + step * (i + 0.5), y0 + tall / 2, step * 0.62, tall, i === best ? ACCENT.coral : i % 2 ? ACCENT.blue : '#7fb4e6', { layer: 2, round: step * 0.08 });
    }
  },

  /** Points on an uneven ring around a centre, joined to their neighbours: a network without a knot of crossings. */
  nodes({ s, w, h, u, paper, chance }) {
    const n = 7, turn = chance.between(0, 360), hub: P2 = [w * chance.between(-0.05, 0.05), h * chance.between(-0.05, 0.05)];
    const ring = Array.from({ length: n }, (_, i): P2 => {
      const a = ((turn + (360 * i) / n + chance.between(-9, 9)) * Math.PI) / 180, far = chance.between(0.76, 1);
      return [Math.cos(a) * w * 0.385 * far, Math.sin(a) * h * 0.37 * far];
    });
    const gap = chance.whole(0, n - 1);
    ring.forEach((p, i) => {
      s.appear(0.10 + i * 0.09, 0.30 + i * 0.09);
      if (i !== gap) s.line([p, ring[(i + 1) % n]!], u * 0.24, paper.mid, 2);
      if (i % 2 === 0 || i === 3) s.line([hub, p], u * 0.24, paper.mid, 2);
    });
    const colours = chance.shuffle([ACCENT.blue, ACCENT.coral, ACCENT.yellow, ACCENT.teal, ACCENT.blue, ACCENT.coral, ACCENT.violet]);
    ring.forEach(([x, y], i) => s.appear(0.26 + i * 0.09, 0.40 + i * 0.09).disc(x, y, u * chance.between(0.66, 0.90), colours[i]!, 3));
    s.appear(0, 0.14).disc(...hub, u * 1.35, ACCENT.blue, 3).disc(...hub, u * 0.62, paper.card, 4);
  },

  /** Steps from left to right, then a branch. Each box carries a plain shape. */
  flow({ s, w, h, u, paper, chance }) {
    const bw = w * 0.178, bh = Math.min(h * 0.29, bw * 1.05), xs = [-w * 0.375, -w * 0.07, w * 0.365] as const, bend = h * 0.22;
    const colours = chance.shuffle([ACCENT.blue, ACCENT.teal, ACCENT.yellow, ACCENT.violet]), signs = chance.shuffle([0, 1, 2, 3]);
    const boxes: P2[] = [[xs[0], 0], [xs[1], 0], [xs[2], bend], [xs[2], -bend]];
    const from = [0, 0.32, 0.68, 0.82];
    boxes.forEach(([x, y], i) => {
      s.appear(from[i]!, from[i]! + 0.18).box(x, y, bw, bh, i === 2 ? ACCENT.coral : colours[i % 4]!, { layer: 3, round: u * 0.5 });
      const r = Math.min(bw, bh) * 0.24, sign = signs[i];
      if (sign === 0) s.disc(x, y, r, paper.card, 4);
      else if (sign === 1) s.box(x, y, r * 1.8, r * 1.8, paper.card, { layer: 4, round: r * 0.25 });
      else if (sign === 2) s.poly([[x - r, y - r * 0.85], [x + r, y - r * 0.85], [x, y + r]], paper.card, 4);
      else for (const k of [-1, 0, 1]) s.box(x, y + k * r * 0.75, r * 2.2, r * 0.4, paper.card, { layer: 4, round: r * 0.2 });
    });
    const line = u * 0.32, half = bw / 2 + u * 0.35, fork = (xs[1] + xs[2]) / 2 - u * 0.4;
    s.appear(0.18, 0.32).arrow([[xs[0] + half, 0], [xs[1] - half, 0]], line, paper.ink, 2, u * 0.95);
    s.appear(0.50, 0.60).line([[xs[1] + half, 0], [fork, 0]], line, paper.ink, 2);
    for (const y of [bend, -bend]) s.appear(y > 0 ? 0.58 : 0.72, y > 0 ? 0.70 : 0.84).arrow([[fork, 0], [fork, y], [xs[2] - half, y]], line, paper.ink, 2, u * 0.95);
  },

  /** Three loose groups of square notes. */
  notes({ s, w, h, chance }) {
    const size = Math.min(w * 0.135, h * 0.215), colours = chance.shuffle([ACCENT.yellow, '#8cc3ee', '#f79f88', '#8fd3cd']);
    const groups = chance.shuffle([[-0.30, 0.14], [0.02, -0.08], [0.31, 0.12]] as const);
    groups.forEach(([gx, gy], g) => {
      const many = [4, 3, 2][g]!, cells = ([[-0.55, 0.55], [0.55, 0.55], [-0.55, -0.55], [0.55, -0.55]] as const).slice(0, many);
      for (const [cx, cy] of cells) {
        const x = gx * w + cx * size * 1.12, y = gy * h + cy * size * 1.12, turn = chance.between(-5, 5);
        s.appear(g * 0.3 + (cy < 0 ? 0.14 : 0), g * 0.3 + (cy < 0 ? 0.36 : 0.22), 'down').box(x, y, size, size, colours[g]!, { layer: 2, turn });
        s.box(x, y + size * 0.14, size * 0.6, size * 0.1, '#3b475b', { layer: 3, turn }).box(x - size * 0.1, y - size * 0.12, size * 0.4, size * 0.1, '#3b475b', { layer: 3, turn });
      }
    });
  },

  /** Coloured bars set out like lines of code, and a cursor. */
  terminal({ s, w, h, u, paper, chance }) {
    const rows = Math.max(5, Math.min(7, Math.round(h / (u * 2.1)))), step = (h * 0.78) / rows, thick = step * 0.42, left = -w * 0.41;
    let inset = 0;
    for (let i = 0; i < rows; i++) {
      const y = h * 0.39 - step * (i + 0.5);
      let x = left + inset * w * 0.075;
      if (i === rows - 1) { s.appear().box(x + thick * 0.6, y, thick * 1.2, thick * 1.5, ACCENT.yellow, { layer: 2 }); break; }
      s.appear(i / (rows - 1), (i + 1) / (rows - 1));
      const words = chance.whole(2, 4), end = w * chance.between(0.05, 0.36);
      for (let k = 0; k < words && x < end; k++) {
        const long = w * chance.between(0.12, 0.28), wide = Math.min(long, w * 0.41 - x);
        if (wide < w * 0.04) break;
        s.box(x + wide / 2, y, wide, thick, k === 0 && i % 3 === 0 ? ACCENT.coral : chance.pick([paper.mid, paper.ink, '#7fb4e6', ACCENT.teal]), { layer: 2, round: thick / 2 });
        x += wide + w * 0.03;
      }
      inset = Math.max(0, Math.min(3, inset + chance.pick([1, 1, 0, -1])));
    }
  },

  /** Something failed: a large cross on red, and below it a message that nobody reads. */
  error({ s, w, h, u, chance }) {
    const arm = h * 0.17, y = h * 0.10;
    s.appear(0, 0.30).line([[-arm, y + arm], [arm, y - arm]], u * 1.5, '#ffffff', 3);
    s.appear(0.30, 0.60).line([[-arm, y - arm], [arm, y + arm]], u * 1.5, '#ffffff', 3);
    [chance.between(0.44, 0.54), chance.between(0.24, 0.34)].forEach((wide, i) => s.appear(0.60 + i * 0.20, 0.80 + i * 0.20).box(0, -h * (0.235 + i * 0.105), w * wide, u * 0.50, '#f6b3a8', { layer: 2, round: u * 0.25 }));
  },

  off() { /* only the sheet and its gleam */ },
};

export interface DrawingOptions { width: number; height: number; seed: number; paper?: PaperName; /** Colour of the sheet, instead of the paper's own. */ sheet?: string }

/** A finished drawing with the sheet it lies on. The same design, size and seed always give the same picture. */
export const drawing = (design: Design, options: DrawingOptions): THREE.Group => livingDrawing(design, options).root;

/** The same, for a drawing that can draw itself: see `Sketch.show`. */
export function livingDrawing(design: Design, { width: w, height: h, seed, paper: name = 'light', sheet }: DrawingOptions): { root: THREE.Group; show(share: number): void } {
  const paper = PAPER[name], s = new Sketch();
  // `u` sets the thickness of everything, so a design is as bold on a small screen as on a large board.
  const sheetOf: Sheet = { w, h, paper, s, u: Math.min(w * 0.7, h) * 0.075, chance: new Chance(seed, design) };
  s.box(0, 0, w, h, sheet ?? (design === 'off' ? '#2b3240' : design === 'error' ? '#d4463a' : paper.sheet), { layer: 0 });
  if (design === 'off') s.poly([[-w * 0.10, h / 2], [w * 0.16, h / 2], [-w * 0.20, -h / 2], [-w * 0.46, -h / 2]], '#39424f').poly([[w * 0.24, h / 2], [w * 0.32, h / 2], [-w * 0.04, -h / 2], [-w * 0.12, -h / 2]], '#39424f');
  DRAW[design](sheetOf);
  return { root: s.build(), show: (share) => s.show(share) };
}

/** A ring that runs out from a touch: 0 and 1 = nothing to see. Put `root` on the surface, +Z out of it. */
export function ripple(color: string, size: number): { root: THREE.Group; show(share: number, at: readonly [number, number]): void } {
  const root = new THREE.Group();
  return {
    root,
    show(share, [x, y]) {
      root.traverse((n) => { (n as THREE.Mesh).geometry?.dispose(); });
      root.clear();
      if (share <= 0 || share >= 1) return;
      const out = 1 - (1 - share) ** 2;
      const s = new Sketch().ring(0, 0, size * (0.25 + 0.75 * out), size * 0.26 * (1 - share) + 0.0008, color, 7);
      if (share < 0.7) s.ring(0, 0, size * 0.62 * out + 0.002, size * 0.20 * (0.7 - share), color, 7);
      root.add(s.build());
      root.position.set(x, y, 0);
    },
  };
}
