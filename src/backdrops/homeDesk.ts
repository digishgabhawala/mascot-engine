import { asset } from '../assets/index.ts';
import { defineBackdrop, z } from '../engine/kit.ts';
import { mix } from '../assets/looks.ts';
import { PlaceSet, placeOptions } from './parts/set.ts';

const plant = asset('plant');
const desk = asset('desk');

/** Muted walls, warm and cool. No greens, because of his shirt. */
const WALLS = { cream: '#f6e8d2', blush: '#f4dad2', sand: '#edd9ba', sky: '#d6e5f1', lilac: '#e2ddf0', mist: '#e2e8ee' } as const;
/** What each wall turns towards when the light goes: plum for warm walls, blue for cool ones. */
const NIGHTS = { cream: '#5c4d78', blush: '#6b4a78', sand: '#5f4c70', sky: '#38568a', lilac: '#4b4f8c', mist: '#41587f' } as const;

/** Room at home: one window, a shelf, a low cupboard, a lamp and a rug. In the evening the lamp lights the wall behind Dev. */
export default defineBackdrop({
  id: 'homeDesk',
  options: z.strictObject({
    ...placeOptions,
    /** Default: left to the seed. */
    wall: z.enum(['cream', 'blush', 'sand', 'sky', 'lilac', 'mist']).optional(),
    /** Side of the window as seen in the picture. Default: where there is more room beside his head. */
    window: z.enum(['left', 'right', 'none']).optional(),
    /** Allow a small plant on the window sill. Turn it off when a prop stands right in front of the window. */
    sillPlant: z.boolean().default(true),
    cupboard: z.boolean().default(true),
    shelf: z.boolean().default(true),
  }),
  create({ light, foreground, without, wall, window: opening, sillPlant, cupboard, shelf }, { seed, view }) {
    const day = light === 'day', back = -1.9, name = wall ?? (['cream', 'blush', 'sky', 'lilac', 'sand'] as const)[Math.abs(seed) % 5]!, tone = WALLS[name], NIGHT = NIGHTS[name];
    const dusk = (color: string, amount = 0.70) => (day ? color : mix(color, NIGHT, amount));
    const base = dusk(tone), ink = day ? mix(tone, '#6b5a55', 0.55) : mix(NIGHT, '#1a1c3c', 0.42);
    const set = new PlaceSet(view, seed, { towards: base, amount: day ? 0.42 : 0.56, ink, line: 0.0055 }, 'home'), { chance } = set;
    const head = view.head(back), f = view.frame(back), wide = f.right - f.left, tall = f.top - f.bottom;
    const trim = dusk(mix(tone, '#ffffff', 0.55), 0.62), floor = dusk('#ddb98f', 0.66), plank = dusk('#d0a97d', 0.68);

    set.floor(floor, back);
    for (let i = 0; i < 9; i++) { // floor boards
      const m = set.box(30, 0.010, plank, [0, 0.0006, back + 0.18 + i * 0.36]);
      m.rotation.x = -Math.PI / 2;
    }
    set.oval(1.02, 0.60, dusk(mix(tone, '#c98f7c', 0.42), 0.55), [0, 0.02], 0.0012);
    set.oval(0.90, 0.50, dusk(mix(tone, '#c98f7c', 0.20), 0.55), [0, 0.02], 0.0016);
    set.box(14, 4, base, [0, 2, back]);
    // Two soft rings of light on the wall, around his head: the quietest and brightest part of the picture.
    set.disc(head.r * 2.55, day ? mix(base, '#ffffff', 0.28) : mix(base, '#d98ba4', 0.42), [head.x, head.y + head.r * 0.1, back + 0.002]);
    set.disc(head.r * 1.75, day ? mix(base, '#ffffff', 0.52) : mix(base, '#f3a98f', 0.72), [head.x, head.y + head.r * 0.1, back + 0.004]);
    set.box(14, 0.085, trim, [0, 0.0425, back + 0.012]);

    // The window goes where there is room for all of it; otherwise it runs well out of the picture.
    const side = opening === 'left' ? -1 : opening === 'right' ? 1 : set.roomy, outer = side > 0 ? f.right : f.left;
    const from = head.x + side * head.r * 1.5, room = Math.abs(outer - from);
    const wall1 = back + 0.016;
    if (opening !== 'none' && room > 0.3) {
      const w = Math.min(0.92, Math.max(0.62, room - 0.10 * wide)), cut = room < 0.62 + 0.05 * wide;
      const x = cut ? outer - side * (room * 0.92 - w / 2) : from + side * (room - 0.02 * wide) / 2, low = Math.max(0.72, head.y - 0.42), h = Math.max(0.75, Math.min(1.05, f.top - low + 0.25)), y = low + h / 2;
      const glass = back + 0.020;
      set.box(w + 0.13, h + 0.13, trim, [x, y, wall1], 0.012);
      set.box(w, h, day ? '#cfe6f5' : '#3a4075', [x, y, glass]);
      set.box(w, h * 0.42, day ? '#e3f1f9' : '#4b4c86', [x, low + h * 0.21, glass + 0.001]);
      const clip = (cx: number, cw: number): [number, number] => { const a = Math.max(x - w / 2, cx - cw / 2), b = Math.min(x + w / 2, cx + cw / 2); return [(a + b) / 2, Math.max(0.001, b - a)]; };
      if (day) {
        for (const [dx, dy, cw] of [[-0.12, 0.70, 0.42], [0.18, 0.52, 0.34]] as const) { const [cx, w2] = clip(x + dx * w, cw); set.box(w2, 0.085, '#f8fcff', [cx, low + h * dy, glass + 0.002], 0.042); }
      } else {
        // The moon stays clear of the bars and of the edges of the picture.
        const mx = x + (cut && side > 0 ? -1 : 1) * w * 0.23, my = Math.min(low + h * 0.81, f.top - 0.17), high = my > low + h * 0.62 + 0.11 ? my : low + h * 0.62 - 0.12;
        set.disc(0.085, '#ffe9bd', [mx, high, glass + 0.002]);
        set.disc(0.072, '#3a4075', [mx + 0.036, high + 0.018, glass + 0.003]);
        for (const [dx, dy] of [[-0.32, 0.88], [-0.12, 0.74], [-0.38, 0.52], [0.40, 0.92]] as const) set.disc(0.0085, '#e9e4ff', [x + dx * w, low + h * dy, glass + 0.002]);
      }
      // Roofs of the houses across the street.
      const roof = day ? '#b9cfe0' : '#2d3263', house = day ? '#c9dbe8' : '#343a6c';
      for (const [dx, hw, hh] of [[-0.30, 0.40, 0.27], [0.24, 0.52, 0.20]] as const) {
        const [cx, w2] = clip(x + dx * w, hw * w), top = low + h * hh;
        set.box(w2, h * hh, house, [cx, low + (h * hh) / 2, glass + 0.004]);
        set.poly([[cx - w2 / 2, top], [cx + w2 / 2, top], [cx + w2 * 0.22, top + 0.10], [cx - w2 * 0.22, top + 0.10]], roof, glass + 0.005);
        if (hh > 0.24) set.box(0.05, 0.065, day ? '#dcebf5' : '#ffd98a', [cx - 0.05, top - 0.09, glass + 0.006]).userData.lit = true;
      }
      const barZ = back + 0.030;
      set.box(0.034, h, trim, [x, y, barZ]);
      set.box(w, 0.034, trim, [x, low + h * 0.62, barZ]);
      if (day) set.poly([[x - w * 0.42, low], [x - w * 0.24, low], [x + w * 0.12, low + h], [x - w * 0.06, low + h]], '#ffffff', back + 0.026, 0.28);
      set.box(w + 0.24, 0.05, trim, [x, low - 0.075, back + 0.05], 0.01);
      set.box(w + 0.20, 0.016, dusk(mix(tone, '#8a6f60', 0.35)), [x, low - 0.108, back + 0.045]);
      if (chance.next() < 0.75 && sillPlant) set.piece('sill plant', () => set.prop(plant, { kind: 'small', height: 0.27, pot: chance.pick(['terracotta', 'blue', 'cream']) }, [x + side * w * chance.between(0.12, 0.28), back + 0.12], { on: low - 0.05 }));
    }

    // Shelf with books on the other side of his head.
    const other = -side as 1 | -1, edge = other > 0 ? f.right : f.left, start = head.x + other * head.r * 1.62, space = Math.abs(edge - start);
    const wood = dusk('#c99a6b', 0.58), books = [['#d9745c', '#c9604a'], ['#5d8fc4', '#4a79ac'], ['#e8b85a', '#d3a144'], ['#8f7fc4', '#7a6aae'], ['#f0e6d8', '#dccfbd']].map((p) => p.map((c) => mix(c, base, day ? 0.34 : 0.56)));
    const w = Math.min(0.85, space - 0.06 * wide);
    if (shelf && w > 0.34) set.piece('shelf', () => {
      const x = start + other * w / 2, y = Math.min(head.y + head.r * 0.55, f.top - tall * 0.24), zed = back + 0.03;
      let bx = x - other * w * 0.44;
      const end = x + other * w * 0.40, order = chance.shuffle([0, 1, 2, 3, 4, 0, 1, 2]);
      for (const [i, b] of order.entries()) {
        const thick = chance.between(0.040, 0.062), high = chance.between(0.165, 0.235);
        if (Math.abs(end - bx) < thick + 0.02 || (bx - end) * other > 0) break;
        const lean = i === 4 ? other * 14 : 0, m = set.box(thick, high, books[b]![0]!, [bx + other * thick / 2 + (lean ? other * 0.022 : 0), y + 0.018 + high / 2, zed + 0.001 * i], 0.005);
        m.rotation.z = (lean * Math.PI) / 180;
        if (!lean) set.box(thick * 0.5, 0.012, mix(books[b]![0]!, '#ffffff', 0.45), [bx + other * thick / 2, y + 0.018 + high * 0.74, zed + 0.012]);
        bx += other * (thick + 0.004);
        if (lean) break;
      }
      set.box(w, 0.036, wood, [x, y, zed + 0.02], 0.006);
      for (const s of [-0.34, 0.34]) set.poly([[x + s * w - 0.016, y - 0.018], [x + s * w + 0.016, y - 0.018], [x + s * w, y - 0.10]], mix(wood, ink, 0.35), zed + 0.01);
      // A framed picture of plain shapes, below the shelf when it can be seen there.
      const py = y - 0.40;
      if (space > 0.5 && !cupboard) set.piece('picture', () => {
        set.box(0.30, 0.36, wood, [x, py, zed], 0.006);
        set.box(0.25, 0.31, dusk('#fbf6ee', 0.5), [x, py, zed + 0.002]);
        set.disc(0.055, mix('#e88a6a', base, 0.4), [x + 0.035, py + 0.05, zed + 0.004]);
        set.poly([[x - 0.125, py - 0.155], [x + 0.125, py - 0.155], [x + 0.125, py - 0.02], [x + 0.02, py - 0.07], [x - 0.06, py - 0.005], [x - 0.125, py - 0.06]], mix('#6f9ac6', base, 0.4), zed + 0.006);
      });
    });

    // Low cupboard under the window, with a lamp that has a bent arm.
    if (cupboard) set.piece('cupboard', () => {
      const zed = back + 0.32, x = Math.max(0.92, Math.abs(set.across(side > 0 ? 0.84 : 0.16, zed))) * side, h = 0.46;
      set.prop(desk, { height: h, width: 1.15, depth: 0.42, wood: 'oak', legs: 'drawers' }, [x, zed]);
      const lx = side * (Math.abs(set.across(side > 0 ? 1 : 0, zed)) - 0.24), metal = mix(day ? '#e07a5f' : '#d9725a', base, day ? 0.30 : 0.36), zl = zed + 0.02;
      set.box(0.17, 0.022, metal, [lx, h + 0.012, zl], 0.01);
      const limb = (x0: number, y0: number, x1: number, y1: number) => { const long = Math.hypot(x1 - x0, y1 - y0), m = set.box(long + 0.016, 0.016, metal, [(x0 + x1) / 2, (y0 + y1) / 2, zl - 0.002], 0.008); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); };
      // Low enough to stay under the window sill.
      limb(lx, h + 0.02, lx + side * 0.09, h + 0.17);
      limb(lx + side * 0.09, h + 0.17, lx - side * 0.07, h + 0.28);
      const hx = lx - side * 0.09, hy = h + 0.27, shade = set.poly([[-0.035, 0.05], [0.035, 0.05], [0.085, -0.055], [-0.085, -0.055]], metal, 0);
      shade.position.set(hx, hy, zl + 0.004);
      shade.rotation.z = (side * -16 * Math.PI) / 180;
      if (!day) {
        set.poly([[hx - 0.09, hy - 0.05], [hx + 0.08, hy - 0.05], [hx + 0.24, h + 0.01], [hx - 0.26, h + 0.01]], '#ffd48c', zl + 0.002, 0.34);
        const bulb = set.disc(0.03, '#fff1c9', [hx - side * 0.012, hy - 0.052, zl + 0.003]);
        bulb.scale.y = 0.6;
      }
      // Red toolbox beside it.
      const tx = lx - side * 0.37, clear = Math.abs(tx - view.head(zed).x) > 0.13 + 0.50, red = mix('#d9584a', base, day ? 0.32 : 0.50), deep = mix('#b2433a', base, day ? 0.32 : 0.50);
      if (clear) {
      set.box(0.10, 0.045, deep, [tx, h + 0.150, zl - 0.004], 0.015);
      set.box(0.062, 0.024, base, [tx, h + 0.146, zl - 0.003], 0.008);
      set.box(0.25, 0.115, red, [tx, h + 0.0585, zl - 0.002], 0.012);
      set.box(0.25, 0.014, deep, [tx, h + 0.078, zl - 0.001]);
      for (const s of [-0.06, 0.06]) set.box(0.024, 0.032, mix('#f0e6d8', base, 0.3), [tx + s, h + 0.078, zl]);
      }
    });
    if (foreground !== 'none') set.leaves(foreground, day ? ['#86a9a0', '#9dbcb0', '#719489'] : ['#383c68', '#464b79', '#2f335a']);
    set.leaveOut(without);
    return { root: set.root, background: base, groundShadow: day ? mix(tone, '#7a5648', 0.55) : mix(NIGHT, '#1a1c3c', 0.25) };
  },
});
