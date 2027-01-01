import { flow, type P2, type P3 } from '../assets/finish.ts';
import type { Shape, Side, SketchPart } from './words.ts';

// Where each part of a sketch goes, and what it looks like. Every part is a group whose origin is the point where it touches the other part,
// so whatever sits on it leans with it.

export type Json = Record<string, unknown>;
/** Places of it that lie above or below its foot, and how wide it is there. */
type Radius = (y: number) => number;
interface Body { parts: Json[]; radius?: Radius; /** Where its foot lies: some shapes grow from it, the others lie round their middle. */ foot: number; /** The end of a handle. */ crown?: number; /** An open vessel: how wide its mouth is inside, and a way to raise its floor. */ hollow?: { mouth: Radius; floor: number; fill: (y: number) => void } }
export interface Placed {
  part: SketchPart; shape: Shape; name: string; group: Json & { parts: Json[] };
  /** In its own group: its middle, and how long it is along x, y and z. */
  middle: P3; size: P3;
  /** How wide it is at a height above its foot, if it is round and upright. */
  radius?: Radius;
  body: Body;
  /** Which of its heights something on its front covers, as shares. */
  covered: P2[];
  /** The middle of the fist that holds it, and where the thumb points. */
  grip: { at: P3; thumb: 'up' | 'left' | 'front' };
  upright: boolean;
}

/** These point away from what they touch. */
const POINTS: ReadonlySet<Shape> = new Set(['cylinder', 'cone', 'dome', 'cup', 'arch', 'hook']);
/** These are as deep as they are wide. */
const TURNED: ReadonlySet<Shape> = new Set(['cylinder', 'cone', 'dome', 'canopy', 'cup']);
/** These have a hole in the middle. */
const OPEN: ReadonlySet<Shape> = new Set(['ring', 'arch', 'hook']);
/** The turn for those that point away, and the way out of each side. */
const TURN: Partial<Record<Side, P3>> = { bottom: [180, 0, 0], left: [0, 0, 90], right: [0, 0, -90], front: [90, 0, 0], back: [-90, 0, 0] };
const OUT: Record<Side, P3> = { ground: [0, 1, 0], top: [0, 1, 0], bottom: [0, -1, 0], left: [-1, 0, 0], right: [1, 0, 0], front: [0, 0, 1], back: [0, 0, -1], inside: [0, 0, 0], around: [0, 0, 0] };
/** Nothing is thinner than this, or its lines would swallow it. A band stands out by `GROW`. */
const THIN = 0.012, GROW = 0.004;

const r = (v: number): number => Math.round(v * 1e4) / 1e4 + 0;
const all = <T extends readonly number[]>(v: T): number[] => v.map(r);
const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
/** Words in a name: `gift_bow` and `giftBow` have two. */
const wordsIn = (name: string): string[] => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** What models write is not always what they mean. */
function meant(part: SketchPart, by: Placed | undefined): { shape: Shape; side: Side; lies?: true } {
  const { side, width, height, depth } = part, last = wordsIn(part.name).at(-1);
  let { shape } = part;
  if (!by) return { shape, side: 'ground' };
  if (last === 'bow' && ['arch', 'ring', 'ball', 'disc', 'box'].includes(shape)) return { shape: 'bow', side };
  if (last === 'canopy' && ['dome', 'cone'].includes(shape)) shape = 'canopy';
  if (shape === 'canopy' && by.shape !== 'band' && by.size[0] > width) shape = 'dome'; // on something wider it is a cap, and has no pole
  if (shape === 'band') return { shape, side: 'around' };
  // The ends of a stripe lie on what it goes round.
  if (by.shape === 'band' && (side === 'top' || side === 'bottom' || side === 'inside')) return meant({ ...part, side: 'front' }, by);
  // Nobody sees what is inside something solid: it is meant to look out of it, unless it is wider and goes through it.
  if (side === 'inside' && !OPEN.has(by.shape) && (width <= by.size[0] || by.shape === 'cup')) return meant({ ...part, side: by.shape === 'box' || by.shape === 'cylinder' || by.shape === 'cup' ? 'top' : ['cone', 'dome', 'canopy'].includes(by.shape) && by.part.side !== 'ground' ? 'bottom' : 'front' }, by);
  // A plate that nearly fills a hoop is its glass.
  if (shape === 'disc' && by.shape === 'ring' && (side === 'front' || side === 'back') && width > 0.6 * by.size[0] && width < by.size[0] - by.size[2]) return { shape, side: 'inside' };
  /** About as wide as the other part is at this height. */
  const fits = (y: number): boolean => { const wide = by.radius ? 2 * by.radius(y) : 0; return width > 0.8 * wide && width < 1.25 * wide; }, tall = by.size[1];
  // A hoop round something round lies flat, as the rim of an umbrella or a barrel does.
  if (shape === 'ring' && by.radius && (side === 'around' || ((side === 'top' || side === 'bottom') && fits(side === 'top' ? tall : 0)))) return { shape, side, lies: true };
  // A plate on something much wider lies there, as an egg in a pan does. On a stick it faces the viewer.
  if (shape === 'disc' && (side === 'top' || side === 'bottom') && by.size[0] > 2 * width) return { shape: 'cylinder', side };
  if (side === 'around') return { shape: 'band', side };
  // A flat thing on the front of a bottle that is as wide as the bottle goes round it: a label.
  if ((side === 'front' || side === 'back') && (shape === 'box' || shape === 'disc') && depth < 0.35 * width && height < 0.7 * tall && fits(tall / 2)) return { shape: 'band', side: 'around' };
  return { shape, side };
}

/** A run over the cloth of an umbrella, from the middle (`u` = 0) to the edge (1): eight panels, pointed at the ribs and arched between them, 70 degrees of a ball. */
const cloth = (w: number, h: number, steps: number, u: string, out: number): Json => ({
  repeat: { i: steps, u: [u], v: ['70 * u'], w: ['abs(sin(around * 4))'] },
  point: [`${r(w / 2 + out)} * sin(v) / sin(70) * (1 - 0.06 * u * w)`, `${r(h + 1.5 * out)} + ${r(h)} * (cos(v) - 1) / (1 - cos(70)) + ${r(w * 0.055)} * w * u * u * u`],
});

/** The shape by itself, upright. */
function bodyOf(shape: Shape, [w, h, d]: P3, taper: number | undefined, name: string, more: { knot?: boolean }): Body {
  const own = { look: name, name: `${name}Body` }, b = Math.min(0.006, h / 4, w / 6), half = w / 2, rod = d / 2, most = Math.max(w, h, d);
  /** From points of radius and height, closed at both ends. */
  const turned = (profile: unknown[], low: number, high: number): Json[] => [{ kind: 'lathe', ...own, profile: [[0, r(low)], ...profile, [0, r(high)]] }];
  switch (shape) {
    case 'cylinder': case 'cone': {
      const top = half * clamp(taper ?? (shape === 'cone' ? 0.06 : 1), 0.03, 1.6);
      return { foot: 0, radius: (y) => half + (top - half) * clamp(y / h, 0, 1), parts: turned([[Math.max(half - b, 0.002), 0], [half, b], [top, h - b], [Math.max(top - b, 0.002), h]].map(all), 0, h) };
    }
    case 'dome': return { foot: 0, radius: (y) => half * Math.sqrt(1 - clamp(y / h, 0, 1) ** 2), parts: turned([{ arc: [0, 0, 1, 0, 88], steps: 16, point: [`x * ${r(half)}`, `y * ${r(h)}`] }], 0, h) };
    case 'cup': {
      const foot = half * clamp(taper ?? 0.65, 0.1, 1.6), wall = Math.max(0.008, w * 0.035), out: P2[] = [[foot, b], [foot + (half - foot) * 0.75, h * 0.5], [half, h]], curve = flow(out, 24);
      const ring: Radius = (y) => { const i = curve.findIndex((p) => p[1] >= y); if (i <= 0) return i ? half : foot; const [a, c] = [curve[i - 1]!, curve[i]!]; return a[0] + ((c[0] - a[0]) * (y - a[1])) / (c[1] - a[1] || 1); }, mouth: Radius = (y) => Math.max(0.004, ring(y) - wall);
      const outer = [all([Math.max(foot - b, 0.002), 0]), { flow: out.map(all), steps: 20 }], parts = turned([...outer, { flow: [[half - wall, h], [out[1]![0] - wall, h * 0.5], [mouth(h * 0.16), h * 0.16]].map(all), steps: 16 }], 0, h * 0.16);
      return { foot: 0, radius: ring, parts, hollow: { mouth, floor: h * 0.16, fill(y) { this.floor = y; Object.assign(parts[0]!, turned([...outer, [half - wall, h], [mouth(y), y]].map((p) => (Array.isArray(p) ? all(p) : p)), 0, y)[0]); } } };
    }
    case 'canopy': {
      const seam = { repeat: { i: 14, u: ['0.05 + 0.94 * i / 13'], v: ['70 * u'], r: [`${r(half + 0.001)} * sin(v) / sin(70)`] }, point: ['r * sin(g * 45)', `${r(h + 0.001)} + ${r(h)} * (cos(v) - 1) / (1 - cos(70))`, 'r * cos(g * 45)'] };
      return {
        foot: 0, radius: (y) => half * Math.sin(Math.acos(1 - (1 - clamp(y / h, 0, 1)) * (1 - Math.cos(70 * Math.PI / 180)))) / Math.sin(70 * Math.PI / 180),
        parts: [{ kind: 'lathe', ...own, sides: 64, profile: [cloth(w, h, 11, 'i / 10', -0.004), cloth(w, h, 13, '1 - i / 12', 0)] }, { kind: 'lathe', look: `${name}Lining`, sides: 64, profile: [cloth(w, h, 11, 'i / 10', -0.008), cloth(w, h, 11, '1 - i / 10', -0.0045)] }, { kind: 'pen', look: name, note: 'seams over the ribs', repeat: { g: 8 }, points: [seam], out: ['sin(g * 45)', 1, 'cos(g * 45)'], width: 0.0055, taper: [0, 0] }],
      };
    }
    case 'ball': return { foot: -h / 2, radius: (y) => half * Math.sqrt(1 - clamp((2 * y) / h - 1, -1, 1) ** 2), parts: [{ kind: 'ball', ...own, radius: r(most / 2), stretch: [w / most, h / most, d / most].map(r) }] };
    case 'box': case 'band': return { foot: -h / 2, parts: [{ kind: 'box', ...own, size: all([w, h, d]), round: r(shape === 'band' ? 0.003 : Math.min(0.014, Math.min(w, h, d) * 0.22)) }] };
    case 'disc': return { foot: -w / 2, parts: [{ kind: 'plate', ...own, shape: { circle: r(half) }, thick: r(d), bevel: r(Math.min(0.003, d / 5)) }] };
    case 'ring': { const thick = d / 2, wide = Math.max(w, h); return { foot: -h / 2, parts: [{ kind: 'ring', ...own, radius: r(wide / 2 - thick), thick: r(thick), stretch: [w / wide, h / wide, 1].map(r) }] }; }
    case 'arch': {
      const a = Math.max(half - rod, rod), top = Math.max(h - rod, rod), k = Math.min(a, top * 0.8);
      return { foot: 0, crown: top, parts: [{ kind: 'tube', ...own, radius: r(rod), path: [all([-a, 0, 0]), ...(top - k > 0.004 ? [all([-a, top - k, 0])] : []), { arc: [0, 0, 1, 160, 20], steps: 8, point: [`x * ${r(a)}`, `${r(top - k)} + y * ${r(k)}`, 0] }, ...(top - k > 0.004 ? [all([a, top - k, 0])] : []), all([a, 0, 0])] }] };
    }
    case 'hook': {
      const a = clamp(half - rod, rod * 1.3, Math.max(rod * 1.3, (h - rod) / 2)), long = Math.max(h - a - rod, rod);
      return { foot: 0, parts: [{ kind: 'tube', ...own, radius: r(rod), path: [[0, 0, 0], all([0, long / 2, 0]), { arc: all([a, long, a, 180, 0]), steps: 14 }, all([2 * a, long - a * 0.45, 0])] }] };
    }
    case 'bow': {
      // Each loop is turned round its own length and pressed flat, so it has a shape from every side.
      const lean = 28, long = half / Math.cos(lean * Math.PI / 180), wide = h * 0.34, knot = more.knot === false ? [] : [{ kind: 'ball', look: `${name}Knot`, radius: r(h * 0.2), stretch: [1, 1.15, 0.9] }];
      return { foot: -h / 2, parts: [{ kind: 'group', mirror: true, parts: [
        { kind: 'lathe', ...own, profile: [[0, 0], { flow: [[0.12 * h, 0.06 * long], [wide * 0.72, 0.36 * long], [wide, 0.7 * long], [wide * 0.66, 0.94 * long]].map(all), steps: 20 }, all([0, 0.985 * long])], stretch: [1, 1, r(clamp(d / (2 * wide), 0.35, 1))], turn: [0, 0, lean - 90] },
        { kind: 'patch', look: name, on: `${name}Body`, dim: true, shape: { smooth: [[0.34, -0.1], [0.56, -0.36], [0.74, -0.3], [0.78, 0.06], [0.66, 0.34], [0.5, 0.2]].map(([x, y]) => { const t = lean * Math.PI / 180; return all([(x! * Math.cos(t)) * long - y! * wide * Math.sin(t), (x! * Math.sin(t)) * long + y! * wide * Math.cos(t)]); }) } },
      ] }, ...knot] };
    }
  }
}

/** A stripe round another part: how wide it is at some heights, for what is round; else a box a little larger. */
function wrap(part: SketchPart, by: Placed, h: number, y: number, over: boolean, name: string): { body: Body; size: P3; radius?: Radius } {
  const own = { look: name, name: `${name}Body` }, { radius } = by, foot = by.middle[1] - by.size[1] / 2;
  if (!radius) {
    const size = (over ? [Math.max(THIN, Math.min(part.width, part.height)), by.size[1] + GROW * 2, by.size[2] + GROW * 2] : [by.size[0] + GROW * 2, h, by.size[2] + GROW * 2]) as unknown as P3;
    return { size, body: bodyOf('band', size, undefined, name, {}) };
  }
  const at = [0, 0.25, 0.5, 0.75, 1].map((k): P2 => [Math.max(0.008, radius(y - foot + (k - 0.5) * h)) + GROW, k * h]), wide = 2 * Math.max(...at.map((p) => p[0])), inner = at.map(([x, up]): P2 => [Math.max(0.002, x - GROW - 0.006), up]).reverse();
  const own2: Radius = (up) => at[clamp(Math.round((up / h) * 4), 0, 4)]![0];
  return { size: [wide, h, wide], radius: own2, body: { foot: 0, radius: own2, parts: [{ kind: 'lathe', ...own, profile: [...inner.slice(-1), ...at, ...inner].map(all) }] } };
}

/** Puts a part on an earlier one, or on the ground. `spokes`: how wide the widest part is that sits on it. */
export function place(part: SketchPart, by: Placed | undefined, name: string, spokes = 0): Placed {
  const { shape, side, lies } = meant(part, by), { right: u = 0, up: v = 0, tilt = 0 } = part, [a, b, c] = OUT[side];
  let [w, h, d] = [part.width, shape === 'cylinder' && part.shape === 'disc' ? part.depth : part.height, part.depth].map((l) => Math.max(THIN, l)) as [number, number, number], at: P3 = [0, 0, 0], more: { knot?: boolean } = {};
  if (TURNED.has(shape)) d = w;
  if (shape === 'ring') w = Math.max(w, 0.04);
  if (shape === 'bow') h = Math.min(h, w);
  if (shape === 'disc' || (shape === 'ring' && h < w / 2)) h = w;
  if (OPEN.has(shape)) d = 2 * clamp(d / 2, 0.007, shape === 'ring' ? w / 7 : 0.03); // how thick the rod is
  const lying = by && POINTS.has(shape) && !!TURN[side], finished = (placed: Omit<Placed, 'group' | 'part' | 'shape' | 'name' | 'covered'>, parts: Json[], turn?: P3, shift: P3 = [0, 0, 0]): Placed => {
    const moved = shift.some((n) => Math.abs(n) > 1e-5), inner = turn || moved ? [{ kind: 'group', ...(moved ? { at: all(shift) } : {}), ...(turn ? { turn } : {}), parts }] : parts;
    const group: Placed['group'] = { kind: 'group', name, ...(at.some(Boolean) ? { at: all(at) } : {}), ...(tilt ? { turn: [0, 0, -r(tilt)] } : {}), parts: inner };
    const own: Placed = { part, shape, name, group, covered: [], ...placed };
    if (!by) return own;
    if (part.copies === 'pair' && side !== 'around') {
      // Mirrored about the middle of the other part, which need not be that of its group.
      const [x] = by.middle;
      by.group.parts.push(Math.abs(x) < 1e-5 ? Object.assign(group, { mirror: true }) : { kind: 'group', at: [r(x), 0, 0], parts: [Object.assign(group, { mirror: true, at: all([at[0] - x, at[1], at[2]]) })] });
    } else by.group.parts.push(group);
    return own;
  };
  /** Says on the other part that something lies on its front from here to there. */
  const cover = (y: number, tall: number): void => { const foot = by!.middle[1] - by!.size[1] / 2; by!.covered.push([(y - tall / 2 - foot) / by!.size[1], (y + tall / 2 - foot) / by!.size[1]]); };

  if (by && shape === 'band') {
    const [mx, my, mz] = by.middle, tall = by.size[1], room = Math.max(0, tall - h) / 2, foot = my - tall / 2, taken = (y: number): boolean => by.covered.some(([from, to]) => y - h / 2 < foot + to * tall - 1e-4 && y + h / 2 > foot + from * tall + 1e-4);
    const wanted = my + v * room;
    // Two at one place: on a box the second runs the other way, as the ribbons of a present do; elsewhere it moves aside.
    const over = !by.radius && (taken(wanted) ? part.width >= h : part.width < h && part.width < by.size[0] * 0.7), y = over ? my : [0, 1.5, -1.5, 3, -3].map((k) => clamp(wanted + k * h, my - room, my + room)).find((q) => !taken(q)) ?? wanted;
    const { body, size, radius } = wrap(part, by, h, y, over, name), x = over ? u * (by.size[0] - size[0]) / 2 : 0;
    at = [mx + x, y, mz];
    if (!over) cover(y, h);
    return finished({ middle: [0, 0, 0], size, body, upright: true, grip: { at: [0, 0, 0], thumb: 'up' }, ...(radius ? { radius } : {}) }, body.parts, undefined, radius ? [0, -h / 2, 0] : undefined);
  }
  if (by && lies) {
    // On cloth it is the hem, and follows the edge.
    if (by.shape === 'canopy') {
      const [x, y, z] = by.middle, wide = by.size[0], high = by.size[1], parts = [{ kind: 'lathe', look: name, name: `${name}Body`, sides: 64, profile: [cloth(wide, high, 4, '0.93 + 0.085 * i / 3', -0.008), cloth(wide, high, 4, '1.015 - 0.085 * i / 3', 0.003), cloth(wide, high, 2, '0.93', -0.008)] }];
      at = [x, y - high / 2, z];
      return finished({ middle: [0, 0, 0], size: [wide, THIN, wide], body: { foot: 0, parts }, upright: false, grip: { at: [0, 0, r(wide / 2)], thumb: 'left' } }, parts);
    }
    const [mx, my, mz] = by.middle, tall = by.size[1], rod = d / 2, y = side === 'around' ? my + (v * (tall - 2 * rod)) / 2 : side === 'top' ? my + tall / 2 : my - tall / 2 + rod;
    const round = by.radius!(y - my + tall / 2);
    w = Math.max(w, 2 * (round + rod)); // it goes round, not into it
    at = [mx, y, mz];
    if (w > 2 * (round + 2 * rod) - 0.004) { // much wider: a brim, or the ring of Saturn
      const t = Math.min(rod, 0.012), inner = round - 0.004, flat = [[inner, 0], [inner, -t], [w / 2 - t, -t], [w / 2, 0], [w / 2 - t, t], [inner, t], [inner, 0]], parts = [{ kind: 'lathe', look: name, name: `${name}Body`, profile: flat.map(all) }];
      return finished({ middle: [0, 0, 0], size: [w, 2 * t, w], body: { foot: 0, parts }, upright: false, grip: { at: [0, 0, r(w / 2 - t)], thumb: 'left' } }, parts);
    }
    const body = bodyOf('ring', [w, w, d], undefined, name, {});
    return finished({ middle: [0, 0, 0], size: [w, d, w], body, upright: false, grip: { at: [0, 0, r(w / 2 - rod)], thumb: 'left' } }, body.parts, [90, 0, 0]);
  }

  /** How long it is along x, y and z, seen from the other part. */
  const sizeNow = (): P3 => { const wide = shape === 'hook' ? d : w; return lying && a ? [h, wide, d] : lying && c ? [wide, d, h] : [wide, h, d]; };
  let size = sizeNow();
  if (by && shape === 'bow' && by.part.color === part.color && by.size[0] < 0.6 * w) { // what it was put on is its knot
    more = { knot: false };
    at = by.middle;
    w = Math.max(w, 3 * by.size[0]);
    h = Math.max(h, w * 0.5);
    size = sizeNow();
    const body = bodyOf(shape, [w, h, d], undefined, name, more);
    return finished({ middle: [0, 0, 0], size, body, upright: true, grip: { at: [0, 0, 0], thumb: 'left' } }, body.parts);
  }
  if (by) {
    const [mx, my, mz] = by.middle, [bw, bh, bd] = by.size, foot = my - bh / 2, sink = Math.min(0.006, 0.4 * Math.min(...size)), room = (other: number, own: number): number => Math.max(0, other - own) / 2;
    const footed = !['ball', 'ring', 'bow', 'hook'].includes(shape);
    if (shape === 'arch' && b) { // both its ends must touch
      const end = by.radius ? 2 * by.radius(b > 0 ? bh : 0) : by.shape === 'box' ? bw : 0;
      w = Math.min(w, end > bw / 2 ? end : 0.75 * bw);
      size = sizeNow();
    }
    let longer = 0;
    /** How much of its half width or height is left this far from the middle of something round that faces the viewer. */
    const left = (share: number): number => (by.shape === 'ring' || by.shape === 'disc' ? Math.sqrt(Math.max(0, 1 - share * share)) : 1), { hollow } = by.body;
    if (OPEN.has(by.shape) && (c || side === 'inside')) {
      // In a hoop or a handle there is nothing in the middle: what does not reach the rod goes to it, and what is inside hangs from it.
      const hole = [bw - 2 * bd, bh - 2 * bd] as const;
      if (shape === 'disc' && side === 'inside' && by.shape === 'ring' && w > 0.6 * hole[0]) { w = h = hole[0] + 2 * sink; size = sizeNow(); }
      const fills = size[0] >= hole[0] + (c ? bd : 0) || size[1] >= hole[1] + (c ? bd : 0), still = by.shape === 'hook' || (!u && !v && (fills || (spokes >= hole[0] && !c))), long = Math.hypot(u, v) || 1, [x, y] = still ? [0, 0] : by.shape === 'arch' && u ? [Math.sign(u), v * 0.5] : u || (v && by.shape === 'ring') ? [u / long, v / long] : [0, 1], hangs = side === 'inside' && !still;
      at = [mx + x * ((bw - bd) / 2 - (hangs ? size[0] / 2 : 0)), my + (by.shape === 'hook' ? v * room(bh, size[1]) : y * ((bh - bd) / 2 - (hangs ? size[1] / 2 : 0))), mz + (c * bd) / 2 - c * sink];
    } else if (by.shape === 'bow' && !a) at = [mx, my + b * 0.2 * bh, mz + c * 0.16 * bh]; // on its knot
    else if (hollow && b > 0) {
      const mouth = hollow.mouth(bh), half = size[0] / 2;
      let y = bh - sink;
      if (['ball', 'disc', 'ring'].includes(shape) && half >= mouth) y = bh - (size[1] / 2) * (1 - Math.sqrt(1 - (mouth / half) ** 2)) - sink; // a scoop of ice
      else if (shape === 'arch' && size[0] > 0.8 * bw) { w = clamp(w, 2 * mouth + d * 0.6, bw); size = sizeNow(); } // a handle stands on the rim
      else if (half < mouth || shape === 'bow') {
        // It stands in it. If little of it would look out, the vessel is filled; what is flat and nearly as wide as it is the coffee.
        const flat = size[1] < 0.25 * bh, full = flat ? 0.84 * bh : 0.9 * bh;
        if (!footed || hollow.mouth(hollow.floor) < half || hollow.floor + size[1] < bh + 0.35 * size[1]) hollow.fill(Math.max(full, hollow.floor));
        if (flat && TURNED.has(shape) && half > 0.7 * mouth) { w = d = 2 * (hollow.mouth(hollow.floor) + sink); size = sizeNow(); }
        y = hollow.floor - sink;
      }
      at = [mx + u * Math.max(0, mouth - size[0] / 2), foot + y, mz];
    } else if (side === 'inside') at = [...by.middle];
    else if (b) {
      const end = by.radius ? 2 * by.radius(b > 0 ? bh : 0) : bw, closed = !!by.radius && (['ball', 'dome', 'canopy'].includes(by.shape) || (shape === 'arch' && w > end));
      /** How far below its highest point something round is as wide as this. */
      const drop = (half: number, top = b > 0): number => { let low = by.shape === 'ball' ? bh / 2 : 0, high = bh; for (let i = 0; i < 20; i++) { const mid = (low + high) / 2; if (by.radius!(top ? mid : bh - mid) > half) low = mid; else high = mid; } return bh - low; };
      // On something round that closes at the top it goes down until all of its foot is inside; aside of the middle it stands lower.
      const aside = closed ? u * 0.45 * bw : u * room(end, size[0]);
      let low = closed ? (b > 0 || by.shape === 'ball' ? drop(Math.abs(aside)) : 0) : (bh / 2) * (1 - left((2 * Math.abs(aside) + (shape === 'arch' ? w - d : 0)) / bw));
      if (by.shape === 'canopy' && b < 0) { // up to the cloth: below it is open
        const cloth = Math.max(0, bh - drop(Math.abs(aside) + size[0] / 2, true) - 0.012);
        if (footed) longer = cloth; else low = cloth;
      }
      else if (closed && footed && size[0] <= bw) longer = Math.max(0, drop(Math.min(0.48 * bw, Math.abs(aside) + size[0] / 2)) - low);
      at = [mx + aside, my + b * (bh / 2 - low - longer - (low > 1e-3 ? Math.max(sink, size[1] * 0.2) : sink)), mz];
    } else {
      const y = my + v * room(bh, size[1]), along = a ? 0 : u * room(by.radius ? 2 * by.radius(y - foot) : bw, size[0]);
      let far = a ? (bw / 2) * left((2 * (y - my)) / bh) : bd / 2;
      if (by.radius) {
        const deep = bd / bw, across = a ? 1 : deep; // a ball may be pressed flat
        if (shape === 'arch' && c) { w = Math.min(w, 1.8 * by.radius(y - foot)); size = sizeNow(); }
        // The surface where its middle is, and where the corners of its foot are.
        const surface = (x: number, q: number): number => Math.sqrt(Math.max(0, by.radius!(q - foot) ** 2 - x * x)), near = surface(along, y), wide = (a ? size[2] / deep : size[0]) / 2, tall = shape === 'arch' ? size[1] / 2 : size[1] * 0.45;
        const corner = Math.min(...[y - tall, y + tall].map((q) => surface(Math.abs(along) + (shape === 'arch' && a ? 0 : wide), q)));
        const into = footed && corner > 0.3 * near ? near - corner : 0;
        longer = shape === 'arch' ? 0 : into * across; // how far a handle stands off counts from its ends
        far = (near - into) * across;
      }
      at = a ? [mx + a * (far - sink), y, mz] : [mx + along, y, mz + c * (far - sink)];
      if (c > 0 && along - size[0] / 2 < -0.12 * bw) cover(y, size[1]);
    }
    if (lying || b) h += longer; else if (a) w += longer; else d += longer;
    size = sizeNow();
  }
  // An umbrella: its pole ends under the top of the cloth.
  const hung = shape === 'canopy' && side === 'top', body = bodyOf(shape, [w, h, d], part.taper, name, more), { foot, radius, crown } = body;
  const middle: P3 = hung ? [0, 0.006 - h / 2, 0] : shape === 'bow' ? [a * 0.18 * h, b * 0.2 * h, c * 0.16 * h] /* it rests on its knot */ : [(a * size[0]) / 2, (b * size[1]) / 2, (c * size[2]) / 2], upright = !lying;
  const own = { middle, size, body, upright, ...(radius && upright ? { radius } : {}), grip: { at: crown === undefined ? middle : ([a * crown, b * crown, c * crown] as P3), thumb: crown === undefined ? (a && lying ? 'left' : c && lying ? 'front' : 'up') : (a ? 'up' : 'left') } as Placed['grip'] };
  // The letter J stands on its bend.
  if (shape === 'hook') return finished(own, body.parts, by ? TURN[side] : [180, 0, 0], by ? undefined : [0, h, 0]);
  return finished(own, body.parts, lying ? TURN[side] : undefined, hung ? [0, 0.006 - h, 0] : foot ? middle : side === 'inside' ? [0, -h / 2, 0] : undefined);
}

/** One light patch, on the left of the largest part that has room for it. */
export function light(parts: readonly Placed[]): void {
  let best: { area: number; lay: () => void } | undefined;
  for (const { shape, body, size: [w, h, d], covered, upright, name } of parts) {
    if (!upright || Math.min(w, h) < 0.07 || !(body.radius || shape === 'box' || shape === 'disc') || shape === 'band') continue;
    // The longest stretch of its front that nothing covers.
    const edges = [[0, 0.1], ...[...covered].sort((p, q) => p[0] - q[0]), [0.94, 1]] as P2[];
    let from = 0, to = 0, top = 0;
    for (const [low, high] of edges) { if (low - top > 0.6 * (to - from)) { from = top; to = low; } top = Math.max(top, high); }
    const long = Math.min(0.42, (to - from) * 0.66), middle = Math.min(to - (to - from) * 0.45, Math.max(0.58, from + long * 0.7)), half = w / 2;
    if (long * h < 0.02 || (best && best.area >= w * h)) continue;
    const spots = [-0.5, 0, 0.5].map((k): [number, number] => { const y = (middle + k * long) * h, side = shape === 'disc' ? Math.sqrt(Math.max(0, half * half - (y - half) ** 2)) : body.radius?.(y) ?? half; return [r(-side * (shape === 'box' ? 0.76 : 0.64) * (k ? 0.97 : 1)), r(body.foot + y)]; });
    const patch = { kind: 'patch', look: name, lit: 0.45, shape: { brush: spots, width: r(Math.min(0.022, w * 0.07)) }, ...(body.radius ? { on: `${name}Body` } : { at: [0, 0, r(d / 2 + 0.0004)] }) };
    best = { area: w * h, lay: () => { body.parts.push(patch); } };
  }
  best?.lay();
}
