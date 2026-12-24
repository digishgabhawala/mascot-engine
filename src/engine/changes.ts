import * as THREE from 'three';
import type { DrawnObject } from './renderer.ts';
import { STYLE } from './style.ts';
import { Ink, Surface, frameUniforms } from './surface.ts';

/** A box in the picture, in pixels from the bottom left: left, bottom, right, top. */
export type Box = readonly [number, number, number, number];

/** What a part looked like when it was drawn last. */
interface State { matrix: number[]; geometry: THREE.BufferGeometry; data: Map<string, { version: number; sum: number }>; look: string }
interface Seen extends State { corners: THREE.Vector3[]; box: Box }

/**
 * Finds out where a picture differs from the one before, by comparing all that decides how a part is
 * drawn: its place, its shape, its colours, and whether it can be seen. It knows nothing about
 * mascots or props, so nothing needs to be registered when a new one moves.
 */
export class Changes {
  private seen = new Map<THREE.Object3D, Seen>();
  private view: number[] = [];

  /**
   * Boxes around all that changed since the last call, where it was and where it is now. `undefined`
   * means that the whole picture did: at the first call, or when the camera moved.
   */
  look(scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number): Box[] | undefined {
    const before = this.seen, now = new Map<THREE.Object3D, Seen>(), view = [...camera.projectionMatrix.elements, ...camera.matrixWorldInverse.elements, width, height];
    const all = !this.view.length || view.some((v, i) => v !== this.view[i]), boxes: Box[] = [], shades: Box[] = [], still: Box[] = [];
    const boxOf = (corners: THREE.Vector3[]) => around(corners, camera, width, height);
    const visit = (node: THREE.Object3D, backdrop: boolean): void => {
      if (!node.visible) return;
      const drawn = node.userData.drawnObject as DrawnObject | undefined;
      if (drawn) ({ backdrop } = drawn);
      const { material, geometry } = node as THREE.Mesh;
      if ((material instanceof Surface || material instanceof Ink) && geometry) {
        const was = before.get(node), { changed, state } = compare(node as THREE.Mesh, was);
        const corners = !was || changed || all ? cornersOf(geometry, node.matrixWorld, camera) : was.corners, box = corners === was?.corners ? was.box : boxOf(corners);
        now.set(node, { ...state, corners, box });
        if (changed) {
          boxes.push(box);
          if (was) boxes.push(was.box);
          // Its shadow falls away from the light, a short way and no further.
          if (material instanceof Surface && material.options.casts) {
            const away = frameUniforms.uLight.value.clone().multiplyScalar(-STYLE.shadowReach);
            for (const c of [corners, was?.corners]) if (c) shades.push(boxOf([...c, ...c.map((p) => p.clone().add(away))]));
          }
        } else if (!backdrop && material instanceof Surface && material.options.receives !== false && material.options.shadowAt !== -1) still.push(box);
      }
      node.children.forEach((c) => visit(c, backdrop));
    };
    visit(scene, false);
    for (const [node, was] of before) if (!now.has(node)) boxes.push(was.box);
    for (const s of shades) for (const b of still) {
      const both: Box = [Math.max(s[0], b[0]), Math.max(s[1], b[1]), Math.min(s[2], b[2]), Math.min(s[3], b[3])];
      if (both[0] < both[2] && both[1] < both[3]) boxes.push(both);
    }
    this.seen = now;
    this.view = view;
    return all ? undefined : boxes;
  }

  /** Where a part was at the last call. */
  boxOf(node: THREE.Object3D): Box | undefined { return this.seen.get(node)?.box; }

  forget(): void { this.seen.clear(); this.view = []; }
}

function compare(node: THREE.Mesh, was: Seen | undefined): { changed: boolean; state: State } {
  const { geometry, material, matrixWorld } = node, matrix = matrixWorld.elements.slice(), data = new Map<string, { version: number; sum: number }>();
  let changed = !was || was.geometry !== geometry || matrix.some((v, i) => v !== was.matrix[i]);
  const parts: [string, THREE.BufferAttribute][] = Object.entries(geometry.attributes) as [string, THREE.BufferAttribute][];
  if (geometry.index) parts.push(['index', geometry.index]);
  for (const [name, { array, version }] of parts) {
    const old = was?.geometry === geometry ? was.data.get(name) : undefined;
    // Limbs write their points anew each time, often the same ones, so what counts is what they hold.
    const sum = old?.version === version ? old.sum : version || old ? sumOf(array) : 0;
    if (old ? old.sum !== sum : was?.geometry === geometry) changed = true;
    if (name === 'position' && old && old.version !== version) geometry.computeBoundingBox();
    data.set(name, { version, sum });
  }
  const own = Object.entries((material as THREE.RawShaderMaterial).uniforms).filter(([name]) => !(name in frameUniforms) && !SET_WHILE_DRAWING.has(name));
  const look = JSON.stringify([(material as Surface | Ink).line, (material as THREE.Material).side, geometry.drawRange, own.map(([, u]) => u.value as unknown)]);
  if (was && was.look !== look) changed = true;
  return { changed, state: { matrix, geometry, data, look } };
}
const SET_WHILE_DRAWING = new Set(['uRow', 'uRegion', 'uReceives']);

function sumOf(array: ArrayLike<number> & { buffer?: ArrayBufferLike; byteOffset?: number; byteLength?: number }): number {
  const { buffer, byteOffset = 0, byteLength = 0 } = array;
  if (!buffer || byteOffset % 4) return Math.random(); // never the same, so always drawn again
  const words = new Int32Array(buffer, byteOffset, byteLength >> 2);
  let sum = 17;
  for (let i = 0; i < words.length; i++) sum = Math.imul(sum ^ words[i]!, 0x01000193) + i | 0;
  return sum;
}

/** The corners of a shape's box, as the camera sees them. */
function cornersOf(geometry: THREE.BufferGeometry, matrixWorld: THREE.Matrix4, camera: THREE.Camera): THREE.Vector3[] {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  if (!geometry.getAttribute('position')?.count || max.x < min.x) return [];
  const m = camera.matrixWorldInverse.clone().multiply(matrixWorld);
  return Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(m));
}

function around(corners: THREE.Vector3[], camera: THREE.PerspectiveCamera, width: number, height: number): Box {
  let l = Infinity, b = Infinity, r = -Infinity, t = -Infinity;
  for (const c of corners) {
    if (c.z > -camera.near) return [0, 0, width, height]; // beside or behind the camera
    const p = c.clone().applyMatrix4(camera.projectionMatrix), x = ((p.x + 1) * width) / 2, y = ((p.y + 1) * height) / 2;
    l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); t = Math.max(t, y);
  }
  // One pixel for the sub-pixel shifts and one for pen strokes, which are a pixel wide.
  return [Math.max(0, l - 2), Math.max(0, b - 2), Math.min(width, r + 2), Math.min(height, t + 2)];
}
