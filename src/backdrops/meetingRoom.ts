import * as THREE from 'three';
import { asset } from '../assets/index.ts';
import { defineBackdrop, surface, z } from '../engine/kit.ts';
import { mix } from '../assets/looks.ts';
import { extrude, lathe } from '../shapes/index.ts';
import { PlaceSet, placeOptions, quiet } from './parts/set.ts';

const plant = asset('plant');
const chair = asset('chair');
const mug = asset('mug');
const book = asset('book');

interface Tone { wall: string; panel: string; glow: string; low: string; floor: string; rug: string; frame: string; glass: readonly [string, string, string]; wood: string; ink: string; leaves: readonly [string, string, string] }
const DAY: Record<'clay' | 'sand' | 'mist' | 'lilac', Tone> = {
  clay: { wall: '#eccfbd', panel: '#f6e2d4', glow: '#fdf2e8', low: '#dcb29b', floor: '#cfa98f', rug: '#dcbba4', frame: '#a97e6a', glass: ['#dfe9ee', '#cddde6', '#f0f5f7'], wood: '#c08a62', ink: '#a07a68', leaves: ['#86a9a0', '#9dbcb0', '#719489'] },
  sand: { wall: '#ecdcbb', panel: '#f5ead0', glow: '#fdf7e6', low: '#d9c092', floor: '#c9b08a', rug: '#d9c4a0', frame: '#a28a62', glass: ['#dbe8ee', '#c8dbe6', '#eef5f8'], wood: '#bb8d5a', ink: '#9b8664', leaves: ['#86a9a0', '#9dbcb0', '#719489'] },
  mist: { wall: '#cfdbe6', panel: '#dfe8f0', glow: '#f2f7fa', low: '#afc1d1', floor: '#a9b8c8', rug: '#bdcad7', frame: '#7f93a8', glass: ['#e2eef4', '#d2e2ec', '#f3f9fb'], wood: '#b88d66', ink: '#7c8fa3', leaves: ['#7fa8a6', '#96bab4', '#6b9596'] },
  lilac: { wall: '#d8d1ea', panel: '#e6e1f3', glow: '#f6f3fb', low: '#bab0d6', floor: '#b0a7ca', rug: '#c3bbd9', frame: '#8b80ad', glass: ['#e2ecf4', '#d1e0ec', '#f3f8fb'], wood: '#b98c6c', ink: '#867ca6', leaves: ['#7fa8a6', '#96bab4', '#6b9596'] },
};
const EVENING: typeof DAY = {
  clay: { wall: '#694a6e', panel: '#7d5a7c', glow: '#ae809a', low: '#523860', floor: '#543c60', rug: '#66496f', frame: '#40305a', glass: ['#3c3f72', '#4a4c80', '#5a5a8e'], wood: '#8a5f68', ink: '#3b2b52', leaves: ['#3c3460', '#4b4170', '#322a54'] },
  sand: { wall: '#5f4f74', panel: '#726083', glow: '#a48da6', low: '#4a3c62', floor: '#4e4164', rug: '#605073', frame: '#3b3158', glass: ['#38416f', '#46507e', '#57608d'], wood: '#8a6668', ink: '#362c50', leaves: ['#3b355f', '#4a436f', '#312b53'] },
  mist: { wall: '#425681', panel: '#546991', glow: '#8099c0', low: '#334469', floor: '#36486e', rug: '#45587f', frame: '#28375c', glass: ['#2f3d6b', '#3d4c7b', '#4e5d8b'], wood: '#75637c', ink: '#263456', leaves: ['#2f3d64', '#3d4c74', '#273357'] },
  lilac: { wall: '#504d88', panel: '#625f9a', glow: '#918ec8', low: '#3e3b70', floor: '#413f72', rug: '#524f84', frame: '#312f60', glass: ['#353a72', '#434881', '#555a91'], wood: '#7b6382', ink: '#2e2c59', leaves: ['#36356a', '#44437a', '#2d2c5b'] },
};
const SEATS = { clay: ['blue', 'slate'], sand: ['coral', 'blue'], mist: ['coral', 'yellow'], lilac: ['yellow', 'coral'] } as const;

/** Meeting room after everyone has left: an oval table with empty chairs, hanging lamps, a wall screen and a glass wall. In the evening the lamps light the table. */
export default defineBackdrop({
  id: 'meetingRoom',
  options: z.strictObject({
    ...placeOptions,
    /** Default: left to the seed. */
    wall: z.enum(['clay', 'sand', 'mist', 'lilac']).optional(),
    /** The screen on the wall, on the side with more room beside his head. */
    screen: z.boolean().default(true),
    /** Table and chairs behind him. Turn it off when the scene brings its own table. */
    table: z.boolean().default(true),
    lamps: z.boolean().default(true),
  }),
  create({ light, foreground, without, wall, screen, table, lamps }, { seed, view }) {
    const day = light === 'day', name = wall ?? (['mist', 'clay', 'lilac', 'sand'] as const)[Math.abs(seed) % 4]!, c = (day ? DAY : EVENING)[name];
    const back = -2.7, haze = { towards: c.wall, amount: day ? 0.44 : 0.56, ink: c.ink, line: 0.0055 }, set = new PlaceSet(view, seed, haze, 'meeting'), { chance } = set;
    const head = view.head(back), f = view.frame(back), wide = f.right - f.left, side = set.roomy, r = head.r, on = back + 0.02;

    set.floor(c.floor, back);
    set.oval(1.9, 0.95, c.rug, [0, -0.72]);
    set.box(16, 6, c.wall, [0, 2, back]);

    // Felt panels on the wall. The widest and lightest one hangs behind his head, and its edges stay clear of it.
    const half = r * 1.95, low = 0.50, high = 6, gap = 0.035;
    set.box(half * 2, high - low, c.panel, [head.x, (high + low) / 2, on], 0.05);
    set.disc(r * 1.62, c.glow, [head.x, head.y + r * 0.05, on + 0.002]);
    const next = half * 1.25, slab = (d: number, k: number) => head.x + d * (half + gap + next / 2 + k * (next + gap));
    for (const k of [0, 1, 2]) set.box(next, high - low, mix(c.wall, c.panel, k % 2 ? 0.55 : 0.30), [slab(side, k), (high + low) / 2, on], 0.05);
    set.box(16, 0.075, c.low, [0, 0.0375, on + 0.004]);

    // A glass wall to the corridor on the side with less room; it starts right beside the panel.
    const start = head.x - side * (half + 0.09), outer = side > 0 ? f.left : f.right, seen = (start - outer) * side, bar = 0.05;
    if (seen > 0.10 * wide) set.piece('glass wall', () => {
      const far = start - side * 6, mid = (start + far) / 2, pane = 0.80;
      set.box(6, 6, c.glass[0], [mid, 2.9, on + 0.006]);
      // The corridor behind it: its floor, a far door and a light strip.
      set.box(6, 0.40, mix(c.glass[1], c.floor, 0.35), [mid, 0.20, on + 0.008]);
      set.box(0.44, 1.32, c.glass[1], [start - side * 0.62, 0.40 + 0.66, on + 0.009], 0.01);
      set.disc(0.017, c.frame, [start - side * 0.47, 0.98, on + 0.010]);
      // A frosted band at the height of the chairs, and one broad gleam.
      set.box(6, 0.30, c.glass[2], [mid, 0.86, on + 0.012], 0, day ? 0.85 : 0.5);
      set.poly([[start - side * 0.16, 0], [start - side * 0.36, 0], [start - side * 1.04, 3.2], [start - side * 0.84, 3.2]], '#ffffff', on + 0.013, day ? 0.34 : 0.08);
      for (let k = 0; k < 5; k++) set.box(bar, 6, c.frame, [start - side * k * pane, 3, on + 0.016]).name = 'strong';
      set.box(6, 0.06, c.frame, [mid, 0.05, on + 0.017]);
    });

    // Where the lamps hang, so that the screen can stay below them.
    const zed = -1.42, lz = zed, fr = view.frame(lz), hd = view.head(lz), lampR = 0.20, lampY = Math.min(fr.top - 0.24, hd.y + hd.r * 0.85);
    const under = lamps ? f.top - ((fr.top - lampY + 0.04) / (fr.top - fr.bottom)) * (f.top - f.bottom) - 0.05 : f.top - 0.16;

    // The wall screen: big, pale and nearly empty, so it reads as a screen and says nothing.
    const from = head.x + side * (half + gap), edge = side > 0 ? f.right : f.left, room = (edge - from) * side;
    if (screen && room > 0.34) set.piece('screen', () => {
      const w = Math.max(0.78, Math.min(1.12, room - 0.10)), h = w * 0.58, x = from + side * (w / 2 + (room > w + 0.12 ? (room - w) / 2 : 0.08)), y = Math.min(head.y + r * 0.10, under - h / 2 - 0.025), s = on + 0.02;
      const glass = day ? mix(c.glass[2], '#ffffff', 0.4) : mix(c.glass[2], '#c9d4ff', 0.34), soft = day ? mix(c.wall, c.frame, 0.35) : mix(glass, c.wall, 0.55), bright = mix(day ? '#e8947a' : '#efb08c', glass, 0.25);
      set.box(w + 0.05, h + 0.05, mix(c.frame, c.ink, 0.5), [x, y, s], 0.024).name = 'strong';
      set.box(w, h, glass, [x, y, s + 0.004], 0.010);
      const bars = [0.30, 0.46, 0.40, 0.62], bw = w * 0.085;
      bars.forEach((b, i) => set.box(bw, h * b, i === 3 ? bright : soft, [x - w * 0.30 + i * bw * 1.6, y - h * 0.34 + (h * b) / 2, s + 0.006], 0.008));
      set.box(w * 0.60, 0.010, soft, [x - w * 0.09, y - h * 0.36, s + 0.006], 0.005);
      const ring = w * 0.105, rx = x + w * 0.31;
      set.disc(ring, soft, [rx, y + h * 0.03, s + 0.006]);
      const slice = new THREE.Shape().moveTo(0, 0).lineTo(0, ring).absarc(0, 0, ring, Math.PI / 2, -Math.PI * 0.22, true).lineTo(0, 0);
      set.shape(slice as THREE.Shape, bright, [rx, y + h * 0.03, s + 0.008]);
      set.disc(ring * 0.52, glass, [rx, y + h * 0.03, s + 0.010]);
      if (!day) set.poly([[x - w / 2, y - h / 2 - 0.03], [x + w / 2, y - h / 2 - 0.03], [x + w * 0.72, 0.55], [x - w * 0.72, 0.55]], glass, on + 0.003, 0.10);
    });

    // The table stands a good step behind him and reaches further out on the free side.
    const tx = side * 0.30, th = 0.61, tw = 1.12, td = 0.46;
    if (table) set.piece('table', () => {
      const made = new THREE.Group(), wood = surface({ color: c.wood, region: 'table', shadowAt: 0.1, outline: 0.01, edge: 0.006 }), top = surface({ color: mix(c.wood, '#ffffff', day ? 0.22 : 0.10), region: 'table top', shadowAt: -1, edge: 0.006 }), foot = surface({ color: c.frame, region: 'table foot', outline: 0.01, edge: 0.006 });
      const oval = (rx: number, rz: number) => new THREE.Shape(Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * Math.PI * 2, q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.72; return new THREE.Vector2(rx * q(Math.cos(a)), rz * q(Math.sin(a))); }));
      made.add(new THREE.Mesh(extrude(oval(tw, td), 0.045, 0.004).rotateX(-Math.PI / 2).translate(0, th - 0.0225, 0), wood));
      made.add(new THREE.Mesh(new THREE.ShapeGeometry(oval(tw - 0.012, td - 0.012), 24).rotateX(-Math.PI / 2).translate(0, th + 0.0004, 0), top));
      for (const s of [-1, 1]) made.add(new THREE.Mesh(lathe([[0, 0], [0.20, 0], [0.20, 0.018], [0.075, 0.045], [0.042, 0.12], [0.042, th - 0.10], [0.09, th - 0.045]]).translate(s * 0.56, 0, 0), foot));
      const place = new THREE.Group();
      place.add(quiet(made, haze));
      place.position.set(tx, 0, zed);
      set.root.add(place);
      const shade = set.disc(1, mix(c.rug, c.ink, 0.28), [tx, 0.0016, zed + 0.03]);
      shade.rotation.x = -Math.PI / 2;
      shade.scale.set(tw * 0.98, td * 0.92, 1);

      // Chairs: a row behind the table, and one in front that somebody pushed back.
      const [near, other] = SEATS[name];
      for (const [i, x] of [-0.78, 0, 0.78].entries()) set.prop(chair, { color: i === 1 ? other : near }, [tx + x, zed - 0.56], { turn: chance.between(-9, 9), more: 0.10 });
      set.prop(chair, { color: near }, [tx + side * 0.92, zed + 0.60], { turn: side * chance.between(-138, -122), more: 0.06 });
      // What was left behind on it.
      set.prop(mug, { color: 'cream' }, [tx + side * 0.50, zed + 0.12], { on: th, turn: 30 });
      set.prop(book, { state: 'closed', color: 'blue' }, [tx + side * 0.84, zed + 0.02], { on: th, turn: side * 24 });
    });

    // Two lamps over the table, left out where they would come near his head or be cut by the edge of the picture.
    if (lamps) {
      const metal = mix(day ? '#d9785e' : '#c9705f', c.wall, day ? 0.42 : 0.30), y = lampY;
      for (const s of [-1, 1]) {
        const min = hd.r * 1.38 + lampR, out = ((s > 0 ? fr.right : fr.left) - hd.x) * s;
        if (out < min + lampR + 0.06) continue;
        set.piece(s < 0 ? 'left lamp' : 'right lamp', () => {
        const x = hd.x + s * Math.min(Math.max(min, out * 0.64), out - lampR - 0.06);
        if (!day) set.poly([[x - lampR * 0.80, y - 0.02], [x + lampR * 0.80, y - 0.02], [x + lampR * 1.9, th], [x - lampR * 1.9, th]], '#ffcf8a', lz - 0.02, 0.13);
        set.box(0.012, 4, c.frame, [x, y + 0.14 + 2, lz]);
        set.box(0.052, 0.05, c.frame, [x, y + 0.150, lz + 0.001], 0.012);
        const dome: [number, number][] = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI; return [lampR * Math.cos(a), 0.145 * Math.sin(a) ** 0.85]; });
        const shell = set.poly(dome, metal, lz + 0.002);
        shell.position.set(x, y, lz + 0.002);
        shell.name = 'strong';
        // One soft light shape on the upper left of the dome, and the bright rim below.
        const shine: [number, number][] = [[-0.150, 0.050], [-0.135, 0.078], [-0.100, 0.108], [-0.070, 0.121], [-0.090, 0.098], [-0.118, 0.066], [-0.132, 0.042]];
        set.poly(shine, mix(metal, '#ffffff', 0.40), 0).position.set(x, y, lz + 0.004);
        const rim = set.disc(1, day ? mix(metal, '#ffffff', 0.62) : '#ffe7b4', [x, y, lz + 0.006]);
        rim.scale.set(lampR * 0.93, 0.024, 1);
        });
      }
    }
    // A tall plant in front of the glass. Without glass it would stand among the chairs.
    if (seen > 0.10 * wide) set.piece('plant', () => set.prop(plant, { kind: 'leafy', height: 1.0, pot: chance.pick(['cream', 'yellow', 'slate']) }, [set.across(side > 0 ? 0.05 : 0.95, -2.2), -2.2]));
    if (foreground !== 'none') set.leaves(foreground, c.leaves);
    set.leaveOut(without);
    return { root: set.root, background: c.wall, groundShadow: day ? mix(c.floor, '#4a3a48', 0.34) : mix(c.floor, '#14162f', 0.45) };
  },
});
