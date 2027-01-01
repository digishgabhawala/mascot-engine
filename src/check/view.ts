import * as THREE from 'three';
import { set, the, type Finding } from './finding.ts';
import { moveTo } from './hands.ts';
import { look, type Seen } from './picture.ts';
import { SIDES, handOf, isFloor, type Item, type Shot } from './shot.ts';
import type { Side } from '../engine/types.ts';

const share = (v: number): number => Math.round(v * 100);
const two = (v: number): number => Math.round(v * 100) / 100;

/** What the scene is about: what he holds or touches. Without that, what stands there by itself, but not a floor. */
function mainOf(items: readonly Item[]): Item[] {
  const busy = items.filter((i) => i.held || i.meet?.side || i.both);
  return busy.length ? busy : items.filter((i) => !i.prop.contacts?.seat && !isFloor(i) && !items.some((o) => o.on === i));
}

/** The change of a track that goes furthest from the still picture. -1 without a track. */
const furthest = (track: readonly { to: readonly [number, number] }[], from: readonly [number, number]): number => {
  const far = track.map(({ to }) => Math.hypot(to[0] - from[0], to[1] - from[1]));
  return far.indexOf(Math.max(...far));
};

/** Is everything that matters in the picture, large enough and not hidden? */
export function checkView(shot: Shot): Finding[] {
  const { spec, stage, parts, items, back, hands } = shot, { camera, character } = stage, out: Finding[] = [], { shift, zoom, framing } = spec.camera;
  camera.updateMatrixWorld(true);
  const say = (level: Finding['level'], what: string, problem: string, amount: number, fix: string) => out.push({ level, check: 'picture', what, problem, amount, unit: '%', try: fix });
  // The face: the front of the head from the chin to the brows.
  const { head } = character.joints, space = head.matrixWorld.clone().invert(), box = new THREE.Box3(), p = new THREE.Vector3();
  for (const { points } of parts.head.faces) for (let i = 0; i < points.length; i += 9) box.expandByPoint(p.fromArray(points, i).applyMatrix4(space));
  const tall = box.max.y - box.min.y, wide = box.max.x - box.min.x;
  const face = { ...parts.head, name: 'face' }, onFace = (q: THREE.Vector3) => { p.copy(q).applyMatrix4(space); return p.z > 0.25 * box.max.z && p.y < box.min.y + 0.6 * tall && p.y > box.min.y + 0.05 * tall && Math.abs(p.x) < 0.38 * wide; };
  const things = [...Object.values(parts), ...items.map((i) => i.thing), back], seen = look([...things, face], camera, { face: onFace });
  const framed = new Set(['head']);
  /** One camera for all that must be seen: smaller if it has to be, then moved until nothing is past an edge. */
  const recentre = (name: string): string => {
    const room = new THREE.Box2(), moved = stage.moving?.now().camera ?? {}, was = moved.zoom ?? zoom, [sx, sy] = moved.shift ?? shift;
    for (const { points } of things.filter((t) => t.name === name || framed.has(t.name)).flatMap((t) => t.faces)) for (let i = 0; i < points.length; i += 9) { p.fromArray(points, i).project(camera); room.expandByPoint(new THREE.Vector2(p.x / 2 - sx, p.y / 2 - sy)); }
    const size = room.getSize(new THREE.Vector2()), k = Math.min(1, 0.92 / size.x, 0.92 / size.y), into = (low: number, high: number, now: number) => Math.max(-0.46 - low * k, Math.min(0.46 - high * k, now));
    const track = spec.motion?.camera.zoom, near = track?.reduce((best, key, i) => (key.to > track[best]!.to ? i : best), 0), to = [two(into(room.min.x, room.max.x, sx)), two(into(room.min.y, room.max.y, sy))];
    if (track && was > zoom) return set(['motion', 'camera', 'zoom', near!, 'to'], two(Math.max(zoom, was * Math.min(k, 0.8))));
    // Where a track has moved the picture, that change is the one to correct.
    const turning = moved.shift && (moved.shift[0] !== shift[0] || moved.shift[1] !== shift[1]) ? furthest(spec.motion?.camera.shift ?? [], shift) : -1;
    const fixes = [...(k < 1 ? [set(['camera', 'zoom'], Math.floor(was * k * 100) / 100)] : []), ...(to[0] !== two(sx) || to[1] !== two(sy) ? [set(turning < 0 ? ['camera', 'shift'] : ['motion', 'camera', 'shift', turning, 'to'], to)] : [])];
    return fixes.join(' and ') || set(['camera', 'zoom'], two(was * 0.9));
  };
  const edges = ({ past }: Seen) => Object.entries(past).filter(([, v]) => v > 0).map(([k]) => k).join(' and ');

  const isBusy = (side: Side) => items.some((i) => i.held === side || i.meet?.side === side || i.both) || !!spec.reach[`hand${side}`] || !['relaxed', 'fist'].includes(hands[side] ?? 'relaxed'), main = mainOf(items);
  for (const side of SIDES) if (isBusy(side)) framed.add(handOf(side));
  for (const item of main) if (item.held || item.meet || seen.get(item.name)!.inside > 0.9) framed.add(item.name);

  /** Sideways in the picture, away from his face. */
  const aside = ({ thing }: Item): THREE.Vector3 => {
    const right = new THREE.Vector3(1, 0, 0).transformDirection(camera.matrixWorld).setY(0).normalize(), off = thing.box.getCenter(new THREE.Vector3()).sub(head.getWorldPosition(new THREE.Vector3())).dot(right);
    return right.multiplyScalar(off < 0 ? -0.25 : 0.25);
  };
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(head.matrixWorld), turned = Math.round(ahead.angleTo(camera.position.clone().sub(head.getWorldPosition(new THREE.Vector3()))) * 180 / Math.PI), behind = turned > 100;
  const top = seen.get('head')!;
  if (!framing.startsWith('hand')) {
    const cut = 1 - top.inside;
    if (cut > 0.003) say(cut > 0.015 ? 'error' : 'warning', 'head', `${Math.max(1, share(cut))}% of the head is cut off at the ${edges(top) || 'edge'}`, Math.max(1, share(cut)), recentre('head'));
    else if (top.whole < 0.008) say(top.whole < 0.004 ? 'error' : 'warning', 'head', `he is very small: his head covers ${(top.whole * 100).toFixed(1)}% of the picture`, two(top.whole * 100), set(['camera', 'zoom'], two(zoom * Math.sqrt(0.03 / top.whole))));
    const front = seen.get('face')!;
    if (behind) out.push({ level: 'warning', check: 'picture', what: 'face', problem: `his face is turned ${turned} degrees away from the camera`, amount: turned, unit: 'degrees', try: set(['camera', 'angle'], 'three-quarter') });
    else for (const [name, hidden] of [...front.hiddenBy].sort((a, b) => b[1] - a[1])) {
      const item = items.find((i) => i.name === name), side = item?.held ?? SIDES.find((s) => handOf(s) === name);
      // Drinking brings a cup to the face, that is how it should be.
      const drinks = side && (stage.moving?.now().limbs[`hand${side}`]?.sip?.share ?? 0) > 0;
      if (name === 'head' || name === 'body' || hidden < 0.06 || drinks) continue;
      const now = side && character.grips[side].getWorldPosition(new THREE.Vector3());
      say(item && hidden > 0.2 ? 'error' : 'warning', `face and ${name}`, `${the(name, 'hides')} ${share(hidden)}% of the face`, share(hidden), now ? set(['reach', `hand${side}`], [two(now.x), two(now.y - 0.15), two(now.z)]) : item ? moveTo(item, aside(item)) : `move the ${name} lower`);
    }
  }
  for (const side of SIDES) {
    const name = handOf(side), s = seen.get(name)!;
    if (isBusy(side) && s.inside < 0.95 && !(framing.startsWith('hand') && !framing.endsWith(side))) say(s.inside < 0.75 ? 'error' : 'warning', name, `${share(1 - s.inside)}% of the ${name}, which is busy, is outside the picture`, share(1 - s.inside), recentre(name));
  }
  for (const item of items) {
    const s = seen.get(item.name)!, { name } = item, important = main.includes(item), hidden = s.whole ? s.inside - s.visible / s.whole : 0, [worst] = [...s.hiddenBy].sort((a, b) => b[1] - a[1]);
    if (item.name === 'confetti') continue;
    if (s.whole === 0 || s.inside < (important ? 0.85 : 0.05)) {
      say(important && s.inside < 0.5 ? 'error' : 'warning', name, s.inside === 0 ? `${the(name, 'is')} outside the picture` : `${share(1 - s.inside)}% of the ${name} is outside the picture`, share(1 - s.inside), recentre(name));
    } else if (important && s.visible / s.whole < 0.6 * s.inside || s.visible < 1e-5) {
      say(important && s.visible / s.whole < 0.45 ? 'error' : 'warning', worst ? `${name} and ${worst[0]}` : name, `${share(hidden)}% of the ${name} is hidden${worst ? `, most of it by the ${worst[0]}` : ''}`, share(hidden), important ? (behind ? set(['camera', 'angle'], 'three-quarter') : moveTo(item, new THREE.Vector3(0.5, 0, 0))) : `move props[${item.index}], or remove it`);
    } else if (important && s.visible < 0.006) {
      say(s.visible < 0.0035 ? 'error' : 'warning', name, `${the(name, 'covers')} only ${(s.visible * 100).toFixed(2)}% of the picture`, two(s.visible * 100), set(['camera', 'zoom'], two(zoom * Math.min(3, Math.sqrt(0.012 / s.visible)))));
    }
    // A screen or a board shows something on one side only.
    const [spot] = Object.values(item.prop.contacts ?? {}), area = spot?.area ? 4 * spot.area[0] * spot.area[1] : 0;
    if (!spot || area < 0.05 || item.prop.contacts?.keys) continue;
    const out3 = new THREE.Vector3(0, 0, 1).transformDirection(spot.at.matrixWorld), at = spot.at.getWorldPosition(new THREE.Vector3());
    if (Math.abs(out3.y) > 0.7) continue;
    const turned = Math.round(out3.angleTo(camera.position.clone().sub(at)) * 180 / Math.PI);
    if (turned > 80) out.push({ level: important ? 'error' : 'warning', check: 'picture', what: name, problem: `the front of the ${name} is turned ${turned} degrees away from the camera, so nothing on it can be seen`, amount: turned, unit: 'degrees', try: item.meet ? set(['camera', 'angle'], Math.round(-(typeof spec.camera.angle === 'number' ? spec.camera.angle : 45))) : set(['props', item.index, 'rotation'], [0, Math.round(Math.atan2(camera.position.x - at.x, camera.position.z - at.z) * 180 / Math.PI * 0.6), 0]) });
  }
  return out;
}
