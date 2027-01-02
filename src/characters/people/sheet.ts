import type { FaceState, Pose } from '../../engine/kit.ts';
import type { P3, Slice } from './form.ts';

/**
 * A person is a sheet of data: what differs from one to the next. Skeleton, hands, poses, faces and the way
 * things are drawn are shared. All lengths are shares of the height `H` in `size.ts`, and places are
 * those of somebody who stands straight: x to their left, y up from the floor, z to the front.
 */
export interface Sheet {
  id: string;
  skin: Required<Tone>;
  head: HeadSheet;
  face: FaceSheet;
  glasses?: GlassesSheet;
  hair: HairSheet;
  top: TopSheet;
  trousers: TrousersSheet;
  shoes: ShoeSheet;
  /** Poses and faces of their own. They win over the shared ones with the same name. */
  poses?: Record<string, Pose>;
  faces?: Record<string, FaceState>;
}

/** Colour in the light, in the shade, and of the thin trim on edges that face the light. */
export interface Tone { color: string; shade: string; light?: string }
export type P2 = readonly [number, number];
export type Points = readonly P2[];

export interface HeadSheet {
  /** Level slices of the skull, chin to crown, without the nose. */
  skull: readonly Slice[];
  nose: {
    /** From between the eyes to the tip, and half its thickness at each. */
    ridge: readonly P3[]; r: readonly number[];
    /** One wing: its place and half its size. */
    wing: readonly [P3, P3];
  };
}

export interface FaceSheet {
  /** Middle of the eye (height as seen in a standard picture) and half its size. */
  eye: { x: number; y: number; w: number; h: number };
  iris: string;
  /** The lid when it has come down, a little darker than the skin. */
  lid: string;
  /** Height of the closed mouth, as seen. */
  mouth: number;
  /** Middle line of a calm brow, from the nose outwards, heights as seen; its thickness from there (0) to its end (1), and where it begins and ends. */
  brow: { line: Points; thick: Points; from: number; to: number };
  /** Edge of the cheek that carries a sliver of shade: [height, distance from the middle]. */
  cheek: Points;
}

export interface GlassesSheet {
  /** One lens: middle, half sizes to the middle of the frame, degrees its outer edge is swept back, thickness of the frame. */
  lens: { x: number; y: number; z: number; rx: number; ry: number; sweep: number; frame: number };
  /** Skin as seen through the glass. */
  tint: string;
}

/** Points of a lock as drawn: across the picture, height, and depth, which that picture does not show. */
export interface Lock {
  /** [x, height as seen, z] */
  front: readonly P3[];
  /** [z, height as seen, x], from his left. */
  side: readonly P3[];
  /** From his right, where it differs: the sweep then lies back over the head, and the bunch on his left makes the flicks in front. */
  right?: readonly P3[];
  /** Lies on the skin and goes round with it; the others stand off from the head. */
  lies?: boolean;
  /** Widest part, from the front and from the side. */
  width: P2;
  /** Where it begins to narrow, 0 to 1, and its width at the root as a share of the widest. */
  narrow?: number;
  root?: number;
  /** Order of the strokes: how far this one is held towards the viewer. */
  over: number;
  /** The edge that is in shadow and carries the pen line, and how much of the width is shaded at most. */
  under: -1 | 1;
  shaded?: number;
  /** Pen line along that edge: from, to, width. */
  rim?: P3;
  /** Light streaks: across (-1 to 1, 1 = the shaded edge), from, to, width. */
  streaks?: readonly (readonly [number, number, number, number])[];
  /** Thin strands that part from it: where they leave it (0 to 1), across there, how far off its end is (+ = the shaded side), how much further than the lock it reaches (share of the lock), width. */
  strands?: readonly (readonly [number, number, number, number, number])[];
}

/**
 * A small tuft: a short pointed strand that grows out of the cap at one place and stands off from it
 * at its end. Unlike a lock it keeps its place on the head from all sides, so every outline gets its points.
 * Degrees round the head and height where it starts, the same where it ends, how far its end stands off, width.
 */
export type Tuft = readonly [number, number, number, number, number, number];

export interface HairSheet {
  tone: Required<Tone>;
  /** The hair that lies close to the head, as level slices. */
  cap: readonly Slice[];
  /** Its lower edge: degrees round the head (0 = front, + = their left), height as seen. */
  edge: Points;
  /** Height where its colour turns to shade, by degrees away from the front: uneven points leaning back, as if locks ended there. */
  shade: Points;
  /** Light streaks on it: from and to (degrees round the head), height at both ends, width. */
  streaks: readonly (readonly [number, number, number, number, number])[];
  locks: readonly Lock[];
  tufts: readonly Tuft[];
}

/** The edge of the trunk itself as seen from the front, on their left (1) or right, from one height to another. */
export interface Edge { side: 1 | -1; from: number; to: number }
/** A flat drawing on cloth: smooth curves one after the other, closed to one shape. */
export interface Fold { on: 'front' | 'back'; look: 'shade' | 'lit'; curves: readonly (Points | Edge)[]; /** Gone when they bend far over. */ upright?: boolean }

export interface TopSheet {
  tone: Required<Tone>;
  region: string;
  /** Level slices of the trunk, hem to neck, before the neck is dipped. */
  trunk: readonly Slice[];
  /** The left sleeve on a straight arm: y down from the shoulder, outside towards +X. */
  sleeve: readonly Slice[];
  hem: number;
  /** Where the always shaded flank ends, by degrees away from the front. */
  flank: Points;
  folds: readonly Fold[];
}

export interface TrousersSheet { tone: Required<Tone> }
export interface ShoeSheet { upper: Required<Tone>; sole: Tone }
