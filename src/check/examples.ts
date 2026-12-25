import type { SceneInput } from '../engine/scene.ts';
import { set } from './finding.ts';
import type { Item, Shot } from './shot.ts';

/** The approved example scenes, by name. They show how each prop is held or touched. */
export const EXAMPLES = Object.fromEntries(Object.entries(import.meta.glob<SceneInput>(['../../scenes/lib-*.json', '../../scenes/loop-*.json'], { eager: true, import: 'default' }))
  .map(([file, scene]) => [file.replace(/^.*\/|\.json$/g, ''), scene])) as Record<string, SceneInput>;

type PropInput = NonNullable<SceneInput['props']>[number];
const spotOf = ({ meet }: PropInput): string | undefined => (typeof meet === 'object' ? meet.at : undefined);
/** Held in one hand, in both, or touched at the same spot. */
const alike = (a: PropInput, b: PropInput): boolean => a.id === b.id && !!a.hand === !!b.hand && !!a.meet === !!b.meet && spotOf(a) === spotOf(b);

/** What to write so that he holds or touches this prop as in an approved scene. */
export function likeExample(item: Item, { spec }: Shot): string | undefined {
  const own = item.spec as PropInput, found = Object.values(EXAMPLES).flatMap((scene) => (scene.props ?? []).filter((p) => alike(p, own)).map((prop) => ({ scene, prop }))).sort((a, b) => JSON.stringify(a.scene.pose).length - JSON.stringify(b.scene.pose).length)[0];
  if (!found) return undefined;
  const { scene, prop } = found, parts = [set(['pose'], scene.pose)];
  for (const field of ['hands', 'reach'] as const) {
    if (scene[field]) parts.push(set([field], scene[field]));
    else if (Object.keys(spec[field]).length) parts.push(`remove ${field}`);
  }
  // How it lies in the hand belongs to the pose. A prop that is touched keeps the place it has.
  for (const field of own.hand ? (['hand', 'position', 'rotation'] as const) : own.meet ? (['meet', 'rotation'] as const) : []) {
    if (JSON.stringify(prop[field]) === JSON.stringify(own[field])) continue;
    parts.push(prop[field] === undefined ? `remove props[${item.index}].${field}` : set(['props', item.index, field], prop[field]));
  }
  return parts.join(' and ');
}
