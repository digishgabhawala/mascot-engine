import { z } from 'zod';
import { HAND_SHAPES, JOINT_FIELDS, JOINT_NAMES, MOUTH_SHAPES, type JointAngles, type JointName } from './types.ts';

const finite = z.number();
const vec3 = z.tuple([finite, finite, finite]);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a colour like "#3fa45b"');
const angle = finite.min(-360).max(360).optional();

const jointsSchema = z.strictObject(Object.fromEntries(JOINT_NAMES.map((name) => [
  name, z.strictObject(Object.fromEntries(JOINT_FIELDS[name].map((f) => [f, angle]))).optional(),
])) as unknown as Record<JointName, z.ZodOptional<z.ZodType<JointAngles, JointAngles>>>);

const handShape = z.enum(HAND_SHAPES);
const brow = z.strictObject({ raise: finite.min(-1).max(1).optional(), tilt: finite.min(-1).max(1).optional() });
const lid = finite.min(0).max(1);

export const ANGLES = {
  front: 0, 'three-quarter': 40, side: 90, back: 180,
  'three-quarter-right': -40, 'side-right': -90, 'three-quarter-back': 140,
} as const;
export const FRAMINGS = ['full', 'waist', 'closeup', 'all'] as const;

export const sceneSchema = z.strictObject({
  /** Which mascot to draw. */
  mascot: z.string(),
  /** A pose name, or a name with joint angles changed, or joint angles alone (from the rest pose). */
  pose: z.union([z.string(), z.strictObject({
    name: z.string().optional(), joints: jointsSchema.optional(), offset: vec3.optional(), ground: z.boolean().optional(),
  })]).default('stand'),
  /** A face name, or a name with parts changed. */
  face: z.union([z.string(), z.strictObject({
    name: z.string().optional(),
    brows: z.strictObject({ L: brow.optional(), R: brow.optional() }).optional(),
    eyes: finite.min(0.3).max(2).optional(),
    gaze: z.tuple([finite.min(-1).max(1), finite.min(-1).max(1)]).optional(),
    lids: z.strictObject({ L: lid.optional(), R: lid.optional() }).optional(),
    mouth: z.enum(MOUTH_SHAPES).optional(),
  })]).default('neutral'),
  hands: z.strictObject({ L: handShape.optional(), R: handShape.optional() }).default({}),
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
  })).default([]),
  backdrop: z.string().optional(),
  camera: z.strictObject({
    /** Side the camera looks from. A number is degrees towards the mascot's left. */
    angle: z.union([z.enum(Object.keys(ANGLES) as [keyof typeof ANGLES]), finite]).default('front'),
    framing: z.enum(FRAMINGS).default('full'),
    /** Degrees the camera is raised, looking down. */
    pitch: finite.min(-60).max(80).default(4),
    /** 1.2 = everything 20% larger. */
    zoom: finite.positive().default(1),
    /** Slides the picture: [right, up] as a share of its size. */
    shift: z.tuple([finite, finite]).default([0, 0]),
    /** Lens angle in degrees. Small = flatter, more like a drawing. */
    lens: finite.min(5).max(90).default(18),
  }).prefault({}),
  size: z.tuple([z.int().min(16).max(4096), z.int().min(16).max(4096)]).default([1080, 1080]),
  /** Default: the backdrop's colour, or white. */
  background: colour.optional(),
  /** Time in seconds. */
  t: finite.default(0),
  /** Multiplies every line width. */
  lines: finite.positive().default(1),
});

/** What you write in a scene file. */
export type SceneInput = z.input<typeof sceneSchema>;
/** The same with every default filled in. */
export type SceneSpec = z.output<typeof sceneSchema>;

export class SceneError extends Error {}

const pathOf = (path: PropertyKey[]) => path.map((p, i) => (typeof p === 'number' ? `[${p}]` : i ? `.${String(p)}` : String(p))).join('');

type Issue = z.core.$ZodIssue;
/** For "a name or an object" fields, reports the problem of the form the writer clearly meant. */
function flatten(issue: Issue, value: unknown): Issue[] {
  if (issue.code !== 'invalid_union' || !issue.errors.length) return [issue];
  const wantsObject = typeof issue.path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown> | undefined)?.[k], value) === 'object';
  const branch = issue.errors.find((e) => wantsObject && !e.some((i) => i.path.length === 0 && i.code === 'invalid_type'));
  return branch ? branch.flatMap((i) => flatten({ ...i, path: [...issue.path, ...i.path] } as Issue, value)) : [issue];
}

/** Checks a scene and fills in defaults. Throws one error that lists every problem. */
export function parseScene(input: unknown): SceneSpec {
  const result = sceneSchema.safeParse(input);
  if (result.success) return result.data;
  const lines = result.error.issues.flatMap((i) => flatten(i, input)).map((i) => {
    const where = pathOf(i.path) || 'scene';
    if (i.code === 'unrecognized_keys') return `${where}: unknown field ${i.keys.map((k) => `"${k}"`).join(', ')}`;
    return `${where}: ${i.message.replace(/^Invalid input: /, '')}`;
  });
  throw new SceneError(`The scene is not valid:\n  ${lines.join('\n  ')}`);
}
