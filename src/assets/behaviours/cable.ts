import * as THREE from 'three';
import { z, type HandAt, type Surface } from '../../engine/kit.ts';
import { Chance, roundedBox, tube } from '../../shapes/index.ts';
import { SMALL, footShadow, solidOf } from '../looks.ts';
import { behaviour } from './behaviour.ts';

type P = readonly [number, number, number];
/** Half the thickness of the cord. */
const R = 0.0115;
const COLOURS = { pale: ['#e4e8ec', '#aab3be'], yellow: ['#f3bb45', '#c48d2a'], coral: ['#ee7a5c', '#bd5540'], blue: ['#5b9ad8', '#3a72ab'], slate: ['#66748a', '#475267'] } as const;

const COLOUR = z.enum(['pale', 'yellow', 'coral', 'blue', 'slate']);
export default behaviour({
  says: 'A cable in a pile, whose ends run through both fists, or lie beside it.',
  settings: z.strictObject({
    /** `false`: nobody holds it. */
    held: z.boolean(),
    state: z.enum(['tangled', 'free', 'straight']), color: COLOUR, second: COLOUR,
    /** 0 = the pile lies there, 1 = its loops rise and draw together. */
    pull: z.number(),
  }),
  create({ held: inFists, state, color, second, pull }, { seed }) {
    const root = new THREE.Group(), pile = new THREE.Group(), chance = new Chance(seed, 'cable');
    let count = 0;
    // Every length of cable is a region of its own, so there is a line wherever two cross.
    const rubber = (c: keyof typeof COLOURS) => solidOf(COLOURS[c], `cable ${count++}`, { shadowAt: 0.05, inside: 0.25, outline: SMALL, edge: 0.006, fold: 0.006 });
    const shell = solidOf(['#7d8896', '#5b6572'], 'plug', { fold: 'fine', outline: SMALL }), gold = solidOf(['#f0c257', '#bb8f31'], 'pins', { edge: 0.005, outline: SMALL });

    if (state !== 'straight') {
      const loops = state === 'tangled' ? 5 : 2;
      for (let i = 0; i < loops; i++) {
        const wide = chance.between(0.125, 0.175), deep = wide * chance.between(0.62, 0.80), turn = chance.between(-0.7, 0.7) + i * 0.9, x = chance.between(-0.045, 0.045), z = chance.between(-0.035, 0.035);
        const uneven = chance.between(0, 6), lift = i * R * 1.25, wave = i ? 0.014 : 0;
        const points = Array.from({ length: 14 }, (_, k): P => {
          const a = (k / 14) * Math.PI * 2, far = 1 + 0.09 * Math.sin(2 * a + uneven), u = Math.cos(a) * wide * far, v = Math.sin(a) * deep * far;
          return [x + u * Math.cos(turn) - v * Math.sin(turn), R + lift + wave * (1 + Math.sin(3 * a + uneven)), z + u * Math.sin(turn) + v * Math.cos(turn)];
        });
        pile.add(new THREE.Mesh(tube(points, R, { closed: true, segments: 150, sides: 12 }), rubber(i % 2 ? second : color)));
      }
      root.add(pile, footShadow([0.215, 0.165], [0.008, 0.008]));
    }

    const plugAt = (curve: THREE.Curve<THREE.Vector3>, end: 0 | 1): THREE.Group => {
      const plug = new THREE.Group(), out = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1);
      plug.add(new THREE.Mesh(tube([[0, -0.008, 0], [0, 0.024, 0]], R * 1.35, { segments: 4 }), shell));
      plug.add(new THREE.Mesh(roundedBox(0.046, 0.054, 0.026, 0.006).translate(0, 0.046, 0), shell), new THREE.Mesh(roundedBox(0.032, 0.028, 0.014, 0.002).translate(0, 0.084, 0), gold));
      plug.position.copy(curve.getPointAt(end));
      const flat = Math.abs(out.y) < 0.6 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0.6, 0, 0.8), across = out.clone().cross(flat).normalize();
      plug.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, out, across.clone().cross(out)));
      return plug;
    };
    const held = new THREE.Group(), looks: Surface[] = [rubber(color), rubber(second)];
    root.add(held);
    const strand = (points: readonly (P | THREE.Vector3)[], look: Surface, ends: readonly (0 | 1)[]) => {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => (p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(...p))), false, 'centripetal');
      held.add(new THREE.Mesh(tube(curve, R, { segments: points.length * 12, sides: 12 }), look), ...ends.map((e) => plugAt(curve, e)));
    };
    const spread = chance.between(-0.03, 0.03);

    // Every loop gives a little more than the one below it.
    const change = (now: { pull: number }) => pile.children.forEach((loop, i) => {
      const k = now.pull * (0.4 + 0.2 * i);
      loop.scale.set(1 - 0.05 * k, 1 + 0.45 * k, 1 - 0.05 * k);
      loop.rotation.y = 0.05 * k * (i % 2 ? -1 : 1);
    });
    if (pull) change({ pull });
    if (!inFists) {
      // By itself each cord comes out of the pile on both sides, and its plugs lie flat.
      const lie = (side: 1 | -1, look: Surface, far: number) => strand([
        [side * 0.33 + spread, R, far], [side * 0.26 + spread, R, far - 0.01], [side * 0.16, R + 0.018, far * 0.6], [side * 0.05, R + 0.062, far * 0.2], [-side * 0.06, R + 0.062, -far * 0.3], [-side * 0.17, R + 0.016, -far * 0.7], [-side * 0.25, R, -far], [-side * 0.31, R, -far * 0.9],
      ], look, [0, 1]);
      if (state === 'straight') strand([[-0.30, R, 0.02], [-0.22, R, 0.03], [-0.08, R, -0.02], [0.08, R, 0.02], [0.22, R, -0.03], [0.30, R, -0.02]], looks[0]!, [0, 1]);
      else { lie(-1, looks[0]!, 0.13); lie(1, looks[1]!, 0.10); }
      return { root, change };
    }

    return {
      root, change,
      follow({ L, R: right }: { L: HandAt; R: HandAt }) {
        held.traverse((n) => (n as THREE.Mesh).geometry?.dispose());
        held.clear();
        const by = (h: HandAt, along: number, x = 0, y = 0, z = 0) => h.at.clone().addScaledVector(h.along, along).add(new THREE.Vector3(x, y, z));
        if (state === 'straight') {
          // Along the line between the fists, with a slack that shows it is soft.
          const middle = L.at.clone().lerp(right.at, 0.5).setY(Math.min(L.at.y, right.at.y) - 0.10);
          strand([by(right, 0.13, -0.05, 0.03), by(right, 0.06), right.at, by(right, -0.05), middle, by(L, -0.05), L.at, by(L, 0.06), by(L, 0.13, 0.05, 0.03)], looks[0]!, [0, 1]);
          return;
        }
        // From a loose end on the table, through the pile, up through the fist, and out above the thumb.
        const rise = (h: HandAt, side: 1 | -1, look: Surface, tall: number, x: number) => strand([
          [side * 0.33 + spread, R, 0.13], [side * 0.26 + spread, R, 0.12], [side * 0.17, R + 0.030, 0.085], [side * 0.06, R + 0.062, 0.045], [-side * 0.05, R + 0.070, 0.005],
          new THREE.Vector3(-side * 0.02, R + 0.075, -0.05).lerp(h.at, 0.22), by(h, -0.075), by(h, -0.030), h.at, by(h, 0.050), by(h, tall * 0.6, x * 0.35), by(h, tall, x),
        ], look, [0, 1]);
        rise(right, -1, looks[0]!, state === 'free' ? 0.24 : 0.18, -0.06);
        rise(L, 1, looks[1]!, 0.12, 0.03);
      },
    };
  },
});
