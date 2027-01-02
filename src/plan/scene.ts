import * as THREE from 'three';
import { say } from '../check/mistakes.ts';
import { checkScene, type Finding } from '../check/index.ts';
import { shotOf, type Shot } from '../check/shot.ts';
import type { Thing as Solid } from '../check/solid.ts';
import { registry } from '../engine/registry.ts';
import { VIEWS, parseScene, type SceneInput } from '../engine/scene.ts';
import { buildStage } from '../engine/stage.ts';
import type { Character } from '../engine/types.ts';
import { sceneOf } from '../assets/ways.ts';
import type { Use } from '../assets/recipe.ts';
import { aimAt, armOf, covers, type Arm } from './arm.ts';
import { backdropOf, hangs, tidied } from './backdrop.ts';
import { bodyOf, onGround, onTop, place, propThing, type Body, type New, type Region, type Wishes } from './layout.ts';
import { readPlan, wayOf } from './read.ts';
import { CELL, frameOf, seen, type Eye, type Frame } from './spots.ts';
import { POSES, USUAL, a, faceFor, hanging, inWords, mayStandOn, needsTable, optionsFor, recipeOf, within, type Free, type Plan, type PlaceWord, type Spot } from './words.ts';

type Props = NonNullable<SceneInput['props']>;
type Camera = NonNullable<SceneInput['camera']>;

/** Making a person takes longer than all the rest, so while `work` runs there is only one of them, used again for each scene. */
const made = new Map<string, Character>();
export function withOne<T>(id: string, work: () => T): T {
  const def = registry.characters.get(id)!;
  registry.characters.set(id, { ...def, create() {
    const one = made.get(id) ?? def.create();
    made.set(id, one);
    one.root.removeFromParent();
    for (const grip of Object.values(one.grips)) grip.clear();
    // The camera is aimed at his head, which is still tipped back for the last picture.
    one.setView?.({ body: 0, head: 0, pitch: 0 });
    return one;
  } });
  try { return work(); } finally { registry.characters.set(id, def); }
}

/** One thing still to be placed. `i`: its number in the plan; furniture that the engine adds has none. `under`: what it stands on, where that is also still to be placed. */
interface Rest { id: string; i?: number; options: Record<string, unknown>; on?: string; under?: Rest; place: PlaceWord; at?: Spot; faces?: 'viewer' | 'him' }
/** `glass`: beside his head the place has no wall. `about`: the number of the thing that the picture is about. `shown`: that thing and what it stands on, where he shows or points at it. */
interface Base { scene: SceneInput; main?: string; rest: Rest[]; free?: Free; way?: Use | undefined; about: number; shown: Rest[]; glass: boolean }

/** What floats over his head he shows with his arm up. Anything else lies beyond the table he stands at, so he stands at its end. */
const besideTable = ({ shown }: Base): boolean => shown.length > 0 && shown[0]!.place !== 'in the air';
const ROOMS = ['desk', 'counter'];
const isTable = (id: string): boolean => ROOMS.includes(id);
const nameIn = (props: Props, index: number): string => { const { id } = props[index]!, same = props.slice(0, index).filter((p) => p.id === id).length; return same ? `${id} ${same + 1}` : id; };

/** The first thing of a plan is what it is about, unless that is only a table. With `right` it must be able to stand on that side. */
function aboutOf(things: readonly { asset: string; on?: string; at?: Spot }[], right: boolean): number {
  const all = things.map((t, i) => ({ ...t, i })).filter((t) => t.asset !== 'confetti'), some = all.filter((t) => !isTable(t.asset));
  return ((right ? some.find((t) => t.on !== undefined || t.at !== 'left') : undefined) ?? some[0] ?? all[0])?.i ?? -1;
}

/** Rule 1: what he does gives pose, hands and camera, and brings what it needs. What the plan says about those things is taken over. `spilt`: for which things the plan's table has no room. */
function baseOf({ who = USUAL, does, things = [], backdrop }: Plan, angle: number, spilt: ReadonlySet<number>): Base {
  let scene: SceneInput, main: string | undefined, free: Free | undefined, way: Use | undefined;
  if ('pose' in does) {
    free = POSES[does.pose]!;
    scene = { mascot: who, pose: free.pose, props: structuredClone(free.props ?? []), camera: { angle, pitch: free.pitch } };
  } else {
    way = wayOf(does)!;
    main = does.asset;
    scene = { ...structuredClone(sceneOf(main, recipeOf(main).card, way, { options: optionsFor(main, does.choices, way) })), mascot: who };
    scene.camera = { ...scene.camera, angle };
  }
  const props = scene.props ??= [], rest: Rest[] = [];
  things.forEach((t, i) => {
    const options = optionsFor(t.asset, t.choices), mine = t.on === undefined && (t.place === undefined || t.place === 'in front of him') ? props.find((p) => p.id === t.asset && p.id !== main) : undefined;
    if (mine) { mine.options = { ...mine.options, ...options }; return; }
    const desk = props.find((p) => p.id === 'desk');
    if (t.asset === 'counter' && desk && t.on === undefined && (t.place === undefined || t.place === 'in front of him')) {
      const deep = (id: string): number => recipeOf(id).card.size[2], { height, width = 1.2, depth = deep('desk') } = (desk.options ?? {}) as { height?: number; width?: number; depth?: number };
      // It is not as deep as a desk. Its edge comes to where that of the desk was, as his hands are there.
      const [x, y, z] = desk.position ?? [0, 0, 0];
      desk.position = [x, y, Math.round((z - (depth - deep('counter')) / 2) * 100) / 100];
      Object.assign(desk, { id: 'counter', options: { ...(height ? { height } : {}), width: within('counter', 'width', width), ...options } });
      for (const p of props) if (p.on === 'desk') p.on = 'counter';
      // Its front is what makes it a shop, so the picture shows all of it.
      scene.camera = { angle, framing: 'all', pitch: 9 };
      return;
    }
    const floats = !!hanging(t.asset) && !mayStandOn(t.asset) && !recipeOf(t.asset).card.stands.includes('floor');
    rest.push({ id: t.asset, i, options, ...(t.on ? { on: t.on } : {}), place: t.place ?? (floats ? 'in the air' : 'beside him'), ...(t.at ? { at: t.at } : {}), ...(t.faces ? { faces: t.faces } : {}) });
  });
  const all = tables(rest, props, things.map((t) => t.place !== undefined), spilt);
  for (const r of all) r.options = { ...recipeOf(r.id).card.as[r.on !== undefined ? 'table' : r.place === 'on the wall' ? 'wall' : r.place === 'in the air' ? 'air' : 'floor'], ...r.options };
  const about = aboutOf(things, !!free?.shows), shown: Rest[] = [];
  if (free?.shows) for (let r = all.find((o) => o.i === about); r && !shown.includes(r); r = r.under) {
    shown.push(r);
    // His left arm shows it, so there it is, and beyond his finger.
    if (r.on !== undefined || r.place === 'in the air') continue;
    if (r.place === 'in front of him') r.place = 'beside him';
    r.at = 'right';
  }
  return { scene, rest: all, about, shown, glass: backdrop === 'office', ...(main ? { main } : {}), ...(free ? { free } : {}), way };
}

/** Rule 2: what belongs on a table stands on the one that is there, or gets one. So does what is too small to be seen on the floor. What a full table has no room for stands beside him. */
function tables(rest: Rest[], props: Props, placed: readonly boolean[], spilt: ReadonlySet<number>): Rest[] {
  const out = [...rest], given = (id: string): boolean => props.some((p) => p.id === id);
  const put = (r: Rest, id: string, under = given(id) ? undefined : out.find((o) => o.id === id && o !== r)): void => { r.on = id; if (under) r.under = under; };
  const there = (): void | [string, Rest?] => { const own = props.find((p) => isTable(p.id)), more = out.find((r) => isTable(r.id) && r.on === undefined && r.i !== undefined) ?? out.find((r) => isTable(r.id) && r.place !== 'behind him'); return own ? [own.id] : more ? [more.id, more] : undefined; };
  const late = (r: Rest): boolean => spilt.has(r.i!);
  for (const r of [...rest].sort((p, q) => Number(late(p)) - Number(late(q)))) {
    const spill = late(r);
    if (spill) { delete r.on; delete r.at; r.place = 'beside him'; }
    if (r.on !== undefined) { if (!given(r.on) && !out.some((o) => o.id === r.on && o !== r)) out.push({ id: r.on, options: {}, place: 'beside him' }); put(r, r.on); continue; }
    if (r.place === 'on the wall' || r.place === 'in the air' || !mayStandOn(r.id)) continue;
    const table = spill || r.place === 'behind him' ? undefined : there();
    if (!needsTable(r.id) && (spill || placed[r.i!] || !table)) continue;
    if (table) put(r, ...table);
    else {
      // One small desk for all that stands at the same place.
      let own = out.find((o) => o.id === 'desk' && o.i === undefined && o.place === r.place && !(spill && rest.some((q) => q.under === o && !late(q))));
      if (!own) out.push(own = { id: 'desk', options: {}, place: r.place, ...(r.at === 'left' || r.at === 'right' ? { at: r.at } : {}) });
      put(r, 'desk', own);
      delete r.at;
    }
  }
  return out;
}

/** What is known about him and the things of the base, seen from the chosen side. */
interface Measured { shot: Shot; eye: Eye; bodies: Body[]; ref: Eye; frame?: Frame; tall: number; angle: number; arm?: Arm }
const isShowing = ({ name }: Body): boolean => name === 'left arm' || name === 'left hand';
const HALF = Math.tan((18 * Math.PI) / 360);
const tallOf = (eye: Eye): number => 2 * eye.far * HALF;
const eyeAt = ({ right, up, back }: Eye, middle: THREE.Vector3, tall: number): Eye => ({ right, up, back, middle, far: tall / (2 * HALF) });
const frameAt = (eye: Eye): Frame => { const x = eye.middle.dot(eye.right), y = eye.middle.dot(eye.up), h = tallOf(eye) / 2; return { left: x - h, right: x + h, low: y - h, high: y + h }; };

/** `given`: to be seen as before. */
function measure({ scene, main, free }: Base, angle: number, given?: Eye): Measured {
  const own = scene.camera ?? {}, framing = own.framing === undefined || own.framing === 'all' ? 'full' : own.framing;
  const spec = parseScene({ ...scene, camera: { ...own, angle, framing, zoom: 1, shift: [0, 0] } }), stage = buildStage(spec), { camera } = stage;
  const axis = (n: 0 | 1 | 2) => new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, n), back = axis(2);
  const ref: Eye = { right: axis(0), up: axis(1), back, middle: camera.position.clone().addScaledVector(back, -stage.focus), far: stage.focus };
  // The approved picture, where the way has one.
  const { zoom = 1, shift = [0, 0] } = own, approved = scene.camera?.framing !== 'all' && (own.zoom !== undefined || own.shift !== undefined || own.framing !== undefined), tall = tallOf(ref) / zoom;
  const eye = given ?? (approved ? eyeAt(ref, ref.middle.clone().addScaledVector(ref.right, -shift[0] * tall).addScaledVector(ref.up, -shift[1] * tall), tall) : ref);
  const shot = shotOf(spec, stage, {}), bodies: Body[] = [];
  // A hand that does nothing counts as a part of its arm.
  const works = (side: 'L' | 'R') => !!free || !!spec.reach[`hand${side}`] || shot.items.some((i) => i.held === side || i.meet?.side === side || i.both);
  for (const [name, thing] of Object.entries(shot.parts)) bodies.push(bodyOf(eye, name, /head/.test(name) ? 'head' : /hand/.test(name) && works(/left/.test(name) ? 'L' : 'R') ? 'hand' : /hand/.test(name) ? 'arm' : /arm/.test(name) ? 'arm' : /leg/.test(name) ? 'leg' : 'body', thing));
  for (const item of shot.items) {
    const at = item.place.getWorldPosition(new THREE.Vector3()), z = new THREE.Vector3(0, 0, 1).transformDirection(item.place.matrixWorld);
    bodies.push(bodyOf(eye, item.name, item.spec.id === main ? 'main' : 'thing', item.thing, { at, yaw: (Math.atan2(z.x, z.z) * 180) / Math.PI, top: item.held ? undefined : item.prop.top }));
  }
  const arm = free?.shows && armOf(stage.character, eye, bodies.filter(isShowing).map((b) => b.shape));
  stage.dispose();
  return { shot, eye, bodies, ref, ...(arm ? { arm } : {}), ...(approved ? { frame: frameAt(eye) } : {}), tall: tallOf(eye), angle };
}

/** `full`: a table has no room for the thing of this number. */
interface Laid { m: Measured; pose?: SceneInput['pose']; props: Props; placed: { rest: Rest; body: Body; name: string }[]; failed?: Finding; full?: number | undefined }
const size = (r: Rest): number => { const [w, h, d] = recipeOf(r.id).card.size; return w * h * d; };
/** What he shows comes first, and what stands behind him last. Else tables before what stands on them, things with a spot of their own before the others, and the big ones first. */
function inOrder(rest: readonly Rest[], shown: readonly Rest[]): Rest[] {
  const deep = (r: Rest, seen = 0): number => { return r.under && seen < 9 ? 1 + deep(r.under, seen + 1) : 0; };
  const back = (r: Rest): boolean => r.place === 'behind him' && r.on === undefined && !rest.some((o) => o.under === r);
  return [...rest].sort((p, q) => Number(shown.includes(q)) - Number(shown.includes(p)) || Number(back(p)) - Number(back(q)) || deep(p) - deep(q) || Number(!p.at) - Number(!q.at) || size(q) - size(p) || (p.i ?? 99) - (q.i ?? 99));
}

/** Rule 3: each thing takes the best free spot of its place. */
function layOut(base: Base, m: Measured, seed: number, grow: number, taken: ReadonlyMap<Rest, [number, number][]>): Laid {
  const { rest, scene, free, shown } = base, arm = shown.length ? m.arm : undefined;
  // The arm follows what it shows, so until that has its place only the rest of him is in the way.
  const bodies = m.bodies.filter((b) => !arm || !isShowing(b)), props: Props = [...scene.props!], placed: Laid['placed'] = [], head = m.shot.parts.head.box.getCenter(new THREE.Vector3()), feet = new THREE.Vector3(head.x * 0.5, 0, 0);
  const hands = (['left hand', 'right hand'] as const).map((h) => m.shot.parts[h].box.getCenter(new THREE.Vector3()));
  const sits = m.shot.items.some((i) => i.meet?.to === 'seat');
  // Without a picture of its own the scene stays narrow, or he becomes tiny in it.
  const all = rest.some((r) => r.on === undefined && (/him$/.test(r.place) || (r.place === 'in the air' && recipeOf(r.id).card.stands.includes('floor'))) && !isTable(r.id)), wide = (): Wishes['wide'] => { const { left, right } = join(bodies.map((b) => frameOf(b.shape))); return { left, right, free: all ? 2 : 1.3 }; };
  // A table that the plan does not name stands on the side where the plan puts what is on it.
  const likes = (r: Rest): 'left' | 'right' | undefined => { const sides = r.i === undefined ? [...new Set(rest.filter((o) => o.under === r).map((o) => o.at))] : []; return sides.length === 1 && (sides[0] === 'left' || sides[0] === 'right') ? sides[0] : undefined; };
  // Two big things share the room.
  const broad = (r: Rest): boolean => r.on === undefined && /him$/.test(r.place) && !isTable(r.id) && recipeOf(r.id).card.size[0] > 0.6 && recipeOf(r.id).card.size[1] > 1.2, crowd = rest.filter(broad).length > 1;
  // Where the front is of glass, its wall begins a little beside his head, so that is where things hang.
  const face = frameOfThing(m.eye, m.shot.parts.head), middle = (face.left + face.right) / 2, room = Math.max(face.right - face.left, face.high - face.low) * 0.73 + 0.05;
  const clear: Wishes['judge'] = ({ x0, w }, dx) => { if (!base.glass) return 0; const from = (x0 + dx) * CELL, to = from + w * CELL; return Math.max(0, room - Math.max(from - middle, middle - to)) * 5; };
  const aside = besideTable(base);
  let pose: SceneInput['pose'];
  for (const r of inOrder(rest, shown)) {
    // A second one of a kind is no exact copy of the first.
    const copy = r.i === undefined ? 0 : props.filter((p) => p.id === r.id).length, item: New = { id: r.id, options: { ...r.options }, seed: seed + copy };
    if (r.id === 'desk' || r.id === 'counter') {
      const load = rest.filter((o) => o.under === r).reduce((s, o) => s + Math.max(recipeOf(o.id).card.size[0], 0.2) + 0.14, 0), facing = r.place === 'in front of him';
      item.options = { ...(sits && facing ? { height: 0.61 } : {}), width: within(r.id, 'width', Math.min(1.6, Math.max(facing ? (aside ? 1 : 1.3) : 0.6, load)) + grow * 0.2), ...item.options };
    }
    if (crowd && broad(r) && 'width' in item.options) item.options.width = within(r.id, 'width', Number(item.options.width) * 0.8);
    const fixed: Props[number] = { id: r.id, ...(Object.keys(item.options).length ? { options: item.options } : {}), ...(copy ? { seed: seed + copy } : {}) };
    const put = (body: Body, entry: Props[number]): void => { bodies.push(body); props.push(entry); body.name = nameIn(props, props.length - 1); placed.push({ rest: r, body, name: body.name }); };
    const goal = arm && r === shown[0] ? arm : undefined;
    let regions: Region[];
    if (r.on !== undefined) {
      const base = r.under ? placed.find((p) => p.rest === r.under)?.body : bodies.find((b) => b.name === r.on);
      if (!base?.top) return { m, props, placed, failed: say(`things[${r.i}]`, `nothing can stand on ${a(r.on)} here`, `set things[${r.i}].on to "desk"`) };
      regions = [onTop(base, r.at, m.angle, r.faces, hands)];
    } else if (r.place === 'in the air') {
      const way = hanging(r.id)!, [x, , z] = way.position!, around = x === 0 && z === 0;
      item.options = { ...way.options, ...item.options };
      const pointed = !!free && [way.pose].flat().includes(free.pose);
      if (goal && !around && !pointed && way.position![1] > 1) {
        // At the height of his eyes, where the arm can show it.
        item.scale = way.scale ?? 1;
        const { thing } = propThing(item, 0);
        regions = ground(r, item, 'on the wall', 0).map((region) => ({ ...region, y: head.y - thing.box.getCenter(new THREE.Vector3()).y }));
      } else if (around || way.position![1] > 1) {
        // Around him, or a sign over his head.
        const { thing } = propThing({ ...item, scale: way.scale ?? 1 }, 0), top = m.shot.parts.head.box.max.y, at = around ? new THREE.Vector3() : pointed ? new THREE.Vector3(...way.position!) : new THREE.Vector3(head.x, top + 0.07 - thing.box.min.y, head.z);
        const body = bodyOf(m.eye, r.id, 'thing', { ...thing, ...(around ? { faces: [] } : {}), box: thing.box.clone().translate(at) }, { at });
        put(around ? body : bodyOf(m.eye, r.id, 'thing', shift(thing, at), { at }), { ...fixed, options: item.options, position: round(at), ...(way.rotation ? { rotation: way.rotation } : {}), ...(way.scale ? { scale: way.scale } : {}) });
        if (goal) follow(goal, body);
        continue;
      } else regions = ground(r, item, 'beside him');
    } else regions = ground(r, item, r.place);
    const tries = regions.map((region) => place(m.eye, bodies, item, region, { ...(r.on !== undefined || r.place !== 'in front of him' ? (m.frame ? { frame: m.frame } : { wide: wide() }) : {}), taken: taken.get(r) ?? [], judge: goal ? judgeOf(goal, r.place === 'on the wall' ? clear : undefined) : r.place === 'on the wall' ? clear : arm && shown.includes(r) ? beyond(arm, shown[0]!, Number(item.options.width ?? 0)) : undefined, ...(arm && !isTable(r.id) ? { arm: CROSSED } : {}) })).filter((t) => t !== undefined), best = tries.sort((p, q) => p.cost - q.cost)[0];
    if (!best) return { m, props, placed, ...noRoom(r, rest, m, bodies, item, hands, regions[0]?.on) };
    const { body } = best, { on } = body;
    if (!on) put(body, { ...fixed, options: item.options, position: round(body.at), ...(body.yaw ? { rotation: [0, body.yaw, 0] } : {}), ...(item.scale && item.scale !== 1 ? { scale: item.scale } : {}) });
    else {
      const local = body.at.clone().sub(on.at).applyAxisAngle(new THREE.Vector3(0, 1, 0), (-on.yaw * Math.PI) / 180), yaw = Math.round(body.yaw - on.yaw);
      put(body, { ...fixed, on: on.name, position: round(local.setY(0)), ...(yaw ? { rotation: [0, yaw, 0] } : {}) });
    }
    if (goal) follow(goal, body);
    function ground(r: Rest, item: New, word: PlaceWord, wall = -1.2): Region[] {
      const { thing, top } = propThing(item, 0);
      return onGround(word, { size: thing.box.getSize(new THREE.Vector3()), top: top !== undefined && isTable(r.id) }, m.angle, { at: r.at, likes: likes(r), faces: r.faces, wall, body: feet, ends: aside, table: bodies.find((b) => isTable(b.name) && b.at.z > feet.z + 0.2)?.thing.box });
    }
  }
  return { m, ...(pose ? { pose } : {}), props, placed };
  /** His arm turns to where the thing now is, and from here on is in the way of others. */
  function follow(arm: Arm, body: Body): void {
    const aimed = aimAt(arm, flat(m.eye, body.heart ?? body.thing.box.getCenter(new THREE.Vector3())));
    if (aimed && Math.abs(aimed.turn) >= 1) {
      pose = { name: free!.pose, joints: { shoulderL: arm.turned(aimed.turn) } };
      m = measure({ ...base, scene: { ...scene, pose } }, m.angle, m.eye);
    }
    bodies.push(...m.bodies.filter(isShowing));
  }
}
const flat = (eye: Eye, p: THREE.Vector3): [number, number] => { const [x, y] = seen(eye, p); return [x, y]; };
/** How much of anything his showing arm may hide. */
const CROSSED = 0.03;
/** About so many cells has his hand. */
const HAND = 40;
/** A table stands where what he shows on it can lie beyond his hand. */
const beyond = (arm: Arm, { id, at }: Rest, width: number): Wishes['judge'] => (_, __, ___, [x, y]) => (aimAt(arm, [x + (at === 'left' ? -0.3 : at === 'right' ? 0.3 : 0) * width - recipeOf(id).card.size[0] / 2, y + 0.5]) ? 0 : undefined);
/** What he shows lies beyond his hand, and where the arm need not turn far. */
const judgeOf = (arm: Arm, more?: Wishes['judge']): Wishes['judge'] => (shape, dx, dy, heart) => {
  const aimed = aimAt(arm, heart), hidden = aimed && covers(arm, aimed.turn, shape, dx, dy);
  return aimed === undefined || hidden! > CROSSED * shape.count ? undefined : hidden! / HAND / 6 + aimed.missed / 60 + Math.abs(aimed.turn) / 600 + (more?.(shape, dx, dy, heart) ?? 0);
};
const round = (v: THREE.Vector3): [number, number, number] => v.toArray().map((n) => Math.round(n * 100) / 100 + 0) as [number, number, number];
const shift = (thing: Solid, by: THREE.Vector3): Solid => ({ ...thing, box: thing.box.clone().translate(by), faces: thing.faces.map((f) => ({ ...f, box: f.box.clone().translate(by), points: f.points.map((v, i) => v + [by.x, by.y, by.z][i % 3]!) })) });

/** Nothing free: says whether it is too large, or which other spot would do. */
function noRoom(r: Rest, rest: readonly Rest[], m: Measured, bodies: readonly Body[], item: New, hands: readonly THREE.Vector3[], base?: Body): Pick<Laid, 'failed' | 'full'> {
  const i = r.i ?? rest.find((o) => o.under === r)?.i ?? 0, at = `things[${i}]`, name = inWords(r.id);
  if (r.on === undefined || !base) return { failed: say(at, `there is no free place ${r.place} for the ${name}`, `leave out ${at}, or set ${at}.place to ${r.place === 'behind him' ? '"beside him"' : '"behind him"'}`) };
  const full = isTable(r.on) ? { full: r.i } : {}, fits = (on: readonly Body[], spot?: Spot) => place(m.eye, on, item, onTop(base, spot, m.angle, r.faces, hands), {});
  if (!fits([])) return { ...full, failed: say(at, `${a(r.id)} is too large to stand on ${a(r.on)}`, r.on === 'desk' ? `remove ${at}.on and add "place": "beside him"` : `set ${at}.on to "desk"`) };
  const others = (['left', 'middle', 'right', 'front', 'back'] as const).filter((s) => s !== r.at && fits(bodies, s));
  return { ...full, failed: others.length ? say(at, `there is no free spot ${r.at ? `"${r.at}" ` : ''}on the ${inWords(r.on)} for the ${name}`, `set ${at}.at to ${others.map((s) => JSON.stringify(s)).join(' or ')}`) : say(at, `the ${inWords(r.on)} is full, or the ${name} would hide his face or his work`, `leave out ${at}, or remove ${at}.on and add "place": "${mayStandOn(r.id) && !recipeOf(r.id).card.stands.includes('floor') ? 'behind him' : 'beside him'}"`) };
}

const join = (frames: readonly Frame[]): Frame => ({ left: Math.min(...frames.map((f) => f.left)), right: Math.max(...frames.map((f) => f.right)), low: Math.min(...frames.map((f) => f.low)), high: Math.max(...frames.map((f) => f.high)) });
const meet = (p: Frame, q: Frame): Frame => ({ left: Math.max(p.left, q.left), right: Math.min(p.right, q.right), low: Math.max(p.low, q.low), high: Math.min(p.high, q.high) });
function frameOfThing(eye: Eye, { faces }: Solid): Frame {
  const p = new THREE.Vector3(), out: Frame = { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity };
  for (const { points } of faces) for (let i = 0; i < points.length; i += 9) { const [x, y] = seen(eye, p.fromArray(points, i)); out.left = Math.min(out.left, x); out.right = Math.max(out.right, x); out.low = Math.min(out.low, y); out.high = Math.max(out.high, y); }
  return out;
}

/** The share of the picture that stays empty at each side. */
const EDGE = 0.06;
/** Rule 4: the camera shows his face, his hands and all things; of big ones enough to know them. What he works with stays large. */
function aim(base: Base, { m, placed }: Laid, edge: number): Camera {
  const own = base.scene.camera ?? {}, { parts } = m.shot;
  if (!placed.length && base.way) return own;
  const main = m.bodies.find((b) => b.part === 'main'), stands = placed.some((p) => p.body.on === undefined && p.rest.place !== 'on the wall' && p.rest.place !== 'in the air' && !isTable(p.rest.id)), whole = !m.frame && (stands || placed.every((p) => p.rest.place === 'in the air') || m.bodies.some((b) => b.name === 'counter'));
  const shown = placed.filter((p) => p.rest.id !== 'confetti' && (whole || p.rest.id !== 'desk' || (besideTable(base) && p.rest.place === 'in front of him'))), small = shown.filter((p) => p.rest.id === 'desk' || (!isTable(p.rest.id) || whole) && p.body.thing.box.getSize(new THREE.Vector3()).y <= 0.9), big = shown.filter((p) => !small.includes(p));
  // What he works with must still be seen well, and the smallest thing be known. Big ones may be cut for that.
  const upTo = (body: Body, share: number): number => Math.sqrt((body.shape.count * CELL * CELL) / share), most = Math.min(2.9, ...(main ? [upTo(main, 0.01)] : []), ...small.map((p) => upTo(p.body, 0.006)));
  const tables = [...m.bodies, ...placed.map((p) => p.body)].filter((b) => isTable(b.name)).map((b) => b.thing), feet: Solid = { ...parts['left leg'], faces: [...parts['left leg'].faces, ...parts['right leg'].faces] };
  let eye = m.frame ? m.eye : eyeAt(m.ref, m.ref.middle, whole ? tallOf(m.ref) : 1.3);
  for (let round = 0; round < 4; round++) {
    const inOwn = (f: Frame): Frame => (m.frame ? meet(f, { left: m.frame.left + 0.02, right: m.frame.right - 0.02, low: m.frame.low, high: m.frame.high - 0.02 }) : f);
    const his = [parts.head, parts['left hand'], parts['right hand'], ...(whole ? [parts.body, parts['left leg'], parts['right leg']] : []), ...(main ? [main.thing] : []), ...m.bodies.filter((b) => !main && b.part === 'thing' && !b.top && !/chair/.test(b.name)).map((b) => b.thing)].map((t) => inOwn(frameOfThing(eye, t)));
    const hard = join([...his, ...small.map((p) => frameOfThing(eye, p.body.thing))]);
    // Of a big thing on the ground the upper part says enough, where the picture ends at his waist. At the sides it is never cut.
    const soft = join([hard, ...big.map((p) => { const f = frameOfThing(eye, p.body.thing); return whole || p.body.on ? f : { ...f, low: f.high - (isTable(p.rest.id) ? 0.4 : 0.55) * (f.high - f.low) }; })]);
    const need = (f: Frame): number => Math.max(f.right - f.left, f.high - f.low) / (1 - 2 * edge), least = m.frame ? m.tall : whole ? 0 : 1.3;
    let tall = Math.max(need(hard), least, Math.min(need(soft), Math.max(most, least)));
    const pick = (low: number, high: number, now: number, must: readonly [number, number]): number => { const h = tall / 2 - edge * tall, into = (v: number, [p, q]: readonly [number, number]) => (q - p > 2 * h ? (p + q) / 2 : Math.max(q - h, Math.min(p + h, v))); return into(into(now, [low, high]), must); };
    const grew = !m.frame || tall > m.tall * 1.02, x0 = eye.middle.dot(eye.right), y0 = eye.middle.dot(eye.up), head = frameOfThing(eye, parts.head);
    // Nobody is cut off at his ankles: below the knee all of him is shown, and the legs of his table. Behind a table the cut may be lower.
    const ends = Math.min(hard.low - edge * tall, soft.high + edge * tall - tall), ground = frameOfThing(eye, feet).low;
    if (!whole && grew && ends < ground + (tables.length ? 0.1 : 0.42)) { hard.low = soft.low = Math.min(hard.low, ground, ...tables.map((t) => frameOfThing(eye, t).low)); tall = Math.max(tall, need(hard), Math.min(need(soft), most)); }
    const x = pick(soft.left, soft.right, grew ? (soft.left + soft.right) / 2 : x0, [hard.left, hard.right]);
    const y = pick(soft.low, soft.high, grew ? (whole ? (soft.low + soft.high) / 2 : Math.max(head.high + 0.1 * tall, Math.min(head.high + 0.2 * tall, hard.low + 0.88 * tall)) - tall / 2) : y0, [hard.low, hard.high]);
    eye = eyeAt(m.ref, m.ref.middle.clone().addScaledVector(m.ref.right, x - m.ref.middle.dot(m.ref.right)).addScaledVector(m.ref.up, y - m.ref.middle.dot(m.ref.up)), tall);
  }
  const tall = tallOf(eye), by = m.ref.middle.clone().sub(eye.middle), two = (v: number): number => Math.round(v * 100) / 100 + 0;
  const framing = own.framing === undefined || own.framing === 'all' ? 'full' : own.framing;
  return { ...own, angle: m.angle, framing, zoom: two(tallOf(m.ref) / tall), shift: [two(by.dot(m.ref.right) / tall), two(by.dot(m.ref.up) / tall)] };
}

/** Rule 5: the place has room for what the scene brings, and a wall where something hangs. */
function placeOf(plan: Plan, { m, placed, props }: Laid): SceneInput['backdrop'] {
  const middle = (t: Solid): number => flat(m.eye, t.box.getCenter(new THREE.Vector3()))[0], head = middle(m.shot.parts.head), hung = [...m.shot.items.filter((i) => hangs(i.spec)).map((i) => i.thing), ...placed.filter((p) => p.rest.place === 'on the wall').map((p) => p.body.thing)];
  const big = placed.some((p) => p.body.thing.box.getSize(new THREE.Vector3()).y > 0.9 || p.rest.place === 'on the wall');
  return backdropOf(plan, big || props.some((p) => isTable(p.id)), new Set(hung.map((t) => (middle(t) < head ? 'left' : 'right'))));
}

/** Rule 6: with empty hands he turns to what the picture is about. */
function lookAt({ free, scene, main, about }: Base, { m, placed }: Laid, name: string): Pick<SceneInput, 'face' | 'headTurn'> {
  const own = typeof scene.face === 'object' ? scene.face.gaze : undefined, first = placed.find((p) => p.rest.i === about) ?? placed.filter((p) => p.rest.i !== undefined && p.rest.id !== 'confetti').sort((p, q) => p.rest.i! - q.rest.i!)[0];
  if (!free?.looks || !first || main) return { face: own ? { name, gaze: own } : name, ...(scene.headTurn === undefined ? {} : { headTurn: scene.headTurn }) };
  const to = (first.body.heart?.clone() ?? first.body.thing.box.getCenter(new THREE.Vector3())).sub(m.shot.parts.head.box.getCenter(new THREE.Vector3())), turned = (Math.atan2(to.x, to.z) * 180) / Math.PI, [most, part] = free.shows ? [30, 0.4] : [20, 0.25], turn = Math.round(Math.max(-most, Math.min(most, turned * part)));
  return { face: { name, gaze: [Math.sign(turn) * 0.003, to.y < -0.3 ? -0.003 : to.y > 0.25 ? 0.003 : 0] }, ...(turn ? { headTurn: turn } : {}) };
}

/** What is tried one after another when something is wrong: a wider table, then another angle. */
function attempts({ does }: Plan): { angle: number; grow: number }[] {
  const way = wayOf(does), own = way && [way.camera?.angle ?? 0].flat().map((v) => (typeof v === 'number' ? v : VIEWS[v].yaw));
  const angles = own ? (own.length > 1 ? own : [own[0]!, own[0]! + 10, own[0]! - 10]) : POSES[(does as { pose: string }).pose]!.among;
  return [[0, 0], [0, 1], [1, 0], [1, 1], [0, 2], [2, 1]].flatMap(([a, grow]) => (angles[a!] === undefined ? [] : [{ angle: angles[a!]!, grow: grow! }]));
}
/** So many more tries when all that is left is worth a look, but not wrong. */
const PATIENCE = 2;
/** How often the spot of a thing that is in the way is given up, before anything else changes. */
const MOVES = 2;

export interface Made { scene?: SceneInput; mistakes: Finding[]; warnings: Finding[]; tries: number }
/** From a plan to a whole scene that passes the check, or to what must change in the plan. The same plan and seed always give the same scene. */
export function makeScene(input: unknown, seed = 1): Made {
  const { plan, mistakes } = readPlan(input);
  if (!plan) return { mistakes, warnings: [], tries: 0 };
  return withOne(plan.who ?? USUAL, () => {
    const spilt = new Set<number>(), first = tryAll(plan, seed, spilt);
    // What a full table has no room for goes beside it, one thing after another.
    for (let made = first; ; made = tryAll(plan, seed, spilt)) {
      if (made.scene) return made;
      if (made.full === undefined || spilt.has(made.full)) return first;
      spilt.add(made.full);
    }
  });
}
/** The attempts one after another, until one is without a fault. */
function tryAll(plan: Plan, seed: number, spilt: ReadonlySet<number>): Made & { full?: number } {
  let full: number | undefined, best: { scene: SceneInput; errors: Finding[]; warnings: Finding[]; laid: Laid; bad: number } | undefined, failed: Finding | undefined, tries = 0, patience = PATIENCE;
  const alone = !plan.things?.length && 'pose' in plan.does ? POSES[plan.does.pose]!.alone.map((angle) => ({ angle, grow: 0 })) : undefined;
  for (const { angle, grow } of alone ?? attempts(plan)) {
    const taken = new Map<Rest, [number, number][]>(), base = baseOf(plan, angle, spilt);
    for (const p of base.scene.props!) if (grow && isTable(p.id)) p.options = { ...p.options, width: within(p.id, 'width', Number(p.options?.width ?? 1.3) + grow * 0.2) };
    const m = measure(base, angle);
    for (let round = 0; round <= MOVES; round++) {
      const laid = layOut(base, m, seed, grow, taken);
      if (laid.failed) { failed ??= laid.failed; full ??= laid.full; break; }
      const { scene: own } = base, camera = aim(base, laid, EDGE + 0.02 * round);
      const whole: SceneInput = {
        mascot: own.mascot, pose: laid.pose ?? own.pose!, ...(own.hands ? { hands: own.hands } : {}), ...(own.reach ? { reach: own.reach } : {}), ...lookAt(base, laid, plan.face ?? faceFor(base.free)),
        props: laid.props, backdrop: placeOf(plan, laid)!, seed, camera,
      };
      if (!laid.props.length) delete whole.props;
      const scene = laid.props.length ? tidied(whole) : whole;
      tries++;
      const found = checkScene(scene), errors = found.filter((f) => f.level === 'error'), mine = new Set(laid.placed.map((p) => p.name)), about = (f: Finding, name: string) => f.what.split(' and ').includes(name);
      // What an approved way has by itself is no news.
      const warnings = found.filter((f) => f.level === 'warning' && (base.free || [...mine].some((n) => about(f, n))));
      // Rather a fault of something else than of what the picture is about, as the plan is then asked to leave that out.
      const main = laid.placed.find((p) => p.rest.i === base.about)?.name, bad = errors.length + (main && errors.some((f) => about(f, main)) ? 0.5 : 0);
      if (!best || bad < best.bad || (bad === best.bad && warnings.length < best.warnings.length)) best = { scene, errors, warnings, laid, bad };
      if (!errors.length && !warnings.length) return { scene, mistakes: [], warnings: [], tries };
      // Another spot does not make a small thing larger.
      if (!best.errors.length && (best.warnings.every((f) => f.check === 'picture' && !/ and /.test(f.what)) || patience-- === 0)) return { scene: best.scene, mistakes: [], warnings: best.warnings, tries };
      const wrong = laid.placed.filter((p) => [...errors, ...warnings].some((f) => f.check !== 'picture' && about(f, p.name) || (f.check === 'picture' && / and /.test(f.what) && about(f, p.name))));
      if (!wrong.length && round > 0) break;
      for (const p of wrong) taken.set(p.rest, [...(taken.get(p.rest) ?? []), [p.body.at.x, p.body.at.z]]);
    }
  }
  if (best && !best.errors.length) return { scene: best.scene, mistakes: [], warnings: best.warnings, tries };
  return { mistakes: best ? best.errors.map((f) => inPlan(f, best!.laid)) : [failed!], warnings: best?.warnings ?? [], tries, ...(full === undefined ? {} : { full }) };
}
/** A fault of the best scene, in the terms of the plan. */
function inPlan(f: Finding, { placed }: Laid): Finding {
  const hit = placed.find((p) => p.rest.i !== undefined && f.what.split(' and ').includes(p.name)), at = hit ? `things[${hit.rest.i}]` : 'does';
  return say(at, f.problem, hit ? `leave out ${at}, or give it another place` : 'choose another way or pose');
}
