import type * as THREE from 'three';
import { z, type Prop, type Surface } from '../../engine/kit.ts';
import { REACH } from '../formula.ts';

/** For settings in metres: a place, and a length. What a behaviour makes grows with them, so each has a limit. */
export const place = z.number().min(-REACH).max(REACH).meta({ example: 0.1 }), length = z.number().positive().max(REACH).meta({ example: 0.1 });

/** What a behaviour may ask of the recipe it is used in. */
export interface Kit {
  /** Decides everything left to chance. */
  seed: number;
  /** The whole prop. */
  root: THREE.Object3D;
  look(name: string): Surface;
  /** A named group that was built before, if there is one with the options as they are. */
  part(name: string): THREE.Object3D | undefined;
}
export interface Made<S> extends Pick<Prop, 'follow' | 'live'> {
  root?: THREE.Object3D;
  /** Groups that grip and contacts may be `in`. */
  parts?: Record<string, THREE.Object3D>;
  /** Later parts may lie `on` it. */
  solid?: THREE.BufferGeometry;
  /** Shows other settings. The look must depend on `now` only, never on earlier calls. */
  change?(now: S): void;
}
/** What shapes cannot say, as code. A recipe asks for it by name. Keep the list short. */
export interface Behaviour<S extends z.ZodObject = z.ZodObject> {
  /** For people who write recipes. */
  says: string;
  settings: S;
  /** Settings that name a look of the recipe. */
  looks?: readonly string[];
  /** Settings that name a group of the recipe without which it cannot work. */
  groups?: readonly string[];
  /** Names of the groups it makes. */
  parts?: readonly string[];
  create(settings: z.output<S>, kit: Kit): Made<z.output<S>>;
}
export const behaviour = <S extends z.ZodObject>(b: Behaviour<S>): Behaviour => b as unknown as Behaviour;
