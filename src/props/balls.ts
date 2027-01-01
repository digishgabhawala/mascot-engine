import * as THREE from 'three';
import { defineProp, z, type HandAt, type Side } from '../engine/kit.ts';
import { ACCENT } from '../drawings/index.ts';
import { SurfaceProjector } from '../shapes/index.ts';
import { band, group, lit, mesh, put, sickle, swash, tint, type P3 } from '../assets/finish.ts';
import { ROUND, ballAt, handAt, scoop } from '../assets/juggling.ts';
import { TONE, footShadow, marker, mix, solidOf, type Tone } from '../assets/looks.ts';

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
    /** `juggled` needs a pose with both palms up, 0.7 to 0.85 m apart to clear his head. In a moving scene the move `juggle` swings his arms with the balls. */
    state: z.enum(['resting', 'juggled']).default('resting'),
    count: z.number().int().min(1).max(5).default(3),
    /** Where they are on their way, in rounds: each ball has been in both hands after 1. */
    round: z.number().default(0),
    /** Highest point above the hands. */
    height: z.number().min(0.25).max(1).default(0.62),
    /** One throw goes wrong: 0 = fine, 1 = that ball is far out of reach. */
    slip: z.number().min(0).max(1).default(0),
    /** How far his hands go with them, 1 = the whole scoop. The move `juggle` sets it. */
    swing: z.number().min(0).max(1.5).default(0),
    size: z.number().min(0.07).max(0.16).default(0.10),
  }),
  moving: ['round', 'slip', 'swing'],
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

    const still = (x: number): HandAt => ({ at: new THREE.Vector3(x, 0.02, 0), along: new THREE.Vector3(0, 0, 1), fingers: new THREE.Vector3(Math.sign(x), 0, 0), palm: new THREE.Vector3(0, 1, 0) });
    const hands: Record<Side, HandAt> = { L: still(0.24), R: still(-0.24) }, now = { round, slip, swing: 0 }, up = new THREE.Vector3(0, r + 0.004, 0);
    /** From the middle of the hand to the middle of a ball that lies in it: on the palm, not on the fingers. */
    const lies = ({ palm, fingers }: HandAt) => palm.clone().multiplyScalar(r + 0.004).addScaledVector(fingers, -0.020);
    const place = (): void => {
      // Which way is out and which is ahead, seen from the middle between his hands.
      const left = hands.L.at.clone().sub(hands.R.at).setY(0).normalize(), ahead = left.clone().cross(new THREE.Vector3(0, 1, 0));
      /** Where a hand is on its scoop: 0 = catching, 1 = letting go. */
      const spot = (side: Side, phase: number): THREE.Vector3 => {
        const [x, y, z] = scoop(phase, side), [x0, y0, z0] = scoop(handAt(now.round, side, count), side), k = now.swing;
        return hands[side].at.clone().addScaledVector(left, (x - x0) * k).addScaledVector(ahead, (z - z0) * k).add(new THREE.Vector3(0, (y - y0) * k, 0));
      };
      balls.forEach(({ g, turning }, i) => {
        const { from, flies, share: t } = ballAt(now.round, i, count), to = from === 'L' ? 'R' : 'L';
        if (!flies) g.position.copy(hands[from].at).add(lies(hands[from])); // it goes where the hand goes
        else {
          const a = spot(from, 1), b = spot(to, 0), across = b.clone().sub(a), wrong = i === 0 ? now.slip : 0;
          // Straight up beside his head, over it, and straight down on the other side, so no ball crosses his face.
          const u = Math.max(0, Math.min(1, (t - 0.18) / 0.64)), over = u * u * (3 - 2 * u), near = (1 - t) ** 3, far = t ** 3;
          g.position.copy(a).addScaledVector(across, over).setY(THREE.MathUtils.lerp(a.y, b.y, t) + height * 4 * t * (1 - t) - wrong * 0.12 * t);
          g.position.addScaledVector(across.setY(0).normalize(), wrong * 0.30 * t).addScaledVector(ahead, wrong * 0.05 * t);
          g.position.addScaledVector(lies(hands[from]), near).addScaledVector(lies(hands[to]), far).addScaledVector(up, 1 - near - far);
        }
        // It turns in the air and lies still in the hand.
        const turns = (from === 'L' ? 1 : 0) + (flies ? t : 0);
        turning.rotation.set((turns + i * 0.3) * Math.PI * 2, i * 1.1, i * 0.42 * Math.PI);
      });
    };
    place();
    return {
      root,
      change(next: { round: number; slip: number; swing: number }) { Object.assign(now, { round: next.round, slip: next.slip, swing: next.swing }); place(); },
      follow({ L, R }: Record<Side, HandAt>) { hands.L = L; hands.R = R; place(); },
      // Unless the move `juggle` drives them, they go round by themselves, over hands that hold still.
      live(clock) { if (now.swing > 0) return; const from = now.round; now.round = from + clock.rounds(ROUND); place(); now.round = from; },
    };
  },
});
