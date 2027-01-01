import * as THREE from 'three';
import { defineBackdrop, z } from '../engine/kit.ts';
import { flow, shapeOf, type P2 } from '../assets/finish.ts';
import { mix } from '../assets/looks.ts';
import { PlaceSet, placeOptions } from './parts/set.ts';

/** Four steps of one mood: the ground colour, a deeper one, a light one, and an accent from across the colour circle. No greens, because of his shirt. */
const MOODS = {
  sand: { base: '#f3e2c6', deep: '#e9c99b', light: '#fbf1df', accent: '#e8947a' },
  coral: { base: '#f7d3c6', deep: '#f0ab98', light: '#fdebe2', accent: '#7e9ccb' },
  sky: { base: '#cfe2f3', deep: '#a5c8e8', light: '#eaf4fc', accent: '#f0b46c' },
  lilac: { base: '#ddd6f1', deep: '#bdb0e2', light: '#f1edfb', accent: '#efb08c' },
  butter: { base: '#fae6ae', deep: '#f3ca6b', light: '#fff5d8', accent: '#8b9fd6' },
  mist: { base: '#dbe3ea', deep: '#b8c7d4', light: '#f1f5f8', accent: '#e59a83' },
} as const;
const MOOD_NAMES = Object.keys(MOODS) as [keyof typeof MOODS, ...(keyof typeof MOODS)[]];
/** The same moods when the light goes. The light spot stays cooler than his skin, so his face stands out. */
const EVENINGS: Record<keyof typeof MOODS, { base: string; deep: string; light: string; accent: string }> = {
  sand: { base: '#5b4c76', deep: '#43375f', light: '#a88fae', accent: '#e39a7c' },
  coral: { base: '#6a4776', deep: '#4e3361', light: '#b88bb0', accent: '#8fa6e0' },
  sky: { base: '#38558f', deep: '#273f75', light: '#7f9fd6', accent: '#f2c27e' },
  lilac: { base: '#4d4c8d', deep: '#383771', light: '#928fd3', accent: '#efb08c' },
  butter: { base: '#6b4c6c', deep: '#4f3657', light: '#b792a4', accent: '#f0c470' },
  mist: { base: '#455a80', deep: '#324468', light: '#8ba1c4', accent: '#e9a78f' },
};

/**
 * No room at all: a few large, calm shapes that lead the eye to him. The largest and lightest always lies behind his head.
 * Nothing in it has a line, so whatever he holds stands out.
 */
export default defineBackdrop({
  id: 'studio',
  options: z.strictObject({
    ...placeOptions,
    /** Default: left to the seed. */
    mood: z.enum(MOOD_NAMES).optional(),
    /** `sun`: discs. `arch`: a tall doorway of colour. `hills`: soft waves. `sweep`: one broad band from corner to corner. `pebble`: a rounded, uneven spot. */
    shape: z.enum(['sun', 'arch', 'hills', 'sweep', 'pebble']).optional(),
  }),
  create({ light, foreground, without, mood, shape }, { seed, view }) {
    const day = light === 'day', whole = Math.abs(seed), name = mood ?? MOOD_NAMES[whole % MOOD_NAMES.length]!, form = shape ?? (['sun', 'pebble', 'arch', 'sweep', 'hills'] as const)[Math.floor(whole / 2) % 5]!;
    const { base, deep, light: pale, accent } = (day ? MOODS : EVENINGS)[name];
    const back = -2.2, set = new PlaceSet(view, seed, { towards: base, amount: 0.4, ink: deep, line: 0.005 }, 'studio'), { chance } = set, h = view.head(back), f = view.frame(back), wide = f.right - f.left, tall = f.top - f.bottom, s = set.roomy, r = h.r;
    const z0 = back + 0.01, far = 40;
    const floor = mix(base, deep, form === 'hills' ? 1 : 0.76);
    /** Middle of the free strip beside the light spot, `reach` head sizes wide, on side `d`; nothing where a shape of radius `size` would touch the spot or the edge. */
    const beside = (d: number, reach: number, size: number): number | undefined => {
      const from = h.x + d * r * reach, to = d > 0 ? f.right : f.left, room = (to - from) * d;
      return room < size * 2 + r * 0.24 ? undefined : from + d * Math.min(room / 2, size + r * 0.55);
    };
    /** The small accent: on the free side if it fits there, else on the other side, else not at all. */
    const spot = (reach: number, size: number, y: number, draw = (x: number, at: number) => { set.disc(size, accent, [x, at, z0 + 0.02]).name = 'strong'; }): void => {
      const x = beside(s, reach, size) ?? beside(-s, reach, size);
      if (x !== undefined) set.piece('accent', () => draw(x, Math.min(y, f.top - size - r * 0.3)));
    };
    // One colour from top to bottom. The ground is a slightly deeper field with a curved edge, far enough down to stay clear of his head.
    set.box(far, far, base, [h.x, h.y, back]);
    const horizon = Math.min(h.y - r * 1.9, 0.30), curve = (points: P2[]) => flow(points, 60);
    const ground = (from: number, lift: number, color: string, zed: number): void => {
      set.shape(shapeOf([...curve([[f.left - wide, from - lift * 0.4], [f.left + wide * 0.18, from + lift * 0.5], [h.x, from + lift], [f.right - wide * 0.15, from + lift * 0.45], [f.right + wide, from - lift * 0.6]]), [f.right + wide, from - far], [f.left - wide, from - far]]), color, [0, 0, zed]);
    };

    if (form === 'sun') {
      set.disc(r * 2.9, mix(base, deep, 0.42), [h.x + s * r * 0.95, h.y - r * 0.35, z0]);
      set.disc(r * 2.05, pale, [h.x + s * r * 0.12, h.y + r * 0.02, z0 + 0.01]);
      // A small one far from his head, and a half one that rises at the edge of the picture.
      spot(2.15, r * 0.40, h.y + r * 1.25);
      set.disc(r * 1.25, deep, [s > 0 ? f.left : f.right, Math.max(horizon, f.bottom + tall * 0.16), z0 + 0.015]);
      ground(horizon, tall * 0.035, floor, z0 + 0.03);
    } else if (form === 'arch') {
      const arch = (w: number, top: number, color: string, x: number, zed: number) => set.shape(shapeOf([[-w, -3], [w, -3], ...Array.from({ length: 41 }, (_, i): P2 => { const a = (i / 40) * Math.PI; return [w * Math.cos(a), top - w + w * Math.sin(a)]; })]), color, [x, 0, zed]);
      arch(r * 2.55, h.y + r * 2.35, mix(base, deep, 0.55), h.x + s * r * 0.35, z0);
      arch(r * 1.95, h.y + r * 1.75, pale, h.x + s * r * 0.35, z0 + 0.01);
      // A low arch beside it with a ball above. It may run out of the picture, but only by a good part.
      for (const d of [-s, s]) {
        const from = h.x + s * r * 0.35 + d * r * 2.75, to = d > 0 ? f.right : f.left, room = (to - from) * d;
        if (room < r * 0.75) continue;
        const x = from + d * r * 0.85;
        arch(r * 0.85, h.y - r * 0.9, accent, x, z0 + 0.005).name = 'strong';
        if (room > r * 1.35) set.disc(r * 0.32, deep, [x, h.y - r * 0.05, z0 + 0.006]);
        break;
      }
      ground(horizon, 0, floor, z0 + 0.03);
    } else if (form === 'hills') {
      set.disc(r * 2.1, pale, [h.x, h.y + r * 0.05, z0]);
      spot(2.2, r * 0.38, h.y + r * 1.0);
      const hill = (y: number, a: number, phase: number, color: string, zed: number) => set.shape(shapeOf([...Array.from({ length: 81 }, (_, i): P2 => { const x = f.left - 0.5 + ((wide + 1) * i) / 80, u = ((x - h.x) / wide) * 6.2 * s; return [x, y + a * Math.sin(u + phase) + a * 0.35 * Math.sin(u * 1.9 + phase * 2)]; }), [f.right + 0.5, y - far], [f.left - 0.5, y - far]]), color, [0, 0, zed]);
      hill(h.y - r * 1.15, r * 0.42, 1.0, mix(base, deep, 0.40), z0 + 0.01);
      hill(h.y - r * 1.95, r * 0.36, 3.1, mix(base, deep, 0.72), z0 + 0.02);
      hill(Math.min(horizon, h.y - r * 2.7), r * 0.20, 5.0, floor, z0 + 0.03);
    } else if (form === 'sweep') {
      // One broad brush stroke that rises towards the free side, with the light spot on it.
      const x0 = s > 0 ? f.left : f.right, x1 = s > 0 ? f.right : f.left, top = curve([[x0 - s * 0.6, h.y - r * 0.9], [h.x - s * r * 1.2, h.y + r * 0.35], [h.x + s * r * 1.4, h.y + r * 1.85], [x1 + s * 0.6, h.y + r * 2.5]]), low = curve([[x0 - s * 0.6, h.y - r * 3.6], [h.x - s * r * 0.8, h.y - r * 2.5], [h.x + s * r * 1.9, h.y - r * 0.75], [x1 + s * 0.6, h.y - r * 0.15]]);
      set.shape(shapeOf([...top, ...low.toReversed()]), mix(base, deep, 0.55), [0, 0, z0]);
      set.disc(r * 1.85, pale, [h.x, h.y + r * 0.03, z0 + 0.01]);
      spot(1.95, r * 0.38, h.y - r * 1.3);
      // A thin second stroke that follows the first one, on the side it comes from.
      const line = (dy: number) => curve([[x0 - s * 0.6, h.y - r * 0.55 + dy], [h.x - s * r * 1.2, h.y + r * 0.70 + dy], [h.x + s * r * 1.4, h.y + r * 2.2 + dy], [x1 + s * 0.6, h.y + r * 2.85 + dy]]);
      set.shape(shapeOf([...line(r * 0.13), ...line(0).toReversed()]), mix(base, deep, 0.55), [0, 0, z0]);
      ground(horizon, tall * 0.02, floor, z0 + 0.03);
    } else {
      // A circle pushed out of shape by two slow waves, so it has no corners and no seam.
      const pebble = (size: number, turn: number): THREE.Shape => shapeOf(Array.from({ length: 96 }, (_, i): P2 => {
        const a = (i / 96) * Math.PI * 2, q = size * (1 + 0.060 * Math.sin(2 * a + turn) + 0.036 * Math.sin(3 * a + turn * 1.7));
        return [q * 1.08 * Math.cos(a), q * Math.sin(a)];
      }));
      const turn = chance.between(0, 6);
      set.shape(pebble(r * 2.75, turn + 0.8), mix(base, deep, 0.45), [h.x + s * r * 0.55, h.y - r * 0.35, z0]);
      set.shape(pebble(r * 1.95, turn), pale, [h.x, h.y, z0 + 0.01]);
      spot(2.25, r * 0.38, h.y + r * 1.15, (x, y) => { set.shape(pebble(r * 0.38, turn + 2), accent, [x, y, z0 + 0.02]).name = 'strong'; });
      // A loose square of dots, the only small thing, low on one side.
      const dots = beside(s, 1.9, r * 0.36);
      if (dots !== undefined) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) set.disc(r * 0.055, accent, [dots + (i - 1) * r * 0.30, h.y - r * 1.4 + (j - 1) * r * 0.30, z0 + 0.02], 0.75);
      ground(horizon, tall * 0.03, floor, z0 + 0.03);
    }
    // He stands in a pool of light.
    set.floor(floor, back + 0.05);
    set.oval(0.98, 0.50, mix(floor, pale, day ? 0.55 : 0.34), [0, 0.03]);
    if (foreground !== 'none') set.leaves(foreground, day ? [mix(deep, '#7a5a60', 0.28), mix(deep, '#ffffff', 0.12), mix(deep, '#7a5a60', 0.42)] : [mix(deep, '#1a1c3c', 0.30), mix(deep, '#ffffff', 0.06), mix(deep, '#1a1c3c', 0.5)]);
    set.leaveOut(without);
    return { root: set.root, background: base, groundShadow: day ? mix(floor, '#6a4a50', 0.32) : mix(floor, '#14162f', 0.45) };
  },
});
