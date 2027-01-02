import type * as THREE from 'three';
import { z } from 'zod';
import type { Moment, Stance } from './moment.ts';
import type { Recipe } from '../assets/recipe.ts';
import type { Chance } from '../shapes/chance.ts';
import type { Clock } from './time.ts';
import type { Character, FaceState, Pose, Side } from './types.ts';

/**
 * Adding something = adding a file. Each file default-exports one definition or a list of them,
 * and is found by its place on disk, so nobody has to edit a shared list.
 */
export interface CharacterDef {
  kind: 'character';
  id: string;
  /** Who they are and how to know them, in a few words, for whoever chooses. Without it nobody is offered this mascot. */
  about?: string;
  create(): Character;
  /** Poses that suit only this mascot. They win over shared poses with the same name. */
  poses?: Record<string, PoseSource>;
  faces?: Record<string, FaceState>;
}
/** A pose, or a movement: a pure function of the time in seconds. */
export type PoseSource = Pose | ((t: number) => Pose);
export interface PoseDef { kind: 'pose'; id: string; pose: PoseSource }
export interface FaceDef { kind: 'face'; id: string; face: FaceState }

/** A place on a prop that a hand may touch. */
export interface Contact {
  /** Must be inside `root`. Origin: the middle of the place. +Z: out of the surface. +Y: up along it. */
  at: THREE.Object3D;
  /** Half-width and half-height, in metres, of the part that may be touched. Leave out for a single point. */
  area?: readonly [number, number];
}
/** The middle of a fist, and the way its thumb side faces: a rope held in it runs along `along`. `fingers`: the way they point when open. `palm`: the way the palm faces. */
export interface HandAt { at: THREE.Vector3; along: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3 }

export interface Prop {
  /** A mesh in it with `userData.footShadow` is hidden while the prop is held. */
  root: THREE.Object3D;
  /** Where a hand holds it, using the same directions as `Character.grips`. Must be inside `root`. */
  grip?: THREE.Object3D;
  /** Places to touch, by name. The first one is meant when a scene names none. */
  contacts?: Record<string, Contact>;
  /** Height of the flat top on which other props can stand, in metres. */
  top?: number;
  /** For things that bend, such as a cable. Called after posing with both hands, in the space around `root`. */
  follow?(hands: Record<Side, HandAt>): void;
  /**
   * For a moving scene: shows other values of the options named in `moving`, without building the prop again.
   * `now` holds all options. The look must depend on `now` only, never on earlier calls.
   */
  change?(now: Record<string, unknown>): void;
  /** For what moves by itself, such as steam. Called for every picture of a moving scene, after everything is in place. Must depend on `clock` and the place of `root` only. */
  live?(clock: Clock): void;
}
export interface PropDef {
  kind: 'prop';
  id: string;
  /** The file it was read from, with its card. */
  recipe?: Recipe;
  /** What a scene may set, with defaults. */
  options: z.ZodType;
  /** Options that `change` can show while the scene moves. */
  moving?: readonly string[];
  /** `seed` decides everything left to chance. The same options and seed must give the same prop. */
  create(options: never, seed: number): Prop;
}

/** What the camera sees, in the place's own metres, on the upright plane at depth `z` (0 = through the mascot, negative = behind). */
export interface View {
  /** Middle and radius of the area hidden by the mascot's head. Keep strong lines and dark shapes out of it. */
  head(z: number): { x: number; y: number; r: number };
  /** Edges of the picture. */
  frame(z: number): { left: number; right: number; bottom: number; top: number };
}
export interface Place { root: THREE.Object3D; background?: string; groundShadow?: string }
export interface BackdropDef {
  kind: 'backdrop';
  id: string;
  options: z.ZodType;
  /**
   * The place, in metres: floor at y = 0, the mascot at the origin, the camera on the +Z side.
   * It turns with the camera, so it is behind the mascot from every angle.
   * May also give the colours below, when they depend on the options.
   */
  create(options: never, seen: { seed: number; view: View }): THREE.Object3D | Place;
  /** Colour behind everything, when the scene gives none. */
  background?: string;
  /** Colour of the flat oval under the mascot. Leave out for none. */
  groundShadow?: string;
}

/** What a named move may ask about the scene it is used in. */
export interface MoveScene {
  /** The hand that does it. */
  side: Side;
  /** How often, how strongly (1 = normal), and how long in seconds. A move with `whole` runs from the start to the end of the scene. */
  times: number;
  strength: number;
  seconds: number;
  /** True when the scene is a loop: a move with `whole` must then end as it began. */
  loop: boolean;
  /** The prop it is about, by its name in the scene, and the values of its options in the still scene. */
  prop?: {
    name: string; options: Record<string, unknown>; moving: readonly string[];
    /** The spot his hand touches: metres to the right of the middle of that surface, and up. */
    at: readonly [number, number];
  };
  /** Finds the first of these poses or faces that this mascot has. */
  pose(...names: string[]): Pose | undefined;
  face(...names: string[]): FaceState | undefined;
  /** The still pose, and whether he sits. */
  still: Pose;
  sits: boolean;
  /** How the feet stand in the still pose. */
  feet: Record<Side, Stance>;
  chance: Chance;
}
export interface MoveDef {
  kind: 'move';
  id: string;
  /** One line for the menu that a person or a text model picks from. */
  says: string;
  /** Natural length in seconds when done `times` times. */
  length(times: number): number;
  /** Default for `times`. */
  times: number;
  /** Goes on for as long as the scene does. */
  whole?: boolean;
  /**
   * What the move needs. `touch`: a hand that touches a prop. `drink`: a hand that holds a prop with a `rim`. `free`: a hand with nothing to do.
   * Leave out when any figure can do it.
   */
  needs?: 'touch' | 'drink' | 'free';
  /** Returns the movement: seconds since its start -> what it adds. It must begin and end with nothing added, and at rest. */
  create(scene: MoveScene): (s: number) => Moment;
}

export const defineMove = (d: Omit<MoveDef, 'kind'>): MoveDef => ({ kind: 'move', ...d });
export const defineCharacter = (d: Omit<CharacterDef, 'kind'>): CharacterDef => ({ kind: 'character', ...d });
export const definePose = (id: string, pose: PoseSource): PoseDef => ({ kind: 'pose', id, pose });
export const defineFace = (id: string, face: FaceState): FaceDef => ({ kind: 'face', id, face });

/** Leave `options` out when there is nothing to set. */
type With<Def, S extends z.ZodType> = Omit<Def, 'kind' | 'options' | 'create' | 'moving'> & { options?: S; moving?: readonly (keyof z.output<S> & string)[] };
const NONE = z.strictObject({});
/** A prop written as code. Those of the library are recipes, see docs/ASSETS.md; this is for tests and trials. */
export const defineProp = <S extends z.ZodType = typeof NONE>(d: With<PropDef, S> & { create(options: z.output<S>, seed: number): Prop }): PropDef =>
  ({ kind: 'prop', options: NONE, ...d });
export const defineBackdrop = <S extends z.ZodType = typeof NONE>(
  d: With<BackdropDef, S> & { create(options: z.output<S>, seen: Parameters<BackdropDef['create']>[1]): THREE.Object3D | Place },
): BackdropDef => ({ kind: 'backdrop', options: NONE, ...d });
