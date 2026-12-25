import * as THREE from 'three';
import { defineProp, wrap, z, type HandAt } from '../engine/kit.ts';
import { ACCENT } from '../drawings/index.ts';
import { SurfaceProjector } from '../shapes/index.ts';
import { band, group, lit, mesh, put, sickle, swash, tint, type P3 } from './parts/finish.ts';
import { TONE, footShadow, marker, mix, solidOf, type Tone } from './parts/looks.ts';

/** Juggling ball: four panels in two colours, sewn together, with the seam shown as short stitches. */
function sewn(r: number, tone: Tone, second: string, name: string): THREE.Group {
  const look = solidOf(tone, name, { outline: 0.0108, edge: 0.0055, shadowAt: 0.22 }), shape = new THREE.SphereGeometry(r, 56, 40), g = group(mesh(shape, look)), n = 40;
  const on = (u: number, v: number, k = 1): THREE.Vector3 => new THREE.Vector3(Math.cos(v) * Math.sin(u), Math.sin(v), Math.cos(v) * Math.cos(u)).multiplyScalar(r * k);
  // Two of the four panels, each a slice from pole to pole.
  for (const from of [0, Math.PI]) {
    const p: number[] = [], normal: number[] = [], index: number[] = [], m = 14;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const q = on(from + (j / m) * (Math.PI / 2), (i / n - 0.5) * Math.PI);
      p.push(...q.toArray());
      normal.push(...q.normalize().toArray());
      if (i && j) { const c = i * (m + 1) + j, b = c - m - 1; index.push(b - 1, b, c, b - 1, c, c - 1); }
    }
    const slice = new THREE.BufferGeometry();
    slice.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    slice.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    slice.setIndex(index);
    // This panel has its own shadow colour, so the light falls on both colours alike.
    g.add(mesh(slice, solidOf([second, mix(second, '#2a2140', 0.26)], name, { outline: 0.0108, edge: 0.0055, shadowAt: 0.22, layer: 1 })));
  }
  const seam = tint(look, mix(TONE[tone][1], '#241c2c', 0.55), 2);
  for (let k = 0; k < 4; k++) {
    const u = (k * Math.PI) / 2, line = Array.from({ length: n + 1 }, (_, i) => on(u, (i / n - 0.5) * Math.PI));
    g.add(band(line, line, (t) => 0.0030 * Math.sin(Math.PI * t) ** 0.3, seam));
    for (let i = 2; i < 13; i++) {
      const v = (i / 14 - 0.5) * Math.PI * 0.94, a = on(u - 0.0058 / (r * Math.max(0.35, Math.cos(v))), v - 0.03), b = on(u + 0.0058 / (r * Math.max(0.35, Math.cos(v))), v + 0.03), mid = a.clone().lerp(b, 0.5).setLength(r);
      g.add(band([a, mid, b], [a, mid, b], 0.0026, seam));
    }
  }
  return g;
}

/** Three balls. At rest they lie together on the ground; juggled, they go round between his hands, wherever those are. */
export default defineProp({
  id: 'balls',
  options: z.strictObject({
    /** `juggled` needs a pose with both palms up, 0.4 to 0.65 m apart. In a moving scene the balls keep going by themselves. */
    state: z.enum(['resting', 'juggled']).default('resting'),
    count: z.number().int().min(1).max(5).default(3),
    /** Where they are on their way, in rounds: each ball has been in both hands after 1. */
    round: z.number().default(0),
    /** Highest point above the hands. */
    height: z.number().min(0.25).max(1).default(0.62),
    /** One throw goes wrong: 0 = fine, 1 = that ball is far out of reach. */
    slip: z.number().min(0).max(1).default(0),
    size: z.number().min(0.07).max(0.16).default(0.10),
  }),
  moving: ['round', 'slip'],
  create({ state, count, round, height, slip, size }) {
    const root = new THREE.Group(), r = size / 2, tones: [Tone, string][] = [['coral', TONE.cream[0]], ['blue', ACCENT.yellow], ['yellow', ACCENT.coral], ['cream', ACCENT.teal], ['terracotta', TONE.cream[0]]];
    const balls = Array.from({ length: count }, (_, i) => {
      const turning = sewn(r, tones[i]![0], tones[i]![1], `ball ${i}`), host = (turning.children[0] as THREE.Mesh).material as ReturnType<typeof solidOf>, g = group(turning);
      // The light on a ball does not turn with it. It lies where the light comes from in most pictures: high, on the front.
      const ball = new SurfaceProjector(new THREE.SphereGeometry(r * 1.004, 48, 36), { facing: 12 });
      g.add(ball.shape(sickle(r * 0.62, 112, 172, r * 0.20), lit(host, 0.75, 3)), ball.shape(swash([[-r * 0.72, r * 0.02], [-r * 0.70, -r * 0.10]], r * 0.10), lit(host, 0.75, 3)));
      root.add(g);
      return { g, turning };
    });
    if (state === 'resting') {
      // Two side by side, one in front, one on top of them.
      const h = r * 0.99, places: P3[] = [[-r * 1.02, h, -r * 0.30], [r * 1.02, h, -r * 0.42], [r * 0.10, h, r * 1.36], [0.0, h + r * 1.60, r * 0.22], [-r * 2.5, h, r * 1.1]];
      const turns: P3[] = [[14, 24, 20], [-18, -38, -24], [10, 62, 34], [30, 10, -12], [0, 30, 60]];
      balls.forEach(({ g, turning }, i) => { g.position.set(...(count === 1 ? [0, h, 0] as P3 : places[i]!)); put(turning, [0, 0, 0], turns[i]!); });
      if (count === 1) root.add(footShadow([r * 0.92, r * 0.7], [r * 0.12, r * 0.05]));
      else for (const [i, { g }] of balls.entries()) if (i !== 3) root.add(footShadow([r * 0.92, r * 0.7], [g.position.x + r * 0.12, g.position.z + r * 0.05]));
      const ball = balls[count === 1 ? 0 : Math.min(3, count - 1)]!.g, hold = marker(ball, [0, 0, 0]);
      return { root, grip: hold, contacts: { ball: { at: marker(ball, [0, r, 0], [-90, 0]) } } };
    }

    const hands = { L: new THREE.Vector3(0.24, 0.02, 0), R: new THREE.Vector3(-0.24, 0.02, 0) }, now = { round, slip };
    // Of each half round, a ball lies in the hand for this share, and flies for the rest.
    const HELD = 0.36, lie = r + 0.012;
    const place = (): void => {
      balls.forEach(({ g, turning }, i) => {
        const at = wrap(now.round + i / count + 0.31, 1), half = at < 0.5 ? 0 : 1, u = wrap(at, 0.5) * 2, from = half ? hands.L : hands.R, to = half ? hands.R : hands.L, middle = (from.x + to.x) / 2, inner = 0.16;
        if (u < HELD) {
          // The hand carries it from where it was caught, outside, to where it leaves, further in.
          const t = u / HELD, x = Math.cos(Math.PI * t);
          g.position.copy(from).add(new THREE.Vector3((from.x - middle) * inner * x * 0.8, lie - 0.020 * Math.sin(Math.PI * t), 0));
        } else {
          const t = (u - HELD) / (1 - HELD), a = from.x - (from.x - middle) * inner * 0.8, b = to.x + (to.x - middle) * inner * 0.8, wrong = i === 0 ? now.slip : 0;
          // Up beside his head, across above it, and down on the other side, so no ball crosses his face.
          const over = t - 0.09 * Math.sin(2 * Math.PI * t);
          g.position.set(a + (b - a) * over + Math.sign(b - a) * wrong * 0.30 * t, THREE.MathUtils.lerp(from.y, to.y, t) + lie + height * 4 * t * (1 - t) - wrong * 0.12 * t, THREE.MathUtils.lerp(from.z, to.z, t) + 0.03 * Math.sin(Math.PI * t) + wrong * 0.05 * t);
        }
        turning.rotation.set((at * 2 + i * 0.3) * Math.PI * 2, i * 1.1, (at + i * 0.21) * Math.PI * 2);
      });
    };
    place();
    return {
      root,
      change(next: { round: number; slip: number }) { now.round = next.round; now.slip = next.slip; place(); },
      follow({ L, R }: { L: HandAt; R: HandAt }) { hands.L.copy(L.at); hands.R.copy(R.at); place(); },
      live(clock) { const still = now.round; now.round = still + clock.rounds(1.9); place(); now.round = still; },
    };
  },
});
