import * as THREE from 'three';
import { registry } from '../engine/registry.ts';
import { set, the, type Finding } from './finding.ts';
import { moveTo, onDesk } from './hands.ts';
import type { Item, Shot } from './shot.ts';
import { SKIN, isFloor } from './shot.ts';
import { heightsAt, overlap, type Thing } from './solid.ts';

const cm = (v: number): number => Math.round(v * 1000) / 10;
type P = readonly [number, number];

const cross = (o: P, a: P, b: P): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Points spread evenly over the ground inside the outline of `low`, n + 1 across and along. */
function spread(low: P[], n: number): P[] {
  low.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (from: P[]) => from.reduce<P[]>((h, p) => { while (h.length > 1 && cross(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop(); h.push(p); return h; }, []).slice(0, -1);
  const hull = [...half(low), ...half(low.toReversed())], inside = (p: P) => hull.every((a, i) => cross(a, hull[(i + 1) % hull.length]!, p) >= -1e-9);
  const [x0, z0, x1, z1] = low.reduce(([a, b, c, d], [x, z]) => [Math.min(a, x), Math.min(b, z), Math.max(c, x), Math.max(d, z)] as const, [Infinity, Infinity, -Infinity, -Infinity] as const);
  const out: P[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p: P = [x0 + ((x1 - x0) * (i + 0.013)) / (n + 0.03), z0 + ((z1 - z0) * (j + 0.017)) / (n + 0.03)]; if (inside(p)) out.push(p); }
  return out.length ? out : [[(x0 + x1) / 2, (z0 + z1) / 2]];
}

/** Points on the ground that a thing covers with its lowest 1.5 cm: each of its feet for itself, such as every stone of a row. */
function footOf(thing: Thing): P[] {
  const y = thing.box.min.y + 0.015, feet = thing.faces.filter(({ box }) => box.min.y < y).map(({ points }) => {
    const low: P[] = [];
    for (let i = 0; i < points.length; i += 3) if (points[i + 1]! < y) low.push([points[i]!, points[i + 2]!]);
    return low;
  });
  return feet.flatMap((low) => spread(low, feet.length > 3 ? 3 : 9));
}

/** The highest surface under a point, not higher than `below`. */
const surfaceUnder = (things: readonly Thing[], [x, z]: P, below: number, floor: number): { y: number; thing?: Thing } => {
  let best: { y: number; thing?: Thing } = { y: floor };
  for (const thing of things) for (const y of heightsAt(thing, x, z)) if (y <= below && y > best.y) best = { y, thing };
  return best;
};
const standsOn = (item: Item, other: Item): boolean => item.on === other || (!!item.on && standsOn(item.on, other));

const standsOf = (id: string): readonly string[] => registry.props.get(id)?.recipe?.card.stands ?? [];
/** Nobody puts these on the floor, as their cards say. */
const isForTables = (id: string): boolean => standsOf(id).includes('table') && !standsOf(id).includes('floor');
/** These fly, float or fall, such as confetti or an idea over his head. */
const isForAir = ({ spec, on }: Item): boolean => !on && standsOf(spec.id).includes('air') && !isForTables(spec.id);

/** Props that hang in the air, have sunk into something, or stand half beside it. */
export function checkProps({ items, floor }: Shot): Finding[] {
  const out: Finding[] = [];
  for (const item of items) {
    if (item.held || (item.both && item.on === undefined) || isForAir(item) || (!item.on && isFloor(item))) continue; // a floor lies in the ground
    const { thing, name, on } = item, own = new THREE.Matrix4().copy(item.place.matrixWorld).invert(), p = new THREE.Vector3();
    let least = Infinity;
    for (const { points } of thing.faces) for (let i = 0; i < points.length; i += 3) least = Math.min(least, p.fromArray(points, i).applyMatrix4(own).y);
    if (least > 0.05) continue; // made to hang: a board without a stand
    const say = (level: Finding['level'], problem: string, amount: number, unit: 'cm' | '%', fix: string, what = name) => out.push({ level, check: 'stand', what, problem, amount, unit, try: fix });
    const others = items.filter((o) => o !== item && !standsOn(o, item) && !o.held && !o.both), low = thing.box.min.y, y = item.spec.position?.[1] ?? 0, at = (to: number): number[] => { const [x, , z] = item.spec.position ?? [0, 0, 0]; return [x, to, z]; };
    const top = on ? on.place.localToWorld(new THREE.Vector3(0, on.prop.top!, 0)).y : floor, sunk = top - low;
    if (sunk > 0.012 && Math.abs(y) > 1e-6) { say('error', `${the(name, 'is')} sunk ${cm(sunk)} cm into the ${on?.name ?? 'floor'}`, cm(sunk), 'cm', set(['props', item.index, 'position'], at(0)), on ? `${name} and ${on.name}` : name); continue; }
    if (sunk > 0.012) { say(sunk > 0.03 ? 'error' : 'warning', `${the(name, 'is')} tilted and ${cm(sunk)} cm deep in the ${on?.name ?? 'floor'}`, cm(sunk), 'cm', set(['props', item.index, 'rotation'], [0, item.spec.rotation?.[1] ?? 0, 0])); continue; }
    const things = others.map((o) => o.thing), foot = footOf(thing), gaps = foot.map((f) => low - surfaceUnder(things, f, low + 0.02, floor).y), gap = Math.min(...gaps), rests = gaps.filter((g) => g < gap + 0.02).length / gaps.length;
    const middle: P = [(thing.box.min.x + thing.box.max.x) / 2, (thing.box.min.z + thing.box.max.z) / 2];
    const table = others.find((o) => o.prop.top !== undefined && o.thing.box.min.x < middle[0] && o.thing.box.max.x > middle[0] && o.thing.box.min.z < middle[1] && o.thing.box.max.z > middle[1]);
    const ontoTable = (t: Item): string => { const q = t.place.worldToLocal(thing.box.getCenter(new THREE.Vector3())); return `${set(['props', item.index, 'on'], t.spec.id)} and ${set(['props', item.index, 'position'], [Math.round(q.x * 100) / 100, 0, Math.round(q.z * 100) / 100])}`; };
    if (!on && !table && !item.meet && isForTables(item.spec.id) && low < floor + 0.02) {
      const desk = items.find((o) => o.spec.id === 'desk' && o.index < item.index);
      out.push({ level: 'error', check: 'stand', what: name, problem: `${the(name, 'stands')} on the floor, where nobody puts one`, try: desk ? `${set(['props', item.index, 'on'], 'desk')} and ${set(['props', item.index, 'position'], [desk.thing.box.getCenter(new THREE.Vector3()).x < 0 ? 0.3 : -0.3, 0, 0])}` : `remove props[${item.index}]` });
      continue;
    }
    const toMiddle = on ? on.thing.box.getCenter(new THREE.Vector3()).sub(thing.box.getCenter(new THREE.Vector3())).setY(0) : new THREE.Vector3();
    if (gap > 0.012) {
      say(gap > 0.02 ? 'error' : 'warning', `${the(name, 'hangs')} ${cm(gap)} cm in the air`, cm(gap), 'cm', on && gap < 0.4 && Math.abs(y - gap) < 0.02 ? set(['props', item.index, 'position'], at(0)) : table && !on ? ontoTable(table) : on ? (item.meet ? moveTo(on, toMiddle.multiplyScalar(-0.7)) : moveTo(item, toMiddle.multiplyScalar(0.6))) : gap > 0.25 ? onDesk(item, new THREE.Vector3(0, gap, 0)) : set(['props', item.index, 'position'], at(floor)));
    } else if (rests < 0.97) {
      const over = Math.round((1 - rests) * 100), middleX = on ? (on.thing.box.min.x + on.thing.box.max.x) / 2 : 0;
      const wide = 2 * Math.max(thing.box.max.x - middleX, middleX - thing.box.min.x) + 0.1, long = on?.spec.id === 'desk' && thing.box.max.x - thing.box.min.x > 0.8 * (on.thing.box.max.x - on.thing.box.min.x);
      const move = on && long ? set(['props', on.index, 'options', 'width'], Math.round(wide * 10) / 10) : item.meet?.side && on ? moveTo(on, toMiddle.multiplyScalar(-0.7)) : moveTo(item, toMiddle.setLength(Math.min(toMiddle.length(), 0.12 + (over / 100) * 0.25)));
      say(over > 15 ? 'error' : 'warning', `${over}% of the foot of the ${name} is over the edge${on ? ` of the ${on.name}` : ''}`, over, '%', move, on ? `${name} and ${on.name}` : name);
    } else if (!on && table && gap < 0.012 && low < floor + 0.02 && thing.box.max.y < table.thing.box.max.y - 0.05) {
      say('error', `${the(name, 'stands')} on the floor under the ${table.name}`, cm(table.thing.box.max.y - low), 'cm', ontoTable(table), `${name} and ${table.name}`);
    }
  }
  return out;
}

/** Does he stand on something, and if he sits, on what? */
export function checkBody({ spec, stage, parts, items, floor }: Shot): Finding[] {
  const out: Finding[] = [], { joints } = stage.character, at = (n: keyof typeof joints) => joints[n].getWorldPosition(new THREE.Vector3());
  const say = (level: Finding['level'], what: string, problem: string, amount: number | undefined, fix: string) => out.push({ level, check: 'stand', what, problem, ...(amount === undefined ? {} : { amount, unit: 'cm' as const }), try: fix });
  const all = Object.values(parts), low = Math.min(...all.map((p) => p.box.min.y)), lowest = all.find((p) => p.box.min.y === low)!, loose = items.filter((i) => !i.held && !i.both);
  const under = Math.min(...footOf(lowest).map((f) => low - surfaceUnder(loose.map((i) => i.thing), f, low + 0.03, floor).y));
  const offset = typeof spec.pose === 'object' ? spec.pose.offset : undefined, toFloor = typeof spec.pose === 'object' && spec.pose.ground === false ? 'remove pose.ground and pose.offset' : set(['position'], [spec.position[0], 0, spec.position[2]]);
  if (under > 0.02) say('error', 'body', `he hovers ${cm(under)} cm above the floor`, cm(under), toFloor);
  if (floor - low > 0.02) say('error', 'body', `he is sunk ${cm(floor - low)} cm into the floor`, cm(floor - low), offset ? toFloor : 'remove pose.ground');

  // A cushion gives way under him, but only where he sits.
  for (const item of loose) {
    const marker = item.prop.contacts?.seat?.at.getWorldPosition(new THREE.Vector3());
    if (!marker || item.meet) continue;
    const hips = at('hips'), sits = hips.y - floor < 0.5, beside = marker.sub(hips).setY(0).length();
    if ((sits && beside < 0.12) || !(['body', 'left leg', 'right leg'] as const).some((n) => (overlap(parts[n], item.thing)?.thick ?? 0) > 2 * SKIN)) continue;
    out.push({ level: 'error', check: 'stand', what: `body and ${item.name}`, problem: sits ? `he sits ${Math.round(beside * 100)} cm beside the middle of the ${item.name}, which runs through him` : `he does not sit, and the ${item.name} runs through his legs`, amount: Math.round(beside * 100), unit: 'cm', try: sits ? set(['props', item.index, 'meet'], 'seat') : moveTo(item, new THREE.Vector3(spec.position[0] + 0.7, 0, 0).sub(item.place.getWorldPosition(new THREE.Vector3()).setY(0).setZ(0))) });
  }

  // Both thighs level means he sits.
  const level = (['L', 'R'] as const).every((s) => { const thigh = at(`knee${s}`).sub(at(`hip${s}`)).normalize(); return Math.abs(thigh.y) < 0.62; }), hips = at('hipL').lerp(at('hipR'), 0.5), upright = at('chest').y - at('hips').y > 0.1;
  const seat = items.find((i) => i.meet?.to === 'seat') ?? loose.find((i) => i.prop.contacts?.seat && i.thing.box.distanceToPoint(hips) < 0.1);
  if (level && upright) {
    const ahead = new THREE.Vector3(0, 0, 1).transformDirection(joints.hips.matrixWorld).setY(0).normalize(), left = new THREE.Vector3(ahead.z, 0, -ahead.x), gaps: number[] = [];
    for (const x of [-0.08, -0.03, 0.03, 0.08]) for (const z of [-0.06, 0, 0.06, 0.12]) {
      const p = hips.clone().addScaledVector(left, x).addScaledVector(ahead, z), bottom = Math.min(...[parts.body, parts['left leg'], parts['right leg']].flatMap((t) => heightsAt(t, p.x, p.z)));
      const { y, thing } = surfaceUnder(loose.map((i) => i.thing), [p.x, p.z], hips.y, floor);
      if (Number.isFinite(bottom) && (thing || !seat)) gaps.push(bottom - y);
    }
    const gap = Math.min(...gaps, seat ? Infinity : 9);
    if (!seat && gap > 0.05) say('error', 'body', 'he sits, but there is nothing under him', undefined, `add {"id": "chair", "meet": "seat", "options": {"seat": ${Math.max(0.2, Math.min(0.6, Math.round((hips.y - floor - 0.08) * 100) / 100))}}} to props, before the others`);
    else if (seat && gap > 0.025) {
      const has = seat.spec.options.seat, now = typeof has === 'number' ? has : 0.28;
      say(gap > 0.04 ? 'error' : 'warning', `body and ${seat.name}`, `he sits ${cm(gap)} cm above the ${seat.name}`, cm(gap), seat.spec.id === 'chair' ? set(['props', seat.index, 'options', 'seat'], Math.round((now + gap + 0.02) * 100) / 100) : `use a chair with "meet": "seat" instead of the ${seat.name}`);
    }
    // His hips are about 11 cm above what he sits on.
    const high = seat?.prop.contacts?.seat ? 0.11 - (at('hips').y - seat.prop.contacts.seat.at.getWorldPosition(new THREE.Vector3()).y) : 0;
    if (seat && high > 0.06) say('error', `body and ${seat.name}`, `the seat of the ${seat.name} is ${cm(high)} cm too high for him and goes into his legs`, cm(high), 'seat' in seat.spec.options || seat.spec.id === 'chair' ? set(['props', seat.index, 'options', 'seat'], Math.round((Number(seat.spec.options.seat ?? 0.28) - high) * 100) / 100) : set(['props', seat.index, 'position'], [0, 0, 0]));
    if (seat) {
      const turned = Math.round(new THREE.Vector3(0, 0, 1).transformDirection(seat.place.matrixWorld).setY(0).angleTo(ahead) * 180 / Math.PI);
      if (turned > 50) out.push({ level: 'error', check: 'stand', what: `body and ${seat.name}`, problem: `${the(seat.name, 'faces')} another way than he does`, amount: turned, unit: 'degrees', try: set(['props', seat.index, 'rotation'], [0, spec.turn, 0]) });
    }
  } else if (seat?.meet && !level) say('warning', `body and ${seat.name}`, `the ${seat.name} is brought to his seat, but he does not sit`, undefined, set(['pose'], 'sit'));
  return out;
}
