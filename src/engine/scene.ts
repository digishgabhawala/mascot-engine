import { z } from 'zod';
import { REACHERS } from './reach.ts';
import { MEETERS } from './meet.ts';
import { EASE_NAMES } from './time.ts';
import { HAND_SHAPES, JOINT_NAMES } from './types.ts';

const finite = z.number();
const vec3 = z.tuple([finite, finite, finite]);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a colour like "#3fa45b"');

const jointsSchema = z.partialRecord(z.enum(JOINT_NAMES), vec3);
const handShape = z.enum(HAND_SHAPES);
const bySide = <T extends z.ZodType>(value: T) => z.strictObject({ L: value.optional(), R: value.optional() });
const brow = z.strictObject({ raise: finite.min(-0.05).max(0.05).optional(), tilt: finite.min(-60).max(60).optional() });
const lid = finite.min(0).max(2).optional();
const share = finite.min(-0.2).max(0.2).optional();

/**
 * Named camera sides: how far the camera goes round towards the mascot's own left, and how much the
 * head then turns back to meet it. A true profile hides the face, so 'side' is the cheat that
 * cartoonists use; 'profile' is the real thing.
 */
export const VIEWS = {
  front: { yaw: 0, headTurn: 0 },
  'three-quarter': { yaw: 45, headTurn: 0 },
  side: { yaw: 70, headTurn: 15 },
  profile: { yaw: 90, headTurn: 0 },
  back: { yaw: 180, headTurn: 0 },
  'three-quarter-right': { yaw: -45, headTurn: 0 },
  'side-right': { yaw: -70, headTurn: -15 },
  'profile-right': { yaw: -90, headTurn: 0 },
  'three-quarter-back': { yaw: 135, headTurn: 0 },
} as const;
export const FRAMINGS = ['full', 'waist', 'closeup', 'all', 'handL', 'handR'] as const;

const poseField = z.union([z.string(), z.strictObject({
  name: z.string().optional(), joints: jointsSchema.optional(), handTwist: bySide(finite).optional(),
  forearmStretch: bySide(finite.min(0.8).max(1.3)).optional(), offset: vec3.optional(), ground: z.boolean().optional(),
})]);
export const gazeField = z.tuple([finite.min(-0.05).max(0.05), finite.min(-0.05).max(0.05)]);
const faceField = z.union([z.string(), z.strictObject({
  name: z.string().optional(), browL: brow.optional(), browR: brow.optional(), lidL: lid, lidR: lid, gaze: gazeField.optional(),
  mouth: z.strictObject({ kind: z.enum(['line', 'open']).optional(), width: share, curve: share, open: share }).optional(),
})]);

/** Changes of one thing over time. Each says when it begins, what it goes to, and how long it takes; then it stays there until the next. */
const track = <T extends z.ZodType>(to: T) => z.array(z.strictObject({
  at: finite.min(0), to,
  /** Seconds, 0.5 when left out. The next change cuts it short. */
  take: finite.min(0).optional(),
  /** `soft` (default), `quick` (draws back, shoots past, settles), `spring` (swings out), `even`, `cut` (at once). */
  ease: z.enum(EASE_NAMES).optional(),
})).min(1).check((c) => c.value.forEach((k, i) => {
  if (i && k.at <= c.value[i - 1]!.at) c.issues.push({ code: 'custom', input: k.at, path: [i, 'at'], message: 'must be later than the change before it' });
}));

const motionSchema = z.strictObject({
  /** Seconds. */
  duration: finite.min(0.5).max(30).default(4),
  /** The end leads back into the start. In a loop the last value of a track carries over into the start. */
  loop: z.boolean().default(true),
  /** Breathing, blinking, small shifts of weight and head: 0 = none, 1 = lively. */
  life: finite.min(0).max(1).default(0.6),
  /** Named moves, by name alone or with settings. Those without `at` follow one another, evenly spread. */
  moves: z.array(z.union([z.string(), z.strictObject({
    do: z.string(),
    /** Seconds from the start. */
    at: finite.min(0).optional(),
    times: z.int().min(1).max(12).optional(),
    /** Seconds it takes altogether. */
    take: finite.positive().optional(),
    /** 1 = normal. */
    strength: finite.min(0).max(2).default(1),
    hand: z.enum(['L', 'R']).optional(),
  })])).default([]),
  pose: track(poseField).optional(),
  /** Degrees added to the pose, for single joints. */
  joints: z.partialRecord(z.enum(JOINT_NAMES), track(vec3)).default({}),
  face: track(faceField).optional(),
  gaze: track(gazeField).optional(),
  hands: bySide(track(handShape)).default({}),
  /** Options of props, by the prop's id and the option's name. A second prop with the same id is called `mug 2`. */
  props: z.record(z.string(), z.record(z.string(), track(z.unknown()))).default({}),
  /** The same fields as `camera`, with the angle in degrees. */
  camera: z.strictObject({
    angle: track(finite).optional(), pitch: track(finite.min(-60).max(80)).optional(), zoom: track(finite.positive()).optional(), shift: track(z.tuple([finite, finite])).optional(),
  }).default({}),
});

export const sceneSchema = z.strictObject({
  /** Which mascot to draw. */
  mascot: z.string(),
  /** A pose name, or a name with joint angles changed, or joint angles alone (from the rest pose). */
  pose: poseField.default('stand'),
  /** Turns the head further, in degrees towards the mascot's own left. Default: what the camera's named angle asks for. */
  headTurn: finite.optional(),
  /**
   * Puts a palm or a sole at a point in the scene, whatever the pose says: [x, y, z] in metres,
   * the same space as prop positions. The pose still decides which way the elbow points.
   */
  reach: z.strictObject(Object.fromEntries(REACHERS.map((r) => [r, vec3.optional()])) as Record<(typeof REACHERS)[number], z.ZodOptional<typeof vec3>>).default({}),
  /** A face name, or a name with parts changed. */
  face: faceField.default('neutral'),
  hands: bySide(handShape).default({}),
  /** Where the mascot stands and which way they face: degrees towards their own left. */
  position: vec3.default([0, 0, 0]),
  turn: finite.default(0),
  props: z.array(z.strictObject({
    id: z.string(),
    /** Held in this hand. `position` and `rotation` then adjust it within the hand. */
    hand: z.enum(['L', 'R']).optional(),
    position: vec3.optional(),
    /** Degrees around x, y, z. */
    rotation: vec3.optional(),
    scale: finite.positive().optional(),
    /** Stands on an earlier prop, by its id; the second desk is `desk 2`. `position` then starts from the middle of its top and turns with it. */
    on: z.string().optional(),
    /**
     * Slides the prop, without lifting it, until this place on it is at the mascot's hand, fingertip
     * or seat. A hand then moves the rest of the way. `spot` says where on a larger area: [right, up], -1 to 1.
     */
    meet: z.union([z.enum(MEETERS), z.strictObject({
      to: z.enum(MEETERS), at: z.string().optional(), spot: z.tuple([finite.min(-1).max(1), finite.min(-1).max(1)]).optional(),
    })]).optional(),
    /** What this kind of prop lets you choose: `options` in its file. */
    options: z.record(z.string(), z.unknown()).default({}),
    /** Default: the scene's seed. */
    seed: z.int().optional(),
  })).default([]),
  /** A name, or a name with the options its file offers. */
  backdrop: z.union([z.string(), z.strictObject({ id: z.string(), options: z.record(z.string(), z.unknown()).default({}), seed: z.int().optional() })]).optional(),
  /** Decides everything left to chance: drawings on screens, notes, what stands in the background. */
  seed: z.int().default(1),
  camera: z.strictObject({
    /** Side the camera looks from. A number is degrees towards the mascot's left. */
    angle: z.union([z.enum(Object.keys(VIEWS) as [keyof typeof VIEWS]), finite], {
      error: `must be degrees or one of: ${Object.keys(VIEWS).join(', ')}`,
    }).default('front'),
    framing: z.enum(FRAMINGS).default('full'),
    /** Degrees the camera is raised, looking down. */
    pitch: finite.min(-60).max(80).default(12),
    /** 1.2 = everything 20% larger. */
    zoom: finite.positive().default(1),
    /** Slides the picture: [right, up] as a share of its size. */
    shift: z.tuple([finite, finite]).default([0, 0]),
    /** Field of view in degrees. Small = flatter, more like a drawing; above 25 the figure starts to bulge. */
    lens: finite.min(5).max(90).default(18),
  }).prefault({}),
  size: z.tuple([z.int().min(16).max(4096), z.int().min(16).max(4096)]).default([1080, 1080]),
  /** Default: the backdrop's colour, or white. */
  background: colour.optional(),
  /** Time in seconds. */
  t: finite.default(0),
  /** Makes the scene move. Without it, only poses that move by themselves do. `{}` is enough for a loop that looks alive. */
  motion: motionSchema.optional(),
  /** Multiplies every line width. */
  lines: finite.positive().default(1),
});

/** What you write in a scene file. */
export type SceneInput = z.input<typeof sceneSchema>;
/** The same with every default filled in. */
export type SceneSpec = z.output<typeof sceneSchema>;
export type MotionSpec = z.output<typeof motionSchema>;

export class SceneError extends Error {}

const pathOf = (path: PropertyKey[]) => path.map((p, i) => (typeof p === 'number' ? `[${p}]` : i ? `.${String(p)}` : String(p))).join('');

export type Issue = z.core.$ZodIssue;
/** For "a name or an object" fields, reports the problem of the form the writer clearly meant. */
export function flatten(issue: Issue, value: unknown): Issue[] {
  if (issue.code !== 'invalid_union' || !issue.errors.length) return [issue];
  const wantsObject = typeof issue.path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown> | undefined)?.[k], value) === 'object';
  const branch = issue.errors.find((e) => wantsObject && !e.some((i) => i.path.length === 0 && i.code === 'invalid_type'));
  return branch ? branch.flatMap((i) => flatten({ ...i, path: [...issue.path, ...i.path] } as Issue, value)) : [issue];
}

const explain = (error: z.ZodError, input: unknown, at = ''): string[] => error.issues.flatMap((i) => flatten(i, input)).map((i) => {
  const where = [at, pathOf(i.path)].filter(Boolean).join('.') || 'scene';
  if (i.code === 'unrecognized_keys') return `${where}: unknown field ${i.keys.map((k) => `"${k}"`).join(', ')}`;
  return `${where}: ${i.message.replace(/^Invalid input: /, '')}`;
});
export const refuse = (lines: string[]): never => { throw new SceneError(`The scene is not valid:\n  ${lines.join('\n  ')}`); };

/** Checks a scene and fills in defaults. Throws one error that lists every problem. */
export function parseScene(input: unknown): SceneSpec {
  const result = sceneSchema.safeParse(input);
  return result.success ? result.data : refuse(explain(result.error, input));
}

/** The same for the options of one prop or backdrop; `at` is their place in the scene. */
export function parseOptions(schema: z.ZodType, input: unknown, at: string): never {
  const result = schema.safeParse(input);
  return (result.success ? result.data : refuse(explain(result.error, input, at))) as never;
}
