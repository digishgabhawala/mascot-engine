import { propOf } from '../assets/build.ts';
import { sceneOf } from '../assets/ways.ts';
import { registry } from '../engine/registry.ts';
import { checkAsset } from './asset.ts';
import type { Finding } from './finding.ts';
import { checkScene } from './index.ts';

// Does each way on a card give a good scene? Every pose and every angle that it lists is looked at once.

const PATH = String.raw`(?:props\[\d+\]|pose|hands|reach|headTurn|camera)(?:[.[][\w.[\]]*)?`;
/** Where the fields of the scene stand on the card: those of the asset itself and of the scene in the way, at `at`, and the other props in its `with`. */
function onCard(text: string, at: string, own: number): string {
  const field = (path: string): string => path.replace(/^(?:props\[(\d+)\])?\.?/, (_, n?: string) => (n === undefined || Number(n) === own ? `${at}.` : `${at}.with[${Number(n) - (Number(n) > own ? 1 : 0)}].`)).replace(/\.$/, '');
  return text.replace(new RegExp(`(^|\\b(?:set|remove|rename|correct|move|turn|give|or) )(${PATH})(?=[\\s,]|$)`, 'g'), (_, before: string, path: string) => before + field(path)).replace(/ to props\b/, ` to ${at}.with`);
}

/** The errors of the scenes that the ways on a card give. For a recipe that `checkAsset` finds sound. */
export function checkWays(id: string, input: unknown): Finding[] {
  const def = propOf(id, input), { card } = def.recipe!, before = registry.props.get(id), out: Finding[] = [];
  registry.props.set(id, def); // it need not be in the library yet
  try {
    card.ways.forEach((way, i) => {
      const poses = [way.pose].flat(), angles = [way.camera?.angle].flat(), at = `card.ways[${i}]`, said = new Set<string>();
      for (const [pose, angle] of [...poses.map((_, k) => [k, 0] as const), ...angles.slice(1).map((_, k) => [0, k + 1] as const)]) {
        const scene = sceneOf(id, card, way, { pose, angle }), own = scene.props!.findIndex((p) => p.id === id), named = poses[pose];
        const which = `"${way.name}"${pose ? `, with the pose ${JSON.stringify(typeof named === 'object' ? named.name : named)}` : angle ? `, from the angle ${String(angles[angle])}` : ''}`;
        for (const f of checkScene(scene)) {
          if (f.level !== 'error' || said.has(f.problem)) continue;
          said.add(f.problem);
          out.push({ ...f, what: f.check === 'file' && f.what !== 'scene' ? onCard(f.what, at, own) : at, problem: `${which}: ${f.problem}`, try: onCard(f.try, at, own) });
        }
      }
    });
  } finally { if (before) registry.props.set(id, before); else registry.props.delete(id); }
  return out;
}

/** All that `asset check` says: what is wrong with the asset by itself and, once that is sound, with the ways to use it. */
export function checkWhole(id: string, input: unknown): Finding[] {
  const own = checkAsset(id, input);
  return own.some((f) => f.level === 'error') ? own : [...checkWays(id, input), ...own];
}
