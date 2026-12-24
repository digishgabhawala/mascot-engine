import * as THREE from 'three';

/** One joint that pulls on a garment. */
export interface Hinge {
  joint: THREE.Object3D;
  /** The joint's rest place, in the space of the geometry. */
  pivot: THREE.Vector3;
  /** Share of the joint's turn that a point (at rest) takes, 0 to 1. */
  weight: (at: THREE.Vector3) => number;
  /** The joint rotation the garment was modelled in, when that is not the rest pose. */
  modelled?: THREE.Quaternion;
}

interface Part {
  geometry: THREE.BufferGeometry; position: THREE.BufferAttribute; normal: THREE.BufferAttribute;
  /** One entry, or several to blend between. */
  keys: { rest: ArrayLike<number>; restNormal: ArrayLike<number>; weights: Float32Array[] }[];
  /** 0 = first key, 1 = last. At 0 a part with several keys is hidden. */
  amount: () => number;
  mesh: THREE.Object3D;
}

/**
 * Cloth in one piece that bends with the skeleton, so a shoulder runs into its sleeve without a seam.
 * Each point turns about each joint by a share of the joint's turn and keeps its distance to it, so
 * nothing pinches. Hinges are listed from the far end of a limb towards the body.
 */
export class Garment {
  private readonly parts: Part[] = [];
  private readonly host: THREE.Object3D;
  private readonly hinges: readonly Hinge[];
  /** Where each joint sits at rest, so that a shoulder may also move, not only turn. */
  private readonly places: readonly THREE.Vector3[];

  /** Make it before the first pose, while the joints are at rest. */
  constructor(host: THREE.Object3D, hinges: readonly Hinge[]) {
    this.host = host;
    this.hinges = hinges;
    this.places = hinges.map((h) => h.joint.position.clone());
  }

  /** Adds the cloth itself, or a drawing that lies on it. */
  add<T extends THREE.Mesh | THREE.LineSegments>(part: T): T {
    return this.addFold(part, [part.geometry], () => 1);
  }

  /** A fold that comes and goes with the pose: `keys` are the same mesh at growing size, `amount` says how far along they are. */
  addFold<T extends THREE.Mesh | THREE.LineSegments>(part: T, keys: readonly THREE.BufferGeometry[], amount: () => number): T {
    part.frustumCulled = false;
    this.host.add(part);
    const { geometry } = part, p = new THREE.Vector3();
    this.parts.push({
      geometry, amount, mesh: part, position: geometry.getAttribute('position') as THREE.BufferAttribute, normal: geometry.getAttribute('normal') as THREE.BufferAttribute,
      keys: keys.map((key) => {
        const position = key.getAttribute('position') as THREE.BufferAttribute;
        return {
          rest: Float32Array.from(position.array), restNormal: Float32Array.from(key.getAttribute('normal').array),
          weights: this.hinges.map((h) => Float32Array.from({ length: position.count }, (_, i) => h.weight(p.fromBufferAttribute(position, i)))),
        };
      }),
    });
    return part;
  }

  update(): void {
    const none = new THREE.Quaternion(), q = new THREE.Quaternion(), p = new THREE.Vector3(), n = new THREE.Vector3();
    const moves = this.hinges.map(({ joint, modelled, pivot }, h) => {
      const turn = modelled ? joint.quaternion.clone().multiply(modelled.clone().invert()) : joint.quaternion.clone();
      if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
      return { turn, pivot, shift: joint.position.clone().sub(this.places[h]!) };
    });
    const other = new THREE.Vector3();
    for (const { position, normal, keys, amount, mesh, geometry } of this.parts) {
      const at = Math.max(0, Math.min(1, amount())) * (keys.length - 1), first = Math.min(keys.length - 2, Math.floor(at)), between = at - first;
      const a = keys[Math.max(0, first)]!, b = keys[first + 1]!;
      mesh.visible = keys.length === 1 || at > 0.02;
      if (!mesh.visible) continue;
      for (let i = 0; i < position.count; i++) {
        p.fromArray(a.rest, i * 3);
        n.fromArray(a.restNormal, i * 3);
        if (a !== b) { p.lerp(other.fromArray(b.rest, i * 3), between); n.lerp(other.fromArray(b.restNormal, i * 3), between).normalize(); }
        moves.forEach(({ turn, pivot, shift }, h) => {
          const w = a === b ? a.weights[h]![i]! : a.weights[h]![i]! * (1 - between) + b.weights[h]![i]! * between;
          if (w <= 0) return;
          if (w >= 1) q.copy(turn); else q.slerpQuaternions(none, turn, w);
          p.sub(pivot).applyQuaternion(q).add(pivot).addScaledVector(shift, w);
          n.applyQuaternion(q);
        });
        position.setXYZ(i, p.x, p.y, p.z);
        normal.setXYZ(i, n.x, n.y, n.z);
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
      geometry.boundingBox = null;
      geometry.boundingSphere = null;
    }
  }
}
