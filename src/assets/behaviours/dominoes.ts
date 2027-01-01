import * as THREE from 'three';
import { z } from '../../engine/kit.ts';
import { ACCENT } from '../../drawings/index.ts';
import { Chance, ellipse, extrude } from '../../shapes/index.ts';
import { clamp01, decal, group, lit, mesh, pen, put, soft, swash, tint } from '../finish.ts';
import { TONE, footShadow, mix, plate, solidOf } from '../looks.ts';
import { behaviour } from './behaviour.ts';

const RAD = Math.PI / 180;
/** Width, height and thickness of a piece: far larger than real ones, for his big hands and so that the dots can be read in a small picture. */
const W = 0.104, H = 0.202, T = 0.036;
/** Dots of one half, by number. */
const DOTS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
};

export default behaviour({
  says: 'A row of dominoes that fall in a wave, each leaning on the next exactly as real ones do.',
  settings: z.strictObject({
    count: z.int().min(2).max(30), color: z.enum(['cream', 'mixed', 'slate']),
    /** The row is bowed towards the front, not straight. */
    bow: z.boolean(),
    /** 0 = all stand, 1 = all lie, and how many of them stand again, from the left. */
    fall: z.number(), raised: z.number(),
  }),
  parts: ['busy', 'first', 'last'],
  create({ count, fall, raised, color, bow }, { seed }) {
    const root = new THREE.Group(), chance = new Chance(seed, 'dominoes'), gap = 0.102, long = gap * (count - 1);
    // The row follows part of a circle. Each piece falls along it, towards the next.
    const bend = bow ? Math.min(1.25, long * 1.4) : 0, r = bend ? long / bend : 0;
    const places = Array.from({ length: count }, (_, i) => {
      const s = (i / (count - 1) - 0.5) * bend;
      return bend ? { x: r * Math.sin(s), z: r * (Math.cos(s) - Math.cos(bend / 2)) - 0.03, turn: s } : { x: (i / (count - 1) - 0.5) * long, z: 0, turn: 0 };
    });
    // Neighbours stand at a slight angle to each other, so they touch a little earlier.
    const thick = T + (W / 2) * Math.sin(bend / (count - 1)) * 0.8;

    const face = extrude(plate(W, H, 0.014), T, 0.0045);
    const pieces = places.map(({ x, z: zed, turn }, i) => {
      const [light, dark] = color === 'mixed' ? TONE[(['coral', 'yellow', 'blue', 'cream', 'terracotta'] as const)[i % 5]!] : TONE[color];
      const look = solidOf([light, dark], `piece ${i}`, { outline: 0.0108, edge: 0.0062, fold: 0.0062 }), ink = color === 'slate' ? '#f2eee4' : '#39435a';
      const body = put(new THREE.Group(), [-T / 2, H / 2, 0], [0, 90, 0]); // face towards +x and -x, standing on the front lower edge
      body.add(mesh(face, look));
      const halves = [chance.whole(1, 5), chance.whole(1, 5)];
      for (const side of [0, 180]) {
        const f = put(new THREE.Group(), [0, 0, 0], [0, side, 0]), at = T / 2 + 0.0002;
        f.add(decal(plate(W - 0.026, 0.0062, 0.003), tint(look, mix(light, ink, 0.55)), [0, 0, at]), decal(ellipse(0.0072), tint(look, ACCENT.yellow, 2), [0, 0, at]));
        halves.forEach((n, k) => { for (const [dx, dy] of DOTS[n]!) f.add(decal(ellipse(0.0112), tint(look, ink), [dx * 0.0265, (k ? -1 : 1) * H * 0.245 + dy * 0.0265, at])); });
        f.add(decal(swash([[-W / 2 + 0.010, H / 2 - 0.062], [-W / 2 + 0.0102, H / 2 - 0.019], [-W / 2 + 0.018, H / 2 - 0.0105], [0.002, H / 2 - 0.010]], 0.0056), lit(look, 0.85), [0, 0, at]));
        body.add(f);
      }
      // Real ones have a seam round the middle of their thickness.
      const w = W / 2 - 0.0002, h = H / 2 - 0.0002;
      body.add(pen(look, [[-w, -h + 0.012, 0], [-w, h - 0.012, 0]], { out: [-1, 0, 0], width: 0.0036, color: mix(light, ink, 0.45), taper: [0.2, 0.2] }), pen(look, [[w, -h + 0.012, 0], [w, h - 0.012, 0]], { out: [1, 0, 0], width: 0.0036, color: mix(light, ink, 0.45), taper: [0.2, 0.2] }));
      const tilt = group(body), place = put(group(tilt), [x + (T / 2) * Math.cos(turn), 0, zed - (T / 2) * Math.sin(turn)], [0, turn / RAD, 0]);
      const shade = footShadow(plate(1, 1, 0.12), [0, 0], 0.18);
      place.add(shade);
      root.add(place);
      return { tilt, shade };
    });

    /** Lean of a piece that rests on the next one, which leans by `next`. Both in radians, 0 = upright. */
    const resting = (next: number): number => next + Math.asin(Math.max(-1, Math.min(1, (gap * Math.cos(next) - thick) / H)));
    const touch = resting(0);
    const change = (now: { fall: number; raised: number }): void => {
      // The wave: one piece falls by itself until it touches the next, and all behind it follow. The last has farther to go.
      const steps = count - 1 + 2.2, at = clamp01(now.fall) * steps, lead = Math.min(count - 1, Math.floor(at)), lean = new Array<number>(count).fill(0);
      lean[lead] = lead < count - 1 ? touch * (at - lead) ** 1.5 : (Math.PI / 2) * Math.min(1, (at - lead) / 2.2) ** 1.7;
      for (let i = lead - 1; i >= 0; i--) lean[i] = Math.min(Math.PI / 2, resting(lean[i + 1]!));
      pieces.forEach(({ tilt, shade }, i) => {
        const a = lean[i]! * (1 - soft(now.raised - i));
        // A piece turns over its front lower edge; lying, it rests on its face or on the one below.
        tilt.rotation.z = -a;
        const wide = T * Math.cos(a) + H * Math.sin(a) + 0.016;
        shade.scale.set(wide, 1, W + 0.018);
        shade.position.x = (H * Math.sin(a) - T * Math.cos(a)) / 2 + 0.004;
      });
    };
    change({ fall, raised });
    // `busy` is the piece that a hand works on.
    const named = (i: number): THREE.Object3D => pieces[Math.max(0, Math.min(count - 1, i))]!.tilt;
    return { root, change, parts: { busy: named(Math.ceil(raised) - 1), first: named(0), last: named(count - 1) } };
  },
});
