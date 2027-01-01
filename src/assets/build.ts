import * as THREE from 'three';
import { z } from 'zod';
import { pathOf } from '../check/finding.ts';
import type { Contact, Prop, PropDef } from '../engine/define.ts';
import { Surface, surface } from '../engine/surface.ts';
import { Sketch, arc } from '../drawings/sketch.ts';
import { SurfaceProjector, ellipse, extrude, inkLine, lathe, mirroredPart, roundedBox, smoothShape, tube } from '../shapes/index.ts';
import { BEHAVIOURS } from './behaviours/index.ts';
import { band, dim, flow, lit, mesh, pen, sickle, stitches, swash, tint, type P2, type P3 } from './finish.ts';
import { Formula, formulas, solve, type Scope } from './formula.ts';
import { footShadow, marker, plate, slab, solidOf, type Tone } from './looks.ts';
import { LIMITS, isPlaced, readRecipe, type Part, type Points, type Recipe, type Repeat, type ShapeOf, type Way } from './recipe.ts';

// Reads a recipe and builds the prop. Whatever has a formula with a moving option in its place, turn, scale or `if` is set anew by `change`.

const RAD = Math.PI / 180;
const WAY: Record<Way, P3> = { front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };
/** The same as turns around x and y, for a marker that points out of a surface. */
const FACES: Record<Way, [number, number]> = { front: [0, 0], back: [0, 180], left: [0, -90], right: [0, 90], up: [-90, 0], down: [90, 0] };
const metres = (v: readonly number[]): readonly number[] => { const far = v.find((n) => Math.abs(n) > LIMITS.reach); if (far !== undefined) throw new Error(`${far} is too far or too large: lengths are metres, ${LIMITS.reach} at most`); return v; };

/** The scopes of all copies. */
function copies(repeat: Repeat | undefined, scope: Scope): Scope[] {
  if (!repeat) return [scope];
  const copy = (from: Scope, more: object): Scope => Object.assign(Object.create(from) as Scope, more);
  if (Array.isArray(repeat)) return repeat.map((row) => copy(scope, solve(row, scope)));
  return Object.entries(repeat).reduce<Scope[]>((list, [name, of]) => list.flatMap((s, _, { length }) => {
    const n = Array.isArray(of) ? of.length : solve(of, s);
    if (!Number.isInteger(n) || n < 0 || n > LIMITS.copies) throw new Error(`repeat.${name} is ${n}, but must be a whole number up to ${LIMITS.copies}`);
    if (n * length > LIMITS.list) throw new Error(`repeat makes ${n * length} copies, more than ${LIMITS.list}`);
    return Array.from({ length: n }, (_, i) => copy(s, { [name]: Array.isArray(of) ? solve(of[i], s) : i }));
  }), [scope]);
}

/** Bends a panel that faces +Z around whoever leans on it. */
function hollow(geometry: THREE.BufferGeometry, bend: number): THREE.BufferGeometry {
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getX(i) ** 2 * bend);
  geometry.computeVertexNormals();
  return geometry;
}

interface Solid { geometry: THREE.BufferGeometry; projectors: Map<string, SurfaceProjector> }
type Of<K extends Part['kind']> = Extract<Part, { kind: K }>;

class Builder {
  readonly root = new THREE.Group();
  /** Named groups, and those that behaviours made. Copies are also counted: `pan 1`, `pan 2`. */
  readonly groups = new Map<string, THREE.Object3D>();
  /** Shows the moving parts as the scope now says. */
  readonly movers: (() => void)[] = [];
  readonly made: Pick<Prop, 'follow' | 'live'>[] = [];
  readonly scope = Object.create(null) as Scope;
  private readonly moving: ReadonlySet<string>;
  private readonly looks = new Map<string, Surface>();
  private readonly id: string;
  private readonly recipe: Recipe;
  private readonly seed: number;
  private pieces = 0;
  private corners = 0;
  private tries = 0;
  /** Metres of pen line. */
  private ink = 0;
  private readonly seen = new Set<THREE.BufferGeometry>();

  constructor(id: string, recipe: Recipe, options: Record<string, unknown>, seed: number) {
    this.id = id;
    this.recipe = recipe;
    this.seed = seed;
    const moving = new Set(Object.keys(recipe.options).filter((n) => recipe.options[n]!.moving));
    for (const [n, v] of Object.entries(recipe.values)) if ([...formulas(v)].some(([f]) => f.names.some((m) => moving.has(m.name)))) moving.add(n);
    this.moving = moving;
    this.set(options);
    for (const [n, { apart }] of Object.entries(recipe.looks)) if (apart === undefined) this.look(n, this.scope);
    this.add(recipe.parts, this.root, this.scope, ['parts'], new Map());
  }

  /** Takes new values of the options. Formulas as defaults come after what is given, then the named values. */
  set(options: Record<string, unknown>): void {
    const open = Object.entries(this.recipe.options).filter(([n, o]) => { this.scope[n] = options[n]; return options[n] === undefined && o.default instanceof Formula; });
    for (const [n, o] of open) this.scope[n] = solve(o.default, this.scope);
    for (const [n, v] of Object.entries(this.recipe.values)) this.scope[n] = solve(v, this.scope);
  }

  private keep(name: string, object: THREE.Object3D): void { let i = 1; while (this.groups.has(`${name} ${i}`)) i++; this.groups.set(name, object).set(`${name} ${i}`, object); }
  private moves(...from: unknown[]): boolean { return this.moving.size > 0 && [...formulas(from)].some(([f]) => f.names.some(({ name }) => this.moving.has(name))); }

  private add(parts: readonly Part[], into: THREE.Object3D, scope: Scope, path: PropertyKey[], solids: Map<string, Solid>): void {
    parts.forEach((part, i) => {
      try { for (const s of copies(part.repeat, scope)) this.one(part, into, s, solids, [...path, i]); } catch (e) {
        throw e instanceof PartError ? e : new PartError(`${pathOf([...path, i])}: ${(e as Error).message}`);
      }
    });
  }

  private one(part: Part, into: THREE.Object3D, s: Scope, solids: Map<string, Solid>, path: PropertyKey[]): void {
    if (++this.tries > LIMITS.tries) throw new Error(`repeats in repeats make more than ${LIMITS.tries} copies`);
    const hides = this.moves(part.if);
    if (part.if !== undefined && !hides && !solve(part.if, s)) return;
    const before = this.movers.length, { object, baked } = this.make(part, s, solids, path), { at, turn, if: shown } = part, scale = part.kind === 'group' ? part.scale : undefined;
    const place = (): void => {
      if (at && !baked) object.position.set(...(metres(solve(at, s)) as [number, number, number]));
      if (turn && !baked) object.rotation.set(...(solve(turn, s).map((d) => d * RAD) as [number, number, number]));
      if (scale !== undefined) { const k = solve(scale, s); if (Array.isArray(k)) object.scale.set(...(k as [number, number, number])); else object.scale.setScalar(k as number); }
      if (hides) object.visible = solve(shown!, s);
    };
    place();
    into.add(object);
    if (this.moves(at, turn, scale, shown)) this.movers.push(place);
    if (part.kind === 'group') {
      if (part.name) this.keep(part.name, object);
      if (part.mirror) { if (this.movers.length > before) throw new Error('a mirrored group cannot hold what moves; write both sides'); into.add(mirroredPart(object)); }
      return;
    }
    object.userData.part = path;
    object.traverse((n) => { const g = (n as THREE.Mesh).geometry; if (g) { this.pieces++; if (!this.seen.has(g)) this.corners += g.getAttribute('position')?.count ?? 0; this.seen.add(g); } });
    if (this.pieces > LIMITS.pieces || this.corners > LIMITS.corners) throw new Error(`the asset has more than ${this.pieces > LIMITS.pieces ? `${LIMITS.pieces} pieces` : `${LIMITS.corners} corners`}; use fewer copies, points or sides`);
  }

  /** What a part looks like. `baked`: its place and turn are already worked into the shape, so it needs none of its own. */
  private make(part: Part, s: Scope, solids: Map<string, Solid>, path: PropertyKey[]): { object: THREE.Object3D; baked?: boolean } {
    /** A solid. Others may lie on it if it has a name. */
    const shaped = (geometry: THREE.BufferGeometry, look: Surface): { object: THREE.Object3D; baked: boolean } => {
      const baked = !this.moves(part.at, part.turn);
      if ('stretch' in part && part.stretch) geometry.scale(...(solve(part.stretch, s) as [number, number, number]));
      if (baked && part.turn) { const [x, y, zed] = solve(part.turn, s); if (zed) geometry.rotateZ(zed * RAD); if (y) geometry.rotateY(y * RAD); if (x) geometry.rotateX(x * RAD); }
      if (baked && part.at) geometry.translate(...(metres(solve(part.at, s)) as [number, number, number]));
      if (part.name) solids.set(part.name, { geometry, projectors: new Map() });
      return { object: mesh(geometry, look), baked };
    };
    /** A thickness that may change along the way, with `t` from 0 to 1. */
    const along = (v: number | Formula<number>): number | ((t: number) => number) => (v instanceof Formula && v.names.some((m) => m.name === 't') ? (t) => v.solve(Object.assign(Object.create(s) as Scope, { t })) : n(v));
    const n = (v: number | Formula<number>): number => metres([solve(v, s)])[0]!, or = <T, U>(v: T | undefined, otherwise: U) => (v === undefined ? otherwise : solve(v, s));
    switch (part.kind) {
      case 'group': { const g = new THREE.Group(); this.add(part.parts, g, s, [...path, 'parts'], new Map(isPlaced(part) ? [] : solids)); return { object: g }; }
      case 'lathe': return shaped(lathe(this.points<P2>(part.profile, s, 2), { segments: part.sides ?? 64 }), this.look(part.look, s));
      case 'box': {
        const size = metres(solve(part.size, s)) as P3, round = or(part.round, 0.008), look = this.look(part.look, s);
        const solid = (): THREE.BufferGeometry => (part.bend === undefined ? roundedBox(...size, round) : hollow(roundedBox(...size, round), solve(part.bend, s)));
        return part.lines ? { object: slab(size, [0, 0, 0], look, { round }) } : part.name ? shaped(solid(), look) : { object: mesh(solid(), look) };
      }
      case 'plate': { const g = extrude(this.shape(part.shape, s), n(part.thick), or(part.bevel, 0)); return shaped(part.bend === undefined ? g : hollow(g, solve(part.bend, s)), this.look(part.look, s)); }
      case 'tube': {
        const points = this.points<P3>(part.path, s, 3), { radius, closed = false, steps = 0, sides = 16 } = part, way = part.straight ? points.slice(1).reduce((c, b, i) => { c.add(new THREE.LineCurve3(new THREE.Vector3(...points[i]!), new THREE.Vector3(...b))); return c; }, new THREE.CurvePath<THREE.Vector3>()) : points;
        return shaped(tube(way, along(radius), { closed, segments: steps, sides }), this.look(part.look, s));
      }
      case 'ball': {
        const g = new THREE.SphereGeometry(n(part.radius), ...(part.sides ?? [32, 24])), look = this.look(part.look, s);
        if (!part.on) return shaped(g, look);
        // A stud: it stands on the surface, and looks the way the surface does.
        const [x, y] = solve(part.at ?? [0, 0, 0], s), on = this.projector(part, s, solids).point(x, y), stud = mesh(g, look);
        if (!on) throw new Error(`nothing of "${part.on}" lies under ${x}, ${y}`);
        if (part.stretch) g.scale(...(solve(part.stretch, s) as [number, number, number]));
        stud.position.copy(on.position);
        stud.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), on.normal);
        return { object: stud, baked: true };
      }
      case 'disc': { const r = n(part.radius); return shaped(part.thick === undefined ? new THREE.CircleGeometry(r, part.sides ?? 48).rotateX(-Math.PI / 2) : new THREE.CylinderGeometry(r, r, n(part.thick), part.sides ?? 40), this.look(part.look, s)); }
      case 'ring': return shaped(new THREE.TorusGeometry(n(part.radius), n(part.thick), ...(part.sides ?? [14, 40])), this.look(part.look, s));
      case 'pen': return { object: this.pen(part, s, solids) };
      case 'patch': {
        const look = this.toned(part, s), flat = this.shape(part.shape, s);
        if (!part.on) { const g = new THREE.ShapeGeometry(flat, part.sides ?? 24); return part.name ? shaped(g, look) : { object: mesh(g, look) }; }
        const { min, max } = new THREE.Box2().setFromPoints(flat.getPoints(4));
        if (Math.max(max.x - min.x, max.y - min.y) > 1.5) throw new Error('a patch that lies on a part can be 1.5 metres long at most');
        const [x, y] = solve(part.at ?? [0, 0, 0], s);
        return { object: this.projector(part, s, solids).shape(flat, look, { at: [x, y], turn: part.turn ? solve(part.turn, s)[2] : 0 }), baked: true };
      }
      case 'band': {
        const path = this.scoped(part.path, s, 3);
        return { object: band(path.map(({ p }) => new THREE.Vector3(...p)), path.map(({ s: here }) => new THREE.Vector3(...solve(part.out, here)).normalize()), along(part.width), this.toned(part, s)) };
      }
      case 'print': {
        const sketch = new Sketch();
        for (const p of part.shapes) for (const c of copies(p.repeat, s)) {
          if (p.if !== undefined && !solve(p.if, c)) continue;
          const color = solve(p.color, c), layer = p.layer ?? 1;
          if ('box' in p) sketch.box(...solve(p.box, c), color, { layer, round: p.round === undefined ? 0 : solve(p.round, c), turn: p.tilt === undefined ? 0 : solve(p.tilt, c) });
          else if ('disc' in p) sketch.disc(...solve(p.disc, c), color, layer);
          else if ('poly' in p) sketch.poly(this.points<P2>(p.poly, c, 2), color, layer);
          else sketch.line(this.points<P2>(p.line, c, 2), solve(p.width, c), color, layer);
        }
        return { object: sketch.build(`${this.id} ${part.region}`) };
      }
      case 'shadow': { const [x, , zed] = part.at ? solve(part.at, s) : [0, 0, 0]; return { object: footShadow(this.shape(part.shape, s), [x, zed], or(part.strength, 0.2)), baked: true }; }
      case 'behaviour': {
        const does = BEHAVIOURS[part.do]!, settings = () => { const r = does.settings.safeParse(solve(part.with, s)); if (!r.success) throw new Error(r.error.issues.map((i) => `with.${pathOf(i.path)}: ${i.message}`).join('; ')); return r.data; };
        const made = does.create(settings(), { seed: this.seed, root: this.root, look: (name) => this.look(name, s), part: (name) => this.groups.get(name) }), object = made.root ?? new THREE.Group();
        for (const [name, o] of Object.entries(made.parts ?? {})) this.keep(name, o);
        if (part.name) { this.keep(part.name, object); if (made.solid) solids.set(part.name, { geometry: made.solid, projectors: new Map() }); }
        if (made.change && this.moves(part.with)) this.movers.push(() => made.change!(settings()));
        this.made.push(made);
        return { object };
      }
    }
  }

  private look(from: string | Formula<string>, s: Scope): Surface {
    // A look may have the same name as an option, such as "glow".
    const name = from instanceof Formula && !this.recipe.looks[from.text] ? from.solve(s) : String(from instanceof Formula ? from.text : from), plan = this.recipe.looks[name];
    if (!plan) throw new Error(`there is no look "${name}"; there are: ${Object.keys(this.recipe.looks).join(', ')}`);
    const own = plan.apart === undefined ? '' : ` ${String(solve(plan.apart, s))}`, key = name + own;
    let look = this.looks.get(key);
    if (!look) {
      const { tone, color, shade, region = name, apart: _apart, ...rest } = plan, more = solve({ ...this.recipe.lines, ...rest }, s);
      const colours = tone === undefined ? [solve(color!, s), shade === undefined ? undefined : solve(shade, s)] as [string, string] : solve(tone, s) as Tone;
      this.looks.set(key, look = solidOf(colours, `${this.id} ${region}${own}`, more));
    }
    return look;
  }

  /** The look of a patch or a band: a shade of its host, or that look itself. */
  private toned({ look: name, lit: light, dim: dark, tint: color, layer = 1 }: Of<'patch'> | Of<'band'>, s: Scope): Surface {
    const host = this.look(name, s);
    return light !== undefined ? lit(host, solve(light, s), layer) : dark ? dim(host, layer) : color !== undefined ? tint(host, solve(color, s), layer) : layer > 1 ? surface({ ...host.options, layer }) : host;
  }

  /** Lists of numbers, with every run in them written out. */
  private points<P extends readonly number[] = readonly number[]>(list: Points, s: Scope, size: 2 | 3): P[] { return this.scoped(list, s, size).map(({ p }) => p as unknown as P); }
  private scoped(list: Points, s: Scope, size: 2 | 3): { p: number[]; s: Scope }[] {
    const out = list.flatMap((item) => {
      if (Array.isArray(item)) return [{ p: solve(item, s), s }];
      const { point, steps, repeat, if: keep } = item;
      const of = repeat ? copies(repeat, s) : (item.arc ? arc(...(solve(item.arc, s)), steps) : item.flow ? (item.even === false ? new THREE.SplineCurve(solve(item.flow, s).map(([x, y]) => new THREE.Vector2(x, y))).getPoints(steps).map(({ x, y }): P2 => [x, y]) : flow(solve(item.flow, s), steps)) : this.shape(item.edge!, s).getSpacedPoints(steps).map(({ x, y }): P2 => [x, y])).map(([x, y]) => Object.assign(Object.create(s) as Scope, { x, y }));
      const all = repeat ? of : of.map((c, i) => Object.assign(c, { i, t: i / Math.max(1, of.length - 1) }));
      return (keep === undefined ? all : all.filter((own) => solve(keep, own))).map((own) => ({ p: point ? solve(point, own) : [Number(own.x), Number(own.y), ...(size === 3 ? [0] : [])], s: own }));
    });
    if (out.length > LIMITS.points) throw new Error(`a list with ${out.length} points, more than ${LIMITS.points}`);
    for (const { p } of out) { metres(p); if (p.length < size || (size === 3 && p.length > 3)) throw new Error(`the point ${JSON.stringify(p)} needs ${size} numbers`); }
    return out;
  }

  private shape(plan: ShapeOf, s: Scope): THREE.Shape {
    const or = (v: number | Formula<number> | undefined, otherwise: number): number => (v === undefined ? otherwise : solve(v, s)), { rect, circle, ellipse: oval, polygon, smooth, brush, sickle: moon, middle, holes } = plan;
    let out: THREE.Shape;
    if (rect) { const [w, h] = metres(solve(rect, s)); out = plate(w!, h!, or(plan.round, 0)); }
    else if (circle !== undefined) out = ellipse(or(circle, 0));
    else if (oval) out = ellipse(...solve(oval, s));
    else if (smooth) out = smoothShape(solve(smooth, s));
    else if (brush) out = swash(solve(brush, s), or(plan.width, 0.01), { ...(plan.peak === undefined ? {} : { peak: or(plan.peak, 0.5) }) });
    else if (moon !== undefined) out = sickle(or(moon, 0), or(plan.from, 100), or(plan.to, 170), or(plan.width, 0.01));
    else {
      out = new THREE.Shape();
      this.points(polygon!, s, 2).forEach((p, i) => { if (!i) out.moveTo(p[0]!, p[1]!); else if (p.length === 2) out.lineTo(p[0]!, p[1]!); else if (p.length === 4) out.quadraticCurveTo(...(p as [number, number, number, number])); else out.bezierCurveTo(...(p as [number, number, number, number, number, number])); });
    }
    if (middle) { const [x, y] = solve(middle, s); out = new THREE.Shape(out.getPoints(6).map((p) => p.set(p.x + x, p.y + y))); }
    for (const hole of holes ?? []) out.holes.push(new THREE.Path(this.shape(hole, s).getPoints(hole.sides ?? 6)));
    return out;
  }

  private pen(part: Of<'pen'>, s: Scope, solids: Map<string, Solid>): THREE.Object3D {
    const host = this.look(part.look, s), { closed = false, straight = false } = part, width = part.width === undefined ? (part.dash ? 0.0034 : 'fine') : solve(part.width, s), taper = part.taper && solve(part.taper, s), color = part.color === undefined ? undefined : solve(part.color, s);
    const own = { width, ...(taper ? { taper } : {}), ...(color ? { color } : {}) };
    const spots = this.scoped(part.points, s, part.on ? 2 : 3), list = spots.map(({ p }) => p) as unknown[];
    spots.forEach(({ p }, i) => { const last = spots[i - 1]; if (last) this.ink += Math.hypot(...p.map((v, k) => v - last.p[k]!)); });
    if (this.ink > LIMITS.ink) throw new Error(`the asset has more than ${LIMITS.ink} metres of pen lines`);
    if (part.on) return this.projector(part, s, solids).stroke(list as P2[], { host, closed, straight, ...own, ...(part.layer ? { layer: part.layer } : {}) });
    if (part.plain) return inkLine(spots.map(({ p, s: here }) => ({ at: new THREE.Vector3(...p), normal: new THREE.Vector3(...(part.out ? solve(part.out, here) : [0, 0, 0])).normalize() })), { host, ...own });
    const along = list as P3[], out = part.out ? solve(part.out, s) : [0, 0, 0] as const;
    if (!part.dash) return pen(host, along, { out, closed, straight, ...own });
    const [long, gap] = solve(part.dash, s);
    return stitches(host, along, { out, closed, long, gap, width, ...(color ? { color } : {}) });
  }

  private projector({ on, facing, wrap }: Pick<Of<'patch'>, 'on' | 'facing' | 'wrap'>, s: Scope, solids: Map<string, Solid>): SurfaceProjector {
    const solid = solids.get(on!);
    if (!solid) throw new Error(`there is no part "${on}" here with these options`);
    const side = facing === undefined ? 0 : solve(facing, s), radius = wrap === undefined ? undefined : solve(wrap, s), key = `${side} ${radius}`;
    let found = solid.projectors.get(key);
    if (!found) solid.projectors.set(key, found = new SurfaceProjector(solid.geometry, { facing: side, ...(radius ? { kind: 'round', radius } : {}) }));
    return found;
  }

  /** The place for a marker: in a named group, or in the whole. */
  inside(name: string | undefined): THREE.Object3D { return (name && this.groups.get(name)) || this.root; }
}
class PartError extends Error {}

/** The options of a recipe, as a scene may set them. */
const optionsOf = (recipe: Recipe): z.ZodObject => z.strictObject(Object.fromEntries(Object.entries(recipe.options).map(([name, o]) => {
  if (o.type === 'choice') return [name, z.enum(o.of as [string]).default(o.default)];
  if (o.type === 'yes/no') return [name, z.boolean().default(o.default)];
  if (o.type === 'numbers') { const row = z.tuple(Array.from({ length: o.count }, () => z.number()) as [z.ZodNumber]); return [name, o.default ? row.default(o.default as [number]) : row.optional()]; }
  let n = o.whole ? z.number().int() : z.number();
  if (o.min !== undefined) n = n.min(o.min);
  if (o.max !== undefined) n = n.max(o.max);
  return [name, typeof o.default === 'number' ? n.default(o.default) : n.optional()];
})));

function build(id: string, recipe: Recipe, options: Record<string, unknown>, seed: number): Prop {
  const b = new Builder(id, recipe, options, seed), { card } = recipe, { scope, root } = b, shown = ({ if: when }: { if?: boolean | Formula<boolean> | undefined }): boolean => when === undefined || solve(when, scope);
  const contacts: Record<string, Contact> = {}, follows = b.made.filter((m) => m.follow), lives = b.made.filter((m) => m.live), top = card.tops.find(shown);
  for (const [name, spots] of Object.entries(card.contacts)) { const c = [spots].flat().find(shown); if (c) contacts[name] = { at: marker(b.inside(c.in), solve(c.at, scope), FACES[c.faces]), ...(c.area ? { area: solve(c.area, scope) } : {}) }; }
  let grip: THREE.Object3D | undefined;
  const held = card.grip && [card.grip].flat().find(shown);
  if (held) {
    const up = new THREE.Vector3(...WAY[held.thumb]), ahead = new THREE.Vector3(...WAY[held.fingers]);
    grip = marker(b.inside(held.in), solve(held.at, scope));
    grip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(ahead), up, ahead));
  }
  return {
    root, contacts, ...(grip ? { grip } : {}), ...(top ? { top: solve(top.height, scope) } : {}),
    ...(Object.values(recipe.options).some((o) => o.moving) ? { change(now: Record<string, unknown>) { b.set(now); for (const move of b.movers) move(); } } : {}),
    ...(follows.length ? { follow(hands) { for (const m of follows) m.follow!(hands); } } : {}), ...(lives.length ? { live(clock) { for (const m of lives) m.live!(clock); } } : {}),
  };
}

/** Turns what stands in a recipe file into a prop. Throws a `RecipeError` that lists every mistake. */
export function propOf(id: string, input: unknown): PropDef {
  const recipe = readRecipe(id, input);
  return { kind: 'prop', id, recipe, options: optionsOf(recipe), moving: Object.keys(recipe.options).filter((n) => recipe.options[n]!.moving), create: (options, seed) => build(id, recipe, options, seed) };
}
