import * as THREE from 'three';
import type { Character, JointName, Side } from '../engine/types.ts';

const DEG = 180 / Math.PI;

/** One way a joint can bend, how far it is bent now, and the most a person can do. All in degrees. */
export interface Bend { joint: JointName; how: string; now: number; most: number }

/** The way a bone points that hangs down at rest, as seen by its parent. */
const down = (q: THREE.Quaternion): THREE.Vector3 => new THREE.Vector3(0, -1, 0).applyQuaternion(q);
/** The part of a turn that goes round the bone itself, the short way. */
const twist = ({ y, w }: THREE.Quaternion): number => { const a = 2 * Math.atan2(y, w) * DEG; return a > 180 ? a - 360 : a < -180 ? a + 360 : a; };
const lean = (v: number): number => Math.asin(Math.max(-1, Math.min(1, v))) * DEG;

/** Measures the joints as they stand, however they came to be so: by the pose, by `joints`, `reach`, `meet` or a move. */
export function bends(character: Character): Bend[] {
  const { joints } = character, out: Bend[] = [], q = (name: JointName) => joints[name].quaternion;
  const add = (joint: JointName, how: string, now: number, most: number) => out.push({ joint, how, now, most });
  for (const side of ['L', 'R'] as Side[]) {
    const k = side === 'L' ? 1 : -1, arm = down(q(`shoulder${side}`)), fore = down(q(`elbow${side}`)), hand = down(q(`wrist${side}`)), thigh = down(q(`hip${side}`)), shin = down(q(`knee${side}`)), foot = down(q(`ankle${side}`));
    add(`shoulder${side}`, 'back behind him', lean(-arm.z), 65);
    add(`shoulder${side}`, 'across his chest', lean(-arm.x * k), 65);
    add(`shoulder${side}`, 'twisted round its own length', Math.abs(twist(q(`shoulder${side}`))), 120);
    add(`elbow${side}`, 'folded', Math.acos(Math.max(-1, Math.min(1, -fore.y))) * DEG, 150);
    add(`elbow${side}`, 'bent backwards', lean(-fore.z), 8);
    add(`elbow${side}`, 'bent sideways', Math.abs(lean(fore.x)), 15);
    add(`wrist${side}`, 'bent', Math.acos(Math.max(-1, Math.min(1, -hand.y))) * DEG, 90);
    add(`wrist${side}`, 'twisted', Math.abs(twist(q(`wrist${side}`)) + twist(q(`elbow${side}`))), 145);
    add(`hip${side}`, 'lifted forwards', Math.atan2(thigh.z, -thigh.y) * DEG, 130);
    add(`hip${side}`, 'back behind him', lean(-thigh.z), 50);
    add(`hip${side}`, 'out to the side', lean(thigh.x * k), 70);
    add(`hip${side}`, 'across the other leg', lean(-thigh.x * k), 45);
    add(`knee${side}`, 'folded', Math.acos(Math.max(-1, Math.min(1, -shin.y))) * DEG, 155);
    add(`knee${side}`, 'bent forwards', lean(shin.z), 8);
    add(`knee${side}`, 'bent sideways', Math.abs(lean(shin.x)), 15);
    add(`ankle${side}`, 'bent', Math.acos(Math.max(-1, Math.min(1, -foot.y))) * DEG, 70);
    add(`ankle${side}`, 'twisted', Math.abs(twist(q(`ankle${side}`))), 60);
  }
  const back = q('spine').clone().multiply(q('chest')), neck = q('neck').clone().multiply(q('head'));
  for (const [joint, turn, [fore, behind, side, round]] of [['spine', back, [80, 40, 45, 55]], ['head', neck, [65, 60, 45, 85]]] as const) {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
    add(joint, 'bent forwards', Math.atan2(up.z, up.y) * DEG, fore);
    add(joint, 'bent backwards', Math.atan2(-up.z, up.y) * DEG, behind);
    add(joint, 'tilted to the side', Math.abs(lean(up.x)), side);
    add(joint, 'turned', Math.abs(twist(turn)), round);
  }
  return out;
}
