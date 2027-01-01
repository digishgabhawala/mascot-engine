import type { SceneInput } from '../engine/scene.ts';
import type { Card, Use } from './recipe.ts';

type Props = NonNullable<SceneInput['props']>;
const firstOf = <T>(v: T | T[] | undefined, i: number): T | undefined => (Array.isArray(v) ? v[i] ?? v[0] : v);

/** To his left, on a desk if it belongs on one. The picture grows until both are in it. */
function beside({ stands, size: [wide, high] }: Card, own: Props[number]): Pick<SceneInput, 'camera' | 'props'> {
  const table = stands.includes('table'), room = table ? Math.max(0.6, wide + 0.2) : wide, x = 0.42 + room / 2, across = Math.max(2, high + 0.15, room + 1.2);
  return {
    camera: { zoom: 2 / across, shift: [-(room / 2) / across, 0] },
    props: table ? [{ id: 'desk', position: [x, 0, 0], options: { width: room } }, { ...own, on: 'desk', position: [0, 0, 0] }] : [{ ...own, position: [x, 0, 0] }],
  };
}

/**
 * The scene in which Dev uses an asset in one of the ways on its card, by default the first. `pose` and `angle` count
 * through what the way lists, and `options` are those of the asset, over those of the way.
 * Mood, colours and the place are left to whoever asks for it.
 */
export function sceneOf(id: string, card: Card, way: Use | undefined = card.ways[0], { pose = 0, angle = 0, options }: { pose?: number; angle?: number; options?: Record<string, unknown> } = {}): SceneInput {
  const { name: _, pose: poses, gaze, hands, reach, headTurn, with: others = [], camera: view, options: set, ...placed } = way ?? { name: '', ...(card.stands.includes('hand') ? { pose: 'hold', hand: 'R' as const } : {}) };
  const all = { ...set, ...options }, own: Props[number] = { id, ...placed, ...(Object.keys(all).length ? { options: all } : {}) };
  const placeless = !(['hand', 'on', 'meet', 'position'] as const).some((field) => placed[field] !== undefined), stood = placeless ? beside(card, own) : undefined;
  // What stands on it comes after it.
  const after = others.findIndex((p) => p.on === id), at = after < 0 ? others.length : after, look = firstOf(view?.angle, angle);
  const camera = { ...stood?.camera, ...view, ...(look === undefined ? {} : { angle: look }) } as NonNullable<SceneInput['camera']>;
  return {
    mascot: 'dev', pose: firstOf(poses, pose) ?? 'stand', face: gaze ? { name: 'smile', gaze } : 'smile',
    ...(hands ? { hands } : {}), ...(reach ? { reach } : {}), ...(headTurn === undefined ? {} : { headTurn }),
    props: [...others.slice(0, at), ...(stood?.props ?? [own]), ...others.slice(at)],
    ...(Object.keys(camera).length ? { camera } : {}),
  };
}
