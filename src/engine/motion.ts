import { Chance } from '../shapes/chance.ts';
import type { MoveDef } from './define.ts';
import { lifeOf } from './life.ts';
import { moveFace, movePose, movePuts, type Moment, type Stance } from './moment.ts';
import { blendFaces, blendPoses } from './pose.ts';
import { pick, registry } from './registry.ts';
import type { Reacher } from './reach.ts';
import { refuse, type MotionSpec, type SceneSpec } from './scene.ts';
import { clockAt, mixValues, readTrack, wrap, type Clock } from './time.ts';
import type { FaceState, HandShape, JointName, Pose, Side, Vec3 } from './types.ts';

/** A prop as movement sees it. */
export interface MovingProp { name: string; options: Record<string, unknown>; moving: readonly string[]; touchedBy?: Side; heldBy?: Side; drink?: boolean; /** Bends between both hands. */ follows?: boolean; at?: readonly [number, number] }

export interface MotionScene {
  spec: SceneSpec;
  motion: MotionSpec;
  /** The still scene. `poseAt` is there when the pose moves by itself. */
  still: Pose;
  poseAt?: (t: number) => Pose;
  face: FaceState;
  resolvePose(pose: SceneSpec['pose']): Pose;
  resolveFace(face: SceneSpec['face']): FaceState;
  /** The first of these names that exists, or nothing. */
  findPose(...names: string[]): Pose | undefined;
  findFace(...names: string[]): FaceState | undefined;
  /** Height of the figure above the ground for a pose. */
  groundOf(pose: Pose): number;
  props: MovingProp[];
  touching: Record<Side, boolean>;
  sits: boolean;
  feet: Record<Side, Stance>;
}

/** Everything that differs from one picture to the next. */
export interface Now {
  clock: Clock;
  pose: Pose;
  ground: number;
  face: FaceState;
  hands: Partial<Record<Side, HandShape>>;
  limbs: NonNullable<Moment['limbs']>;
  /** 1 = hands stay on what the still pose touches; 0 = another pose has taken over. */
  held: number;
  options: Map<string, Record<string, unknown>>;
  camera: { angle?: number; pitch?: number; zoom?: number; shift?: [number, number] };
  /** How far hands and feet are from the place they should keep, in metres. */
  missing?: Partial<Record<Reacher, number>>;
}

/** Turns the `motion` part of a scene into a function of time. Everything that can be prepared or refused is done here, once. */
export function planMotion(scene: MotionScene): (t: number) => Now {
  const { spec, motion, still, props } = scene, { duration, loop } = motion;
  const problems: string[] = [];
  const last = (keys: readonly { at: number }[] | undefined, where: string) => { if (keys && keys.at(-1)!.at >= duration) problems.push(`motion.${where}: a change at ${keys.at(-1)!.at} s is after the end (${duration} s)`); };
  last(motion.pose, 'pose'); last(motion.face, 'face'); last(motion.gaze, 'gaze');
  for (const [name, keys] of [...Object.entries(motion.joints), ...Object.entries(motion.hands), ...Object.entries(motion.camera)]) last(keys, name);
  for (const [name, tracks] of Object.entries(motion.props)) {
    const prop = props.find((p) => p.name === name);
    if (!prop) { problems.push(`motion.props: no prop "${name}". Available: ${props.map((p) => p.name).join(', ') || 'none'}`); continue; }
    for (const [option, keys] of Object.entries(tracks)) {
      last(keys, `props.${name}.${option}`);
      if (!prop.moving.includes(option)) problems.push(`motion.props.${name}: "${option}" cannot change while the scene moves. Available: ${prop.moving.join(', ') || 'none'}`);
    }
  }
  if (problems.length) refuse(problems);

  const poses = motion.pose?.map((k) => { const pose = scene.resolvePose(k.to); return { ...k, to: { pose, ground: scene.groundOf(pose), own: JSON.stringify(k.to) === JSON.stringify(spec.pose) } }; });
  const faces = motion.face?.map((k) => ({ ...k, to: scene.resolveFace(k.to) }));
  const before = { pose: still, ground: scene.groundOf(still), own: true };
  const joints = Object.entries(motion.joints) as [JointName, NonNullable<MotionSpec['joints'][JointName]>][];

  const alive = lifeOf({ strength: motion.life, seed: spec.seed, duration, loop, sits: scene.sits, free: { L: !scene.touching.L && !props.some((p) => p.heldBy === 'L'), R: !scene.touching.R && !props.some((p) => p.heldBy === 'R') } });
  const moves = planMoves(scene);

  return (t) => {
    const clock = clockAt(t, duration, loop), moments: Moment[] = [...moves.map((m) => m(clock)), alive(clock.t)];
    let base = scene.poseAt?.(clock.t) ?? still, { ground } = before, held = 1;
    if (poses) {
      const { from, to, share } = readTrack(poses, before, clock);
      base = share === 1 ? to.pose : blendPoses(from.pose, to.pose, share);
      ground = from.ground + (to.ground - from.ground) * share;
      held = Math.max(0, Math.min(1, (from.own ? 1 : 0) + ((to.own ? 1 : 0) - (from.own ? 1 : 0)) * share));
    }
    const added: Moment = { joints: Object.fromEntries(joints.map(([name, keys]) => [name, mixValues(readTrack(keys, [0, 0, 0] as Vec3, clock))])) };
    let face = scene.face;
    if (faces) { const { from, to, share } = readTrack(faces, face, clock); face = blendFaces(from, to, Math.max(0, Math.min(1, share))); }
    if (motion.gaze) face = { ...face, gaze: mixValues(readTrack(motion.gaze, face.gaze, clock)) };

    const options = new Map<string, Record<string, unknown>>();
    const set = (name: string, values: Record<string, unknown>) => options.set(name, { ...(options.get(name) ?? props.find((p) => p.name === name)!.options), ...values });
    for (const m of moments) for (const [name, values] of Object.entries(m.options ?? {})) set(name, values);
    for (const [name, tracks] of Object.entries(motion.props)) for (const [option, keys] of Object.entries(tracks)) {
      set(name, { [option]: mixValues(readTrack(keys, props.find((p) => p.name === name)!.options[option], clock)) });
    }
    const hands: Now['hands'] = { ...base.hands, ...spec.hands };
    for (const side of ['L', 'R'] as const) {
      const keys = motion.hands[side], shape = moments.findLast((m) => m.hands?.[side])?.hands?.[side];
      if (keys) hands[side] = readTrack(keys, hands[side] ?? 'relaxed', clock).to;
      if (shape) hands[side] = shape;
    }
    const { angle, pitch, zoom, shift } = motion.camera, { camera } = spec;
    return {
      clock, ground, held, hands, options, pose: movePose(base, [added, ...moments]), face: moveFace(face, moments), limbs: movePuts(moments),
      camera: {
        ...(angle ? { angle: mixValues(readTrack(angle, typeof camera.angle === 'number' ? camera.angle : angle[0]!.to, clock)) } : {}),
        ...(pitch ? { pitch: mixValues(readTrack(pitch, camera.pitch, clock)) } : {}),
        ...(zoom ? { zoom: mixValues(readTrack(zoom, camera.zoom, clock)) } : {}),
        ...(shift ? { shift: mixValues(readTrack(shift, camera.shift, clock)) } : {}),
      },
    };
  };
}

/** Finds a hand and a time for each named move. */
function planMoves(scene: MotionScene): ((clock: Clock) => Moment)[] {
  const { motion: { moves, duration, loop }, props, touching } = scene;
  const wanted = moves.map((m) => (typeof m === 'string' ? { do: m, strength: 1 } : m) as Exclude<typeof m, string>).map((m) => {
    const def: MoveDef = pick('move', registry.moves, m.do), times = m.times ?? def.times;
    const natural = def.whole ? duration : def.length(times);
    return { ...m, def, times, natural, long: def.whole ? duration : m.take ?? natural };
  });
  // Those without a time share what is left, with the same rest before, between and after them.
  const loose = wanted.filter((m) => m.at === undefined && !m.def.whole), sum = loose.reduce((s, m) => s + m.long, 0);
  const tight = Math.min(1, (duration * 0.94) / Math.max(sum, 1e-6)), rest = Math.max(0, duration - sum * tight) / (loose.length + (loop ? 0 : 1) || 1);
  if (tight < 0.7) refuse([`motion.moves: ${loose.map((m) => m.do).join(', ')} need ${sum.toFixed(1)} s together, but the scene lasts ${duration} s. Make it longer, or give fewer moves or "times"`]);
  let next = loop ? rest / 2 : rest;

  return wanted.map(({ def, times, strength, hand, at, natural, long: asked, do: name }) => {
    let long = asked, start = at ?? 0;
    if (at === undefined && !def.whole) { long *= tight; start = next; next += long + rest; }
    if (long > duration + 1e-6 || (!loop && start + long > duration + 1e-6)) refuse([`motion.moves: "${name}" lasts ${long.toFixed(1)} s from ${start.toFixed(1)} s on, longer than the scene (${duration} s)`]);
    const busy = (side: Side) => touching[side] || props.some((p) => p.heldBy === side);
    const fits = (side: Side) => (def.needs === 'touch' ? touching[side] || props.some((p) => p.touchedBy === side) : def.needs === 'drink' ? props.some((p) => p.heldBy === side && p.drink) : def.needs === 'free' ? !busy(side) : true);
    const side = hand ?? (['R', 'L'] as const).find(fits) ?? 'R';
    if (!fits(side)) refuse([`motion.moves: "${name}" needs ${def.needs === 'touch' ? 'a hand that touches something: give a prop "meet", or a hand "reach"' : def.needs === 'drink' ? 'a hand that holds something to drink from, such as a mug' : 'a hand that is free'}`]);
    const prop = props.find((p) => (def.needs === 'drink' ? p.heldBy === side && p.drink : p.touchedBy === side)) ?? props.find((p) => p.follows);
    const make = def.create({
      side, times, strength, seconds: natural, loop, still: scene.still, sits: scene.sits, feet: scene.feet, chance: new Chance(scene.spec.seed, name),
      ...(prop ? { prop: { name: prop.name, options: prop.options, moving: prop.moving, at: prop.at ?? [0, 0] } } : {}),
      pose: scene.findPose, face: scene.findFace,
    });
    if (def.whole) return (clock) => make(clock.t);
    return (clock) => { const s = loop ? wrap(clock.t - start, duration) : clock.t - start; return s >= 0 && s <= long ? make((s * natural) / long) : {}; };
  });
}
