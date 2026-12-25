import { parseScene, type MotionSpec, type SceneInput, type SceneSpec } from '../engine/scene.ts';
import { buildStage, resolvePose, type BuiltStage } from '../engine/stage.ts';
import { registry } from '../engine/registry.ts';
import type { JointName } from '../engine/types.ts';
import { set, type Check, type Finding } from './finding.ts';
import { checkFile } from './file.ts';
import { checkHands } from './hands.ts';
import { bends } from './joints.ts';
import { checkSheets, findCuts, judgeCuts, type Cut } from './overlaps.ts';
import { shotOf, type Shot } from './shot.ts';
import { checkBody, checkProps } from './stand.ts';
import { checkView } from './view.ts';

export type { Check, Finding } from './finding.ts';

/** Causes before what follows from them. */
const ORDER: readonly Check[] = ['file', 'joint', 'reach', 'stand', 'overlap', 'picture'];
/** How many moments of a moving scene are looked at, spread evenly. The ends of tracks come on top. */
const MOMENTS = 10;

/** The change that goes furthest, made small enough. */
function smaller(track: NonNullable<MotionSpec['joints'][JointName]>, now: number, most: number, name: string): string {
  const size = (v: readonly number[]) => Math.hypot(...v), i = track.reduce((best, k, n) => (size(k.to) > size(track[best]!.to) ? n : best), 0);
  return set(['motion', 'joints', name, i, 'to'], track[i]!.to.map((v) => Math.round((v * most * 0.7) / now)));
}

/** Joints bent further than a person can: a little is worth a look, much is broken. */
function checkJoints({ spec, stage }: Shot): Finding[] {
  const own = typeof spec.pose === 'object' ? spec.pose.joints ?? {} : {};
  return bends(stage.character).filter((b) => b.now > b.most + 1).map(({ joint, how, now, most }) => {
    const { joints } = spec.motion ?? {}, name = joint in own || joints?.[joint] ? joint : 'neck' in own && joint === 'head' ? 'neck' : 'chest' in own && joint === 'spine' ? 'chest' : joint;
    const fix = name in own ? `remove pose.joints.${name}, or halve its angles` : joints?.[name] ? smaller(joints[name], now, most, name) : joint === 'head' && spec.headTurn ? set(['headTurn'], Math.sign(spec.headTurn) * 30) : /shoulder|elbow|wrist/.test(joint) && spec.reach[joint.endsWith('L') ? 'handL' : 'handR'] ? `move reach.hand${joint.at(-1)} nearer to where the pose has that hand` : `use another pose, or ${set(['pose'], { name: typeof spec.pose === 'string' ? spec.pose : spec.pose.name ?? 'stand', joints: { [joint]: [0, 0, 0] } })}`;
    return { level: now > most + (most < 20 ? 7 : 20) ? 'error' : 'warning', check: 'joint', what: joint, problem: `${joint} is ${how} by ${Math.round(now)} degrees; a person manages about ${most}`, amount: Math.round(now), unit: 'degrees', try: fix };
  });
}

/** The engine keeps hands and feet where they belong while he moves; here it says when it could not. */
function checkKept({ stage }: Shot): Finding[] {
  return Object.entries(stage.moving?.now().missing ?? {}).filter(([, far]) => far > 0.015).map(([who, far]) => ({
    level: far > 0.04 ? 'error' : 'warning', check: 'reach', what: who, problem: `${who} leaves its place by ${Math.round(far * 100)} cm while he moves`, amount: Math.round(far * 100), unit: 'cm', try: who.startsWith('hand') ? 'use a smaller "strength" in motion.moves, or bring what he touches nearer' : 'use a smaller "strength" in motion.moves',
  }));
}

/** The moments to look at: evenly spread, and where a change has just come to its end. */
function momentsOf(motion: MotionSpec): number[] {
  const { duration, joints, camera, pose } = motion, ends = [...Object.values(joints), ...Object.values(camera), pose].flatMap((keys) => (keys ?? []).map(({ at, take = 0.5 }) => Math.min(duration, at + take)));
  return [...new Set([...Array.from({ length: MOMENTS }, (_, i) => (i * duration) / MOMENTS), ...ends])].sort((a, b) => a - b);
}

/** All that is wrong with a scene: errors first, causes before what follows from them. `input` is what the file holds. */
export function checkScene(input: unknown): Finding[] {
  const inFile = checkFile(input);
  if (inFile.length) return inFile;
  const warn = console.warn;
  console.warn = () => {}; // what the engine would say is measured here
  try {
    let spec: SceneSpec, stage: BuiltStage;
    try { spec = parseScene(input); stage = buildStage(spec); } catch (e) {
      const [, ...lines] = (e as Error).message.split('\n  '), all = lines.length ? lines : [(e as Error).message];
      return all.map((line) => {
        // Only a move can still be refused here: one without the hand it needs, or too many for the time.
        const moves = (input as SceneInput).motion?.moves ?? [], i = moves.findIndex((m) => line.includes(`"${typeof m === 'string' ? m : m.do}"`));
        return { level: 'error', check: 'file', what: /^[\w.[\] ]+(?=:)/.exec(line)?.[0] ?? 'scene', problem: line.replace(/^motion\.moves: /, ''), try: i >= 0 ? `remove motion.moves[${i}]` : 'correct that field' };
      });
    }
    const worst = new Map<string, Finding>(), cuts = new Map<string, Cut>();
    const keep = (f: Finding, at?: number) => { const key = `${f.check} ${f.what}`, had = worst.get(key); if (!had || (f.level === 'error' && had.level !== 'error') || (f.level === had.level && (f.amount ?? 0) > (had.amount ?? 0))) worst.set(key, at === undefined ? f : { ...f, at: Math.round(at * 100) / 100 }); };
    const lookAt = (shot: Shot, still: boolean) => {
      for (const f of [...checkJoints(shot), ...checkView(shot), ...checkSheets(shot), ...(still ? [...checkHands(shot), ...checkProps(shot), ...checkBody(shot)] : checkKept(shot))]) keep(f, shot.at);
      for (const cut of findCuts(shot)) if (cut.volume > (cuts.get(cut.what)?.volume ?? 0)) cuts.set(cut.what, cut);
    };
    // Hands and feet are fixed in the still scene, so that is where they are judged, also for a scene that moves.
    const own = registry.characters.get(spec.mascot)?.poses, still = { ...resolvePose(spec, own)(spec.t).hands, ...spec.hands };
    const { motion, ...rest } = spec, first = motion ? buildStage(rest) : stage;
    lookAt(shotOf(rest, first, still), true);
    if (motion) for (const t of momentsOf(motion)) { stage.setTime(t); lookAt(shotOf(spec, stage, stage.moving!.now().hands, t), false); }
    for (const { finding, at } of judgeCuts([...cuts.values()])) keep(finding, at);
    for (const s of new Set([first, stage])) s.dispose();
    // What stands in the wrong place altogether needs no advice on where else it could stand there.
    const astray = [...worst.values()].flatMap((f) => (f.check === 'stand' ? /^(?:remove (props\[\d+\])$|set (props\[\d+\])\.on to )/.exec(f.try)?.slice(1).find(Boolean) ?? [] : []));
    for (const [key, f] of worst) if (f.check !== 'stand' && astray.some((prop) => f.try.includes(`${prop}.`) || stage.props[Number(/\d+/.exec(prop)![0])]?.name === f.what)) worst.delete(key);
    const rank = ({ level, check }: Finding) => (level === 'error' ? 0 : 10) + ORDER.indexOf(check);
    return [...worst.values()].sort((a, b) => rank(a) - rank(b));
  } finally { console.warn = warn; }
}
