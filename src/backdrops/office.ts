import * as THREE from 'three';
import { asset } from '../assets/index.ts';
import { defineBackdrop, z } from '../engine/kit.ts';
import { PlaceSet, placeOptions } from './parts/set.ts';

const whiteboard = asset('whiteboard');
const plant = asset('plant');
const chair = asset('chair');
const desk = asset('desk');
const monitor = asset('monitor');

const DAY = {
  sky: ['#cfe6f6', '#dceefa', '#ebf5fb'], cloud: '#f7fbfe', far: '#bfd8ea', near: '#a9c8df', lit: '#c4dcec',
  frame: '#9db2c7', wall: '#e4ebf2', low: '#d3dde8', skirting: '#b5c4d4', floor: '#c5d0dc', light: '#d1dae4', shadow: '#9dacbe',
  haze: { towards: '#dde8f1', amount: 0.42, ink: '#7f93aa', line: 0.0055 }, leaves: ['#7fa8a6', '#96bab4', '#6b9596'],
};
const EVENING: typeof DAY = {
  sky: ['#6d6aa6', '#a582ae', '#e0a596'], cloud: '#b893b2', far: '#7d6c9f', near: '#5c5a8e', lit: '#ffdc93',
  frame: '#474a78', wall: '#6d6f9f', low: '#5d6092', skirting: '#4b4e7c', floor: '#565984', light: '#686b98', shadow: '#40436b',
  haze: { towards: '#6b6d9c', amount: 0.56, ink: '#3d3f69', line: 0.0055 }, leaves: ['#3e4a72', '#4d5b83', '#343d63'],
};

/** Open office: a glass front with a plain skyline, and one or two pieces of furniture well behind Dev. */
export default defineBackdrop({
  id: 'office',
  options: z.strictObject({
    ...placeOptions,
    /** What stands behind him, on the side with more room. Default: left to the seed. */
    middle: z.enum(['desk', 'whiteboard', 'cabinet', 'none']).optional(),
    /** The solid wall beside the glass carries a clock. */
    clock: z.boolean().default(true),
    /** Where something hangs on the wall: that side of his head is wall, not glass. */
    solid: z.enum(['left', 'right', 'all']).optional(),
  }),
  create({ light, foreground, without, middle, clock, solid }, { seed, view }) {
    const c = light === 'day' ? DAY : EVENING, set = new PlaceSet(view, seed, c.haze, 'office'), { chance } = set;
    const back = -2.6, head = view.head(back), f = view.frame(back), wide = f.right - f.left, side = set.roomy;
    set.floor(c.floor, back);
    set.oval(1.15, 0.62, c.light, [0, 0.05]);

    // Sky in three flat bands, the lightest low down behind his head.
    const beyond = back - 0.05;
    const high = Math.max(0.12, (f.top - head.y - head.r * 0.4) / 2);
    set.box(12, 5, c.sky[2]!, [0, 1, beyond]);
    set.box(12, 4, c.sky[1]!, [0, f.top - high * 1.25 + 2, beyond + 0.001]);
    set.box(12, 4, c.sky[0]!, [0, f.top - high * 0.5 + 2, beyond + 0.002]);
    for (const [sx, sy, s] of [[0.16, 0.10, 0.9], [0.84, 0.19, 0.7]] as const) {
      const x = set.across(sx, back) + chance.between(-0.08, 0.08), y = f.top - (f.top - f.bottom) * sy;
      for (const [dx, dy, w, h] of [[0, 0, 0.62, 0.11], [-0.06, 0.07, 0.34, 0.11]] as const) set.box(w * s, h * s, c.cloud, [x + dx * s, y + dy * s, beyond + 0.004], h * s / 2);
    }
    // Two rows of houses. Behind the head they stay low, so no roof line runs through his face.
    for (const [row, color] of [[0, c.far], [1, c.near]] as const) {
      let x = f.left - 0.6;
      while (x < f.right + 0.6) {
        const w = chance.between(0.20, 0.40), middleX = x + w / 2, close = Math.abs(middleX - head.x) < head.r + w / 2;
        const top = close ? head.y - head.r * (row ? 1.12 : 0.95) : (row ? chance.between(0.62, 0.98) : chance.between(0.95, 1.32));
        set.box(w + 0.004, top, color, [middleX, top / 2, beyond + 0.01 + row * 0.01]);
        if (row === 1) for (let wy = top - 0.10; wy > 0.45; wy -= 0.115) for (let wx = x + 0.055; wx < x + w - 0.04; wx += 0.085) {
          if (chance.next() < (light === 'day' ? 0.55 : 0.42)) set.box(0.036, 0.052, c.lit, [wx, wy, beyond + 0.024]);
        }
        x += w + (row ? chance.between(0, 0.05) : 0);
      }
    }

    // One pane is centred on his head; bars stand clear of it, and never close to the edge of the picture.
    const clear = head.r * 1.45, edge = 0.075 * wide;
    let half = clear, best = -1;
    for (let h = clear; h < clear + 0.55; h += 0.02) {
      const room = Math.min(...[-1, 1].map((s) => { const x = head.x + s * h; return Math.min(Math.abs(x - f.left), Math.abs(x - f.right)); }));
      if (room > Math.min(best, edge * 1.6)) { best = room; half = h; }
    }
    const bar = 0.055, sill = 0.42, frame = back + 0.02;
    for (let k = -4; k <= 4; k++) if (k !== 0) {
      const x = head.x + (k > 0 ? half + (k - 1) * half * 1.7 : -half + (k + 1) * half * 1.7);
      set.box(bar, 3, c.frame, [x, sill + 1.5, frame]).name = 'window bar';
    }
    // A broad soft gleam on the outer panes only.
    for (const s of [-1, 1]) {
      const x = head.x + s * (half + half * 0.75);
      set.poly([[x - 0.05, sill], [x + 0.16, sill], [x + 0.56, 2.6], [x + 0.35, 2.6]], '#ffffff', back + 0.012, light === 'day' ? 0.30 : 0.10);
    }
    set.box(14, sill, c.low, [0, sill / 2, frame + 0.004]);
    set.box(14, 0.05, c.frame, [0, sill, frame + 0.008]);
    set.box(14, 0.07, c.skirting, [0, 0.035, frame + 0.010]);

    // The solid wall stands on the side with less room, when it can be seen at all.
    const to = solid === 'left' ? -1 : solid === 'right' ? 1 : -side, wallX = solid === 'all' ? f.left - 1 : head.x + to * ((solid ? clear : half) + bar / 2), outer = to < 0 ? f.left : f.right, seen = Math.abs(outer - wallX), long = solid === 'all' ? 12 : 4;
    if (solid || seen > 0.16 * wide) {
      const middleX = solid === 'all' ? head.x : wallX + to * 2;
      set.piece('solid wall', () => set.box(long, 3.4, c.wall, [middleX, 1.7, frame + 0.012]));
      set.box(long, 0.07, c.skirting, [middleX, 0.035, frame + 0.016]);
      set.box(bar, 3.4, c.frame, [wallX, 1.7, frame + 0.018]);
      if (clock && !solid && seen > 0.40) set.piece('clock', () => {
        const x = wallX - side * seen * 0.52, y = Math.min(1.46, view.frame(back).top - 0.30), zed = frame + 0.02, r = 0.135;
        set.disc(r, c.frame, [x, y, zed]);
        set.disc(r - 0.022, light === 'day' ? '#f6f9fc' : '#cfc7dc', [x, y, zed + 0.004]);
        for (const [turn, long, thick] of [[chance.between(-70, -30), 0.055, 0.016], [chance.between(20, 60), 0.082, 0.012]] as const) {
          const hand = set.shape(new THREE.Shape([[-thick / 2, 0], [thick / 2, 0], [thick / 2, long], [-thick / 2, long]].map(([a, b]) => new THREE.Vector2(a, b))), c.frame, [x, y, zed + 0.008]);
          hand.rotation.z = (turn * Math.PI) / 180;
        }
      });
    }

    // Furniture well behind him, on the side with more room; a tall plant on the other.
    const far = -1.55, near = view.head(far), what = middle ?? chance.pick(['desk', 'cabinet', 'whiteboard'] as const);
    const at = (share: number, zed: number) => set.across(side > 0 ? share : 1 - share, zed);
    set.piece('furniture', () => {
    if (what === 'desk') {
      const x = Math.max(0.98, at(0.82, far) * side) * side;
      set.prop(desk, { height: 0.66, width: 1.15, wood: 'birch' }, [x, far]);
      set.prop(monitor, { design: chance.pick(['line', 'bars', 'nodes']), body: 'steel' }, [x + 0.12, far - 0.08], { on: 0.66, turn: -8 });
      set.piece('office chair', () => set.prop(chair, { color: 'slate' }, [x + side * 0.02, far + 0.55], { turn: 180 - side * 25 }));
    } else if (what === 'whiteboard') {
      set.prop(whiteboard, { design: chance.pick(['flow', 'nodes']), width: 1.2, height: 0.8, bottom: 0.72 }, [side * Math.max(side * at(0.80, far), side * near.x + near.r * 1.3 + 0.6), far], { turn: side * -10 });
    } else if (what === 'cabinet') {
      const x = at(0.80, far);
      set.prop(desk, { height: 0.58, width: 1.0, depth: 0.42, wood: 'pale', legs: 'drawers' }, [x, far]);
      set.prop(plant, { kind: 'small', height: 0.30, pot: 'blue' }, [x + 0.28, far], { on: 0.58 });
    }
    });
    set.piece('plant', () => set.prop(plant, { kind: chance.pick(['leafy', 'sword']), height: 1.12, pot: chance.pick(['cream', 'terracotta', 'blue']) }, [at(0.07, -1.9), -1.9]));
    if (foreground !== 'none') set.leaves(foreground, c.leaves as [string, string, string]);
    set.leaveOut(without);
    return { root: set.root, background: c.sky[1]!, groundShadow: c.shadow };
  },
});
