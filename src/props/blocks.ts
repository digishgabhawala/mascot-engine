import * as THREE from 'three';
import { defineProp, z, type Contact, type Surface } from '../engine/kit.ts';
import { ACCENT } from '../drawings/index.ts';
import { Chance, ellipse, roundedBox } from '../shapes/index.ts';
import { clamp01, decal, group, lit, mesh, pen, put, shapeOf, swash, tint } from '../assets/finish.ts';
import { TONE, footShadow, marker, mix, plate, solidOf, type Tone } from '../assets/looks.ts';

const RAD = Math.PI / 180;
/** Plain signs for the faces. None can be taken for a letter or a digit, however the block is turned. */
const SIGNS: ((r: number) => THREE.Shape)[] = [
  (r) => ellipse(r),
  (r) => shapeOf([[0, r * 1.12], [-r * 1.12, -r * 0.82], [r * 1.12, -r * 0.82]]),
  (r) => plate(r * 1.75, r * 1.75, r * 0.18),
  (r) => shapeOf([[0, r * 1.25], [r * 0.95, 0], [0, -r * 1.25], [-r * 0.95, 0]]),
  (r) => shapeOf(Array.from({ length: 10 }, (_, i) => { const a = (90 + i * 36) * RAD, k = i % 2 ? r * 0.56 : r * 1.25; return [Math.cos(a) * k, Math.sin(a) * k] as const; })),
];

/** Seven colours in which warm and cool take turns, so that no two reds lie on each other. */
const turnsOf = (chance: Chance): Tone[] => {
  const [a, b, c] = chance.shuffle(['coral', 'red', 'terracotta'] as Tone[]), [d, e, f] = chance.shuffle(['blue', 'cream', 'steel'] as Tone[]);
  return [a!, d!, 'yellow', e!, b!, f!, c!];
};

/** Wooden toy blocks: a tower that can sway, or a small pyramid. The top one can be lifted off, to be put on by hand. */
export default defineProp({
  id: 'blocks',
  options: z.strictObject({
    build: z.enum(['tower', 'pyramid']).default('tower'),
    /** How many in the tower. */
    count: z.number().int().min(1).max(7).default(5),
    /** Edge of a block. One of 0.26 fills both hands. */
    size: z.number().min(0.08).max(0.30).default(0.12),
    /** How badly the tower is stacked: 0 = neat, 1 = it only just stands. */
    wobble: z.number().min(0).max(1).default(0.35),
    /** The tower leans now: -1 = far to the left of the picture, 1 = far to the right. */
    sway: z.number().min(-1).max(1).default(0),
    /** Metres between the top block and the one it goes on. */
    lift: z.number().min(0).max(0.4).default(0),
  }),
  moving: ['sway', 'lift'],
  create({ build, count, size: a, wobble, sway, lift }, seed) {
    const root = new THREE.Group(), chance = new Chance(seed, 'blocks'), tones = turnsOf(chance), signs = chance.shuffle(SIGNS.map((_, i) => i));
    const line = a > 0.2 ? 0.0145 : 0.0115, solid = roundedBox(a, a, a, a * 0.075);
    const block = (i: number): THREE.Group => {
      const tone = tones[i % tones.length]!, [light] = TONE[tone], look = solidOf(tone, `block ${i}`, { outline: line, edge: 0.0065, fold: 0.0065 }), g = group(mesh(solid, look));
      // Every face has a frame, a sign cut into it and light on its upper left edge; the sign changes from face to face.
      const faces: [number, number, number][] = [[0, 0, 0], [0, 90, 0], [0, 180, 0], [0, 270, 0], [-90, 0, 0]];
      faces.forEach((turn, k) => {
        const f = put(new THREE.Group(), [0, 0, 0], turn), at = a / 2 + 0.0002, frame = plate(a * 0.80, a * 0.80, a * 0.05);
        frame.holes.push(new THREE.Path(plate(a * 0.70, a * 0.70, a * 0.03).getPoints(4)));
        const pale = tone === 'cream' || tone === 'steel', sign: Surface = tint(look, pale ? [ACCENT.coral, ACCENT.blue, ACCENT.teal][(i + k) % 3]! : mix(light, '#fffaf0', 0.82), 2);
        f.add(decal(frame, tint(look, mix(light, pale ? '#7a8594' : '#fff4dc', pale ? 0.35 : 0.42)), [0, 0, at]), decal(SIGNS[signs[(i + k) % signs.length]!]!(a * 0.185), sign, [0, 0, at]));
        if (k < 4) f.add(decal(swash([[-a * 0.445, -a * 0.12], [-a * 0.445, a * 0.36], [-a * 0.36, a * 0.445], [-a * 0.02, a * 0.447]], a * 0.032, { peak: 0.6 }), lit(look, 0.7), [0, 0, at]));
        // Short marks of the grain in the corners, as on real wooden blocks.
        if (k < 4 && (i + k) % 2 === 0) f.add(pen(look, [[a * 0.20, -a * 0.440, at], [a * 0.33, -a * 0.446, at], [a * 0.43, -a * 0.436, at]], { out: [0, 0, 1], width: 0.0032, color: mix(light, '#3a2a20', 0.45) }));
        g.add(f);
      });
      return g;
    };

    if (build === 'pyramid') {
      const rows = [[-1.04, 0, 1.04], [-0.52, 0.52], [0]], all: THREE.Group[] = [];
      let k = 0;
      rows.forEach((row, level) => row.forEach((x) => { const b = put(block(k++), [x * a + chance.between(-0.004, 0.004), a * (level + 0.5), chance.between(-0.006, 0.006)], [0, chance.between(-9, 9), 0]); all.push(b); root.add(b); }));
      root.add(footShadow(plate(a * 3.3, a * 1.25, 0.03), [0.006, 0.004]));
      const top = all.at(-1)!, change = (now: { lift: number }) => { top.position.y = a * 2.5 + now.lift; };
      change({ lift });
      return { root, change, contacts: holds(top, all[0]!, all[2]!) };
    }

    const n = count, stack: THREE.Group[] = [], turns: number[] = [], shifts: number[] = [];
    let side = chance.next() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      // The errors take turns, so the tower zigzags but its weight stays over its foot.
      shifts.push(i ? side * a * wobble * chance.between(0.10, 0.24) : 0);
      turns.push(i ? -side * (4 + 15 * wobble) * chance.between(0.4, 1) : chance.between(-4, 4));
      side = -side as 1 | -1;
      const g = group(block(i));
      stack.push(g);
      root.add(g);
    }
    root.add(footShadow(plate(a * 1.42, a * 1.30, a * 0.2), [a * 0.05, a * 0.03]));
    const change = (now: { sway: number; lift: number }): void => {
      // Every block tips a little on the edge of the one below, so the lean grows towards the top.
      const lean = now.sway * 0.19, at = new THREE.Vector2(0, 0);
      let tilt = 0;
      stack.forEach((g, i) => {
        const more = i ? lean / Math.max(1, n - 1) * 1.9 * ((i / n) * 0.8 + 0.6) : 0, edge = (Math.sign(lean) || 1) * a / 2;
        // Turned about the edge it tips over, on top of the block below.
        const base = at.clone().add(new THREE.Vector2(shifts[i]! * Math.cos(tilt), -shifts[i]! * Math.sin(tilt) * 1)), pivot = base.clone().add(new THREE.Vector2(edge * Math.cos(tilt), -edge * Math.sin(tilt)));
        tilt += more;
        const middle = pivot.clone().add(new THREE.Vector2(-edge * Math.cos(tilt) + (a / 2) * Math.sin(tilt), edge * Math.sin(tilt) + (a / 2) * Math.cos(tilt)));
        const up = i === n - 1 ? now.lift : 0;
        g.position.set(middle.x + (i ? chanceZ(i) * 0.2 : 0) + up * Math.sin(tilt), middle.y + up * Math.cos(tilt), i ? chanceZ(i) : 0);
        g.rotation.z = -tilt;
        g.children[0]!.rotation.y = turns[i]! * RAD;
        at.copy(middle).add(new THREE.Vector2((a / 2) * Math.sin(tilt), (a / 2) * Math.cos(tilt)));
      });
    };
    const depth = Array.from({ length: n }, () => chance.between(-1, 1) * a * 0.10 * clamp01(wobble + 0.2)), chanceZ = (i: number) => depth[i]!;
    change({ sway, lift });
    const middle = stack[Math.floor((n - 1) / 2)]!;
    // One block is carried on the flat hand, thumb up its side.
    const grip = put(new THREE.Object3D(), [0, -a / 2 + 0.01, 0], [0, 0, 0]);
    if (n === 1) stack[0]!.add(grip);
    return { root, change, ...(n === 1 ? { grip, top: a } : {}), contacts: holds(stack[n - 1]!, middle, middle) };

    /** The top block is held by its two sides, or carried from below; the others are steadied from left and right. */
    function holds(top: THREE.Object3D, low: THREE.Object3D, high: THREE.Object3D): Record<string, Contact> {
      const area = [a * 0.25, a * 0.25] as const;
      return {
        top: { at: marker(top, [0, a / 2, 0], [-90, 0]), area }, topLeft: { at: marker(top, [-a / 2, -a * 0.05, 0], [0, -90]), area }, topRight: { at: marker(top, [a / 2, -a * 0.05, 0], [0, 90]), area },
        left: { at: marker(low, [-a / 2, 0, 0], [0, -90]), area }, right: { at: marker(high, [a / 2, 0, 0], [0, 90]), area },
      };
    }
  },
});
