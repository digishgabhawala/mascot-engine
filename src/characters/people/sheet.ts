import type { FaceState, Pose } from '../../engine/kit.ts';
import type { Ring } from '../../shapes/index.ts';
import type { P3, Slice } from './form.ts';

/**
 * A person is a sheet of data: what differs from one to the next. Skeleton, hands, poses, faces and the way
 * things are drawn are shared. All lengths are shares of the height `H` in `size.ts`, and places are
 * those of somebody who stands straight: x to their left, y up from the floor, z to the front.
 */
export interface Sheet {
  id: string;
  /** Who they are and how to know them, in a few words: whoever plans a picture chooses by this. */
  about: string;
  /** How tall they are, 1 being the height everything here is a share of. The whole body grows alike, and so does what they hold. */
  height?: number;
  skin: Required<Tone>;
  head: HeadSheet;
  face: FaceSheet;
  glasses?: GlassesSheet;
  hair: HairSheet;
  beard?: BeardSheet;
  moustache?: MoustacheSheet;
  top: TopSheet;
  /** What is worn over it: an open jacket, a vest. It is cut like a top, a little wider all round. */
  over?: TopSheet;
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
  /** Thickness of the neck as a share of Dev's. */
  neck: number;
  /** Level slices of the skull, chin to crown, without the nose. */
  skull: readonly Slice[];
  nose: {
    /** From between the eyes to the tip, and half its thickness at each. */
    ridge: readonly P3[]; r: readonly number[];
    /** One wing: its place and half its size. */
    wing: readonly [P3, P3];
    /** How much further it stands out in a drawing from the side. */
    out: number;
    /** Its line from the front: width and height as shares of Dev's, and the height of its base as seen. */
    drawn: { wide: number; rise: number; base: number };
  };
  /** Middle of the left ear, its size as a share of Dev's, and the colour of a small earring. */
  ear: { at: P3; size: number; ring?: Tone; /** Under the hair, so there is nothing to draw. */ covered?: true };
}

export interface FaceSheet {
  /**
   * Middle of the eye (height as seen in a standard picture) and half its size. `almond`: 0 = round, 1 = pointed at
   * the corners. `slant`: how much higher the outer corner is, as a share of `h`. `lash`: width of the line of
   * the upper lid; `flick`: how steeply it goes on past the outer corner.
   */
  eye: { x: number; y: number; w: number; h: number; almond: number; slant: number; lash: number; flick: number };
  iris: string;
  /** The lid when it has come down, a little darker than the skin. */
  lid: string;
  /** Height of the closed mouth, as seen. */
  mouth: number;
  /** How wide mouths are, as a share of Dev's. Default 1; less on a narrow jaw. */
  mouthWide?: number;
  /** Lips with a colour of their own, and how full they are. Without them the mouth is a line. */
  lips?: { color: string; upper: number; lower: number };
  /** Middle line of a calm brow, from the nose outwards, heights as seen; its thickness from there (0) to its end (1), and where it begins and ends. */
  brow: { line: Points; thick: Points; from: number; to: number; /** Default: black. */ color?: string };
  /** Edge of the cheek that carries a sliver of shade: [height, distance from the middle]. Not under a beard. */
  cheek?: Points;
  /** Lines that a life has drawn, on the left: points across and up as seen, and width. `eye`: they keep to the corner of the eye in a turned head. */
  lines?: { color: string; strokes: readonly { at: Points; width: number; eye?: true }[] };
}

export interface GlassesSheet {
  /** One lens: middle, half sizes to the middle of the frame, degrees its outer edge is swept back, thickness of the frame. */
  lens: { x: number; y: number; z: number; rx: number; ry: number; sweep: number; frame: number };
  /** Skin as seen through the glass. */
  tint: string;
  /** The frame: default black with a grey gleam. `light` is the gleam on it. */
  tone?: Required<Tone>;
  /** How far apart the arms are, as a share of the usual: less where they go in under long hair. */
  arms?: number;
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
  /** Bald on top: the upper edge of the hair, by degrees away from the front. Where it is not above the lower one there is no hair. */
  bald?: Points;
  /** How far the cap goes up on its inside. Less where its edge comes near the crown. */
  lining?: number;
  /** Height where its colour turns to shade, by degrees away from the front: uneven points leaning back, as if locks ended there. */
  shade: Points;
  /** Light streaks on it: from and to (degrees round the head), height at both ends, width. */
  streaks: readonly (readonly [number, number, number, number, number])[];
  locks: readonly Lock[];
  tufts: readonly Tuft[];
  curls?: CurlSheet;
  fall?: FallSheet;
}

/**
 * Long hair: strands that start on the head and come to rest over a shoulder. Each is one stroke along `path`, in space,
 * as it lies on somebody who stands straight and looks ahead; it then follows head, chest, arm and the pull of the earth.
 */
export interface FallSheet {
  strands: readonly (Pick<Lock, 'narrow' | 'root' | 'under' | 'shaded' | 'rim' | 'streaks' | 'over'> & { path: readonly P3[]; width: number; /** Shifts its waves against those of the others, in turns. */ phase?: number; /** How closely it lies on the head, instead of showing its broad side to the viewer: 0.45 as a rule, 2 for a fringe on the forehead. */ lean?: number })[];
  /** How far the waves swing out, their length, and the height where they begin. */
  wave: { size: number; length: number; from: number };
}

/** Short curls all over the cap: how thick (half) at the sides and on top, the height where they begin, and how far their middle stands off, as a share of their size. */
export interface CurlSheet { size: P2; from: number; lift: number }

/** A moustache in two halves: the middle line of the left one from under the nose outwards [across, height as seen], its height and how far it stands off along the way (0 to 1). */
export interface MoustacheSheet { line: Points; high: Points; off: number; streaks: readonly (readonly [number, number, number, number])[] }

export interface BeardSheet {
  /** Its upper edge: degrees away from the front round the jaw, height as seen. */
  edge: Points;
  thick: number;
  /** Light streaks on each side, like those of the hair. */
  streaks: HairSheet['streaks'];
}

/** The edge of the trunk itself as seen from the front, on their left (1) or right, from one height to another. */
export interface Edge { side: 1 | -1; from: number; to: number }
/** A flat drawing on cloth: smooth curves one after the other, closed to one shape. */
export interface Fold { on: 'front' | 'back'; look: 'shade' | 'lit'; curves: readonly (Points | Edge)[]; /** Gone when they bend far over. */ upright?: boolean }

/** A pen line on cloth, as seen from the front or from behind: smooth through its points, its width, and the share of it that runs out at both ends. */
export interface Seam { on: 'front' | 'back'; points: Points; width: number; taper?: P2; /** Corners stay corners. */ straight?: boolean; /** Thread of another colour. */ color?: string }

export interface TopSheet {
  tone: Required<Tone>;
  region: string;
  /** Height of the neck opening at the sides, how deep it dips in front and rises behind, and how far below it the band is stitched: at the sides, and more in front. */
  collar: { at: number; front: number; back: number; band?: P2 };
  /** Level slices of the trunk, hem to neck, before the neck is dipped. */
  trunk: readonly Slice[];
  /** The left sleeve on a straight arm: y down from the shoulder, outside towards +X. A vest has none, or what is under it is not seen. */
  sleeve?: readonly Slice[];
  /** How far down the arm that sleeve ends, and how much shorter it is on the outside. */
  cuff?: P2;
  /** The rest of a longer sleeve, along the arm from the shoulder, with lines round it. It takes over inside the short one. */
  long?: { rings: readonly Ring[]; lines: readonly number[]; /** Short lines along the arm, from and to. */ ribs?: P2; /** Turned up at the end: colour, and from where. */ turnUp?: { tone: Tone; from: number } };
  /** Distance of the armhole from the middle, at the height of the armpit. */
  armhole: number;
  hem: number;
  /** A knitted band along the hem, this high. */
  ribs?: number;
  /** A stitched band along the hem, this high. */
  waistband?: number;
  /** Open in front: half its width by height. */
  open?: Points;
  /** A V-neck: its lowest point, how steeply it opens (up for each step aside), and the width of the knitted band round the neck. Without a sleeve it ends at the armhole. */
  vee?: { at: number; slope: number; band: number };
  leaves?: LeavesSheet;
  stripes?: { tone: Tone; /** Height of the lowest and the highest, from one to the next, and how high each is. */ from: number; to: number; every: number; high: number; /** How far they go to each side. */ half: number };
  /** Where the always shaded flank ends, by degrees away from the front. */
  flank: Points;
  folds: readonly Fold[];
  seams?: readonly Seam[];
  hood?: HoodSheet;
  pocket?: PocketSheet;
  skirt?: SkirtSheet;
}

/** A collar that is folded over, for the left half from behind to the front: its fold round the neck, and its outer edge down to the point. It is kept on the cloth below. */
export interface LeavesSheet { fold: readonly P3[]; edge: readonly P3[]; thick: number; tone?: Required<Tone>; region?: string }

/** A hood that lies on the shoulders: the roll round the neck, for the left half from behind to the front, with its thickness, and the bag behind: middle and half size. */
export interface HoodSheet { roll: readonly P3[]; thick: readonly number[]; bag: readonly [P3, P3]; cord: Tone }

/** A pocket across the belly, open at both slanted sides: its lower edge, half its width and the height where the slant begins and where it ends, and how far the openings stand off. */
export interface PocketSheet { low: number; corner: P2; top: P2; gape: number }

/**
 * A top that goes on below the hips, as one panel in front and one behind, open at the sides. Its outline is that of `trunk`.
 * Where it begins (inside the hem of the trunk), its own hem, half the width of the slit there in degrees, a stitched line above it,
 * and how thick the thighs below it are, as a share of the usual.
 */
export interface SkirtSheet { from: number; hem: number; slit: number; stitch: number; thigh: number }

export interface TrousersSheet {
  tone: Required<Tone>;
  /** The left leg, from the hip down. */
  leg: readonly Ring[];
  /** How much the end rides up over the instep. */
  ride: number;
  /** Thickness of the thigh, and width and depth of the seat, as shares of Dev's. */
  girth: number;
  seat: P2;
  /** Turned up at the end: colour, and from where. */
  turnUp?: { tone: Tone; from: number };
  /** A pressed crease down the front. */
  pressed?: true;
}

/** `slip-on`: closed and plain. `trainer`: thick sole, toe cap, laces. `flat`: cut low, the instep is bare. `lace-up`: leather, with a heel. */
export interface ShoeSheet { kind: 'slip-on' | 'trainer' | 'flat' | 'lace-up'; upper: Required<Tone>; sole: Tone }
