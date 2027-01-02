import * as THREE from 'three';
import { heightsAt, nearestOn, type Thing } from '../src/check/solid.ts';
import { registry } from '../src/engine/registry.ts';
import { parseScene } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';
import type { Character, Pose } from '../src/engine/types.ts';
import type { Sheet } from '../src/characters/people/sheet.ts';

// What the tests need that run over everybody made from a sheet.
const files = import.meta.glob<Record<string, Sheet>>('../src/characters/*/sheet.ts', { eager: true });
export const SHEETS: readonly Sheet[] = Object.entries(files).filter(([file]) => !file.includes('/people/')).flatMap(([, all]) => Object.values(all));
export const PEOPLE = SHEETS.map((s) => s.id);

export const posesOf = (id: string): [string, Pose][] => Object.entries(registry.characters.get(id)!.poses ?? {}).map(([name, p]) => [name, typeof p === 'function' ? p(0) : p]);
/** Somebody alone in front of the camera, standing. */
export const person = (mascot: string): Character => buildStage(parseScene({ mascot })).character;
/** Puts them into a pose, seen from a side. */
export function show(who: Character, pose: Pose, angle = 0, pitch = 12): void {
  who.setPose(pose);
  const head = who.joints.head.getWorldQuaternion(new THREE.Quaternion()).invert(), a = THREE.MathUtils.degToRad(angle), b = THREE.MathUtils.degToRad(pitch);
  const eye = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)), seen = eye.clone().applyQuaternion(head);
  who.setView!({ body: angle, head: THREE.MathUtils.radToDeg(Math.atan2(seen.x, seen.z)), pitch: THREE.MathUtils.radToDeg(Math.asin(seen.y)) });
  who.root.updateMatrixWorld(true);
}

/** How deep a point lies in a thing, in metres, or 0 outside it. Every closed shape of the thing counts by itself. */
export function depth(thing: Thing, p: THREE.Vector3): number {
  const shapes = thing.faces.filter((f) => f.box.containsPoint(p)).map((f) => ({ name: '', faces: [f], box: f.box }));
  const round = shapes.filter((s) => { const y = heightsAt(s, p.x, p.z); return y.length % 2 === 0 && y.filter((v) => v > p.y).length % 2; });
  return Math.max(0, ...round.map((s) => nearestOn(s, p).distanceTo(p)));
}

/** Cloth and hair that hang free, each with the points that count: those of the cloth, and the middle line of a strand. */
export function hangingOn(who: Character): { kind: 'cloth' | 'hair'; of: THREE.Object3D; points: THREE.Vector3[] }[] {
  const found: ReturnType<typeof hangingOn> = [], ROUND = 10;
  who.root.traverse((of) => {
    if (of.name !== 'hanging') return;
    const cloth = (of as THREE.Mesh).isMesh, mesh = (cloth ? of : of.children[0]) as THREE.Mesh, at = mesh.geometry.getAttribute('position');
    const all = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld));
    const points = cloth ? all.filter((_, i) => i % 23 === 0) : Array.from({ length: at.count / ROUND }, (_, i) => all.slice(i * ROUND, (i + 1) * ROUND).reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(ROUND));
    found.push({ kind: cloth ? 'cloth' : 'hair', of, points });
  });
  return found;
}
