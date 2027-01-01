import * as THREE from 'three';
import type { SceneSpec } from '../engine/scene.ts';
import type { BuiltStage } from '../engine/stage.ts';
import type { Contact } from '../engine/define.ts';
import type { HandShape, JointName, Side } from '../engine/types.ts';
import { overlap, thingOf, type Thing } from './solid.ts';

export type Part = 'head' | 'body' | 'left hand' | 'right hand' | 'left arm' | 'right arm' | 'left leg' | 'right leg';
export const SIDES = ['L', 'R'] as const;
export const handOf = (side: Side): Part => (side === 'L' ? 'left hand' : 'right hand');
const armOf = (side: Side): Part => (side === 'L' ? 'left arm' : 'right arm');
const PARTS: Record<Exclude<Part, 'body'>, JointName> = { head: 'head', 'left hand': 'wristL', 'right hand': 'wristR', 'left arm': 'shoulderL', 'right arm': 'shoulderR', 'left leg': 'hipL', 'right leg': 'hipR' };

/** A prop as it stands now. */
export interface Item {
  index: number; name: string; spec: SceneSpec['props'][number]; place: THREE.Object3D; thing: Thing;
  prop: BuiltStage['props'][number]['prop'];
  /** The prop it stands on. */
  on?: Item;
  held?: Side;
  /** It bends or lies between both hands. */
  both: boolean;
  /** What it was brought to, and the place on it that touches. */
  meet?: { to: string; side?: Side; contact: Contact; spot: readonly [number, number] };
}

/** Made to be walked on: all of it lies in the ground that it was made for, such as planks with their tops at y = 0. */
export const isFloor = ({ place, thing }: Item): boolean => { const own = place.matrixWorld.clone().invert(), p = new THREE.Vector3(); return thing.faces.length > 0 && thing.faces.every(({ points }) => { for (let i = 0; i < points.length; i += 3) if (p.fromArray(points, i).applyMatrix4(own).y > 0.012) return false; return true; }); };

/** Everything the rules need to know about one moment of a scene. */
export interface Shot {
  spec: SceneSpec; stage: BuiltStage;
  parts: Record<Part, Thing>;
  items: Item[];
  /** Walls, floor and furniture of the place. */
  back: Thing;
  hands: Partial<Record<Side, HandShape>>;
  floor: number;
  /** Undefined for a still scene. */
  at?: number;
}

export function shotOf(spec: SceneSpec, stage: BuiltStage, hands: Shot['hands'], at?: number): Shot {
  stage.scene.updateMatrixWorld(true);
  const { joints } = stage.character, places = stage.props.map((p) => p.place), cut = Object.values(PARTS).map((n) => joints[n]);
  const without = (own?: THREE.Object3D) => new Set([...places, ...cut].filter((o) => o !== own));
  const parts = Object.fromEntries((Object.entries(PARTS) as [Part, JointName][]).map(([name, joint]) => [name, thingOf(name, [joints[joint]], { skip: without(joints[joint]) })])) as Record<Part, Thing>;
  parts.body = thingOf('body', [stage.character.root], { skip: without() });
  const items: Item[] = [];
  stage.props.forEach(({ name, prop, place }, index) => {
    const own = spec.props[index]!, on = own.hand || own.on === undefined ? undefined : items.find((i) => i.name === own.on && i.prop.top !== undefined) ?? items.find((i) => i.spec.id === own.on), given = typeof own.meet === 'string' ? { to: own.meet } : own.meet;
    const contact = given && Object.entries(prop.contacts ?? {}).find(([n], i) => (given.at === undefined ? i === 0 : n === given.at))?.[1];
    items.push({
      index, name, spec: own, prop, place, thing: thingOf(name, [place], { skip: without(place) }), both: !!prop.follow, ...(on ? { on } : {}), ...(own.hand ? { held: own.hand } : {}),
      ...(given && contact ? { meet: { to: given.to, contact, spot: given.spot ?? [0, 0], ...(given.to === 'seat' ? {} : { side: given.to.endsWith('L') ? 'L' as const : 'R' as const }) } } : {}),
    });
  });
  const back = thingOf('backdrop', stage.scene.children.filter((n) => (n.userData.drawnObject as { backdrop?: boolean } | undefined)?.backdrop), { flat: true });
  return { spec, stage, parts, items, back, hands, floor: spec.position[1], ...(at === undefined ? {} : { at }) };
}

/** The hand that holds or touches this prop, and the arm behind it. */
export const touches = (item: Item, part: string): 'hand' | 'arm' | undefined => {
  for (const side of SIDES) if (item.held === side || item.meet?.side === side || item.both) { if (part === handOf(side)) return 'hand'; if (part === armOf(side)) return 'arm'; }
  return undefined;
};

const STEPS = [0.01, 0.02, 0.03, 0.045, 0.06, 0.08, 0.1, 0.13, 0.16, 0.2, 0.25, 0.3, 0.36, 0.43];
const AROUND = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 4), 0, Math.sin(i * Math.PI / 4)));
/** Thinner than this is touching, not cutting. */
export const SKIN = 0.007;

/** The shortest way `b` must move so that it no longer cuts `a`: sideways, or also up and down. Undefined if they do not cut at all. */
export function wayOut(a: Thing, b: Thing, upright = false): THREE.Vector3 | undefined {
  if ((overlap(a, b)?.thick ?? 0) < SKIN) return undefined;
  const ways = upright ? [...AROUND, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)] : AROUND;
  for (const step of STEPS) for (const way of ways) {
    const move = way.clone().multiplyScalar(step);
    if ((overlap(a, b, move)?.thick ?? 0) < SKIN) return move;
  }
  return ways[0]!.clone().multiplyScalar(0.5);
}
