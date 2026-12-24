import type * as THREE from 'three';
import type { Character, FaceState, Pose } from './types.ts';

/**
 * Adding something = adding a file. Each file default-exports one definition or a list of them,
 * and is found by its place on disk, so nobody has to edit a shared list.
 */
export interface CharacterDef {
  kind: 'character';
  id: string;
  create(): Character;
  /** Poses that suit only this mascot. They win over shared poses with the same name. */
  poses?: Record<string, PoseSource>;
  faces?: Record<string, FaceState>;
}
/** A pose, or a movement: a pure function of the time in seconds. */
export type PoseSource = Pose | ((t: number) => Pose);
export interface PoseDef { kind: 'pose'; id: string; pose: PoseSource }
export interface FaceDef { kind: 'face'; id: string; face: FaceState }

export interface Prop {
  root: THREE.Object3D;
  /** Where a hand holds it, using the same directions as `Character.grips`. Must be inside `root`. */
  grip?: THREE.Object3D;
}
export interface PropDef { kind: 'prop'; id: string; create(): Prop }

export interface BackdropDef {
  kind: 'backdrop';
  id: string;
  /**
   * The place, in metres: floor at y = 0, the mascot at the origin, the camera on the +Z side.
   * It turns with the camera, so it is behind the mascot from every angle.
   */
  create(): THREE.Object3D;
  /** Colour behind everything, when the scene gives none. */
  background?: string;
  /** Colour of the flat oval under the mascot. Leave out for none. */
  groundShadow?: string;
}

export const defineCharacter = (d: Omit<CharacterDef, 'kind'>): CharacterDef => ({ kind: 'character', ...d });
export const definePose = (id: string, pose: PoseSource): PoseDef => ({ kind: 'pose', id, pose });
export const defineFace = (id: string, face: FaceState): FaceDef => ({ kind: 'face', id, face });
export const defineProp = (d: Omit<PropDef, 'kind'>): PropDef => ({ kind: 'prop', ...d });
export const defineBackdrop = (d: Omit<BackdropDef, 'kind'>): BackdropDef => ({ kind: 'backdrop', ...d });
