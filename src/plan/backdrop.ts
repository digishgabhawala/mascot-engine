import * as THREE from 'three';
import { look } from '../check/picture.ts';
import { shotOf } from '../check/shot.ts';
import { thingOf, type Thing as Solid } from '../check/solid.ts';
import { parseScene, type SceneInput } from '../engine/scene.ts';
import { buildStage } from '../engine/stage.ts';
import { COLOURS, recipeOf, type Plan } from './words.ts';

// The place behind him fits what the scene puts before it: what hangs, hangs on a wall, and nothing of the
// place peeps out from behind a thing, where it would look like a part of it.

type Prop = NonNullable<SceneInput['props']>[number];
type Backdrop = { id: string; options?: Record<string, unknown> };
export type Sides = ReadonlySet<'left' | 'right'>;

/** Does it hang on a wall, as its card says? Its size does not matter. */
export const hangs = ({ id, options = {} }: Prop): boolean => { const wall = Object.entries(recipeOf(id).card.as.wall ?? {}).filter(([, v]) => typeof v !== 'number'); return wall.length > 0 && wall.every(([name, v]) => options[name] === v); };

/** The place, its light, and room in it for what the scene brings. `busy`: there is a table or something large. `hung`: where something hangs, as seen from his head. */
export function backdropOf({ backdrop: id = 'studio', mood }: Plan, busy: boolean, hung: Sides): Backdrop {
  const light = mood === 'evening' ? { light: 'evening' } : {}, one = hung.size === 1 ? [...hung][0]! : undefined, options = {
    ...light,
    ...(id === 'studio' && COLOURS.includes(mood!) ? { mood } : {}),
    ...(id === 'office' ? { ...(busy ? { middle: 'none' } : {}), ...(hung.size ? { solid: one ?? 'all' } : {}) } : {}),
    ...(id === 'homeDesk' ? { ...(busy ? { cupboard: false } : {}), ...(hung.size ? { window: one === 'left' ? 'right' : one ? 'left' : 'none', shelf: false } : {}) } : {}),
    ...(id === 'meetingRoom' ? { ...(busy ? { table: false } : {}), ...(hung.size ? { screen: false } : {}) } : {}),
  };
  return { id, ...(Object.keys(options).length ? { options } : {}) };
}

/** Of a small piece any part that looks out from behind a thing is too much; of a large one enough must be left to know it. */
const SMALL = 0.02, TOUCHED = 0.005, LOST = 0.15;

/** The same scene without what peeps out, and with a wall wherever something hangs. */
export function tidied(scene: SceneInput): SceneInput {
  const spec = parseScene(scene), stage = buildStage(spec), { camera } = stage, shot = shotOf(spec, stage, {}), { id, options } = scene.backdrop as Backdrop, parts = new Map<string, THREE.Object3D[]>();
  stage.scene.traverse((n) => { const { piece } = n.userData as { piece?: string }; if (piece) parts.set(piece, [...(parts.get(piece) ?? []), n]); });
  const pieces = new Map([...parts].map(([name, roots]) => [name, thingOf(`behind: ${name}`, roots, { flat: true })])), p = new THREE.Vector3();
  /** From where to where it goes in the picture. */
  const span = ({ faces }: Solid): [number, number] => { let [from, to] = [Infinity, -Infinity]; for (const { points } of faces) for (let i = 0; i < points.length; i += 3) { const { x } = p.fromArray(points, i).project(camera); from = Math.min(from, x); to = Math.max(to, x); } return [from, to]; };
  const hung = shot.items.filter((i) => hangs(i.spec)).map((i) => span(i.thing)), wall = pieces.get('solid wall'), glass = pieces.get('glass wall'), [start, end] = wall ? span(wall) : [0, 0], [near, far] = glass ? span(glass) : [0, 0];
  const late = wall && hung.some(([from, to]) => from < Math.max(-1, start) || to > Math.min(1, end)), without = glass && hung.some(([from, to]) => from < far && to > near) ? ['glass wall'] : [];
  const small = [...pieces].filter(([name]) => !/ wall$/.test(name)), seen = look([...small.map(([, t]) => t), ...Object.values(shot.parts), ...shot.items.map((i) => i.thing)], camera);
  for (const [name, { name: key }] of small) {
    const { whole, visible, hiddenBy } = seen.get(key)!, covered = shot.items.reduce((sum, i) => sum + (hiddenBy.get(i.name) ?? 0), 0);
    if (visible > 0 && covered > (whole < SMALL ? TOUCHED : LOST)) without.push(name);
  }
  stage.dispose();
  return late || without.length ? { ...scene, backdrop: { id, options: { ...options, ...(late ? { solid: 'all' } : {}), ...(without.length ? { without } : {}) } } } : scene;
}
