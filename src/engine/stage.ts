import * as THREE from 'three';
import { ellipse } from '../shapes/solids.ts';
import { overrideJoints } from './pose.ts';
import type { PoseSource } from './define.ts';
import { pick, registry } from './registry.ts';
import type { Stage } from './renderer.ts';
import { ANGLES, type SceneSpec } from './scene.ts';
import { markObject, surface } from './surface.ts';
import type { Character, FaceState, Pose, Side } from './types.ts';

export interface BuiltStage extends Stage {
  character: Character;
  /** Moves everything to time `t`. The result depends on the scene and `t`, never on earlier calls. */
  setTime(t: number): void;
  dispose(): void;
}

/** Turns a checked scene into something the renderer can draw. */
export function buildStage(spec: SceneSpec): BuiltStage {
  const def = pick('mascot', registry.characters, spec.mascot);
  const character = def.create();
  markObject(character.root, spec.mascot, 3);

  const poseAt = resolvePose(spec, def.poses);
  const face = resolveFace(spec, def.faces);
  const holder = new THREE.Group();
  holder.add(character.root);
  holder.position.set(...spec.position);
  holder.rotation.y = (spec.turn * Math.PI) / 180;

  const scene = new THREE.Scene();
  scene.add(holder);

  const setTime = (t: number): void => {
    const pose = poseAt(t);
    character.root.position.set(0, 0, 0);
    character.setPose(pose);
    character.setFace(face);
    for (const side of ['L', 'R'] as Side[]) character.setHand(side, spec.hands[side] ?? pose.hands?.[side] ?? 'relaxed');
    if (pose.ground ?? true) {
      character.root.updateWorldMatrix(true, true);
      character.root.position.y = spec.position[1] - lowest(character.root, held);
    }
  };

  const held = new Set<THREE.Object3D>();
  const loose: THREE.Object3D[] = [];
  spec.props.forEach((p, i) => {
    const prop = pick('prop', registry.props, p.id).create();
    // The wrapper carries the placing, so a prop may move its own root freely.
    const place = new THREE.Group();
    markObject(place, `${p.id} ${i + 1}`, 2);
    place.position.set(...(p.position ?? [0, 0, 0]));
    place.rotation.set(...((p.rotation ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180) as [number, number, number]));
    place.scale.setScalar(p.scale ?? 1);
    place.add(prop.root);
    if (p.hand) {
      if (!prop.grip) throw new Error(`Prop "${p.id}" has no grip, so it cannot be held. Give it a position instead of "hand"`);
      prop.root.updateMatrixWorld(true);
      const inner = place.matrixWorld.clone().identity();
      for (let n: THREE.Object3D | null = prop.grip; n && n !== place; n = n.parent) { n.updateMatrix(); inner.premultiply(n.matrix); }
      const seat = new THREE.Group();
      seat.applyMatrix4(inner.invert());
      place.add(seat);
      seat.add(prop.root);
      character.grips[p.hand].add(place);
      held.add(place);
    } else {
      scene.add(place);
      loose.push(place);
    }
  });

  let background = spec.background ?? '#ffffff';
  if (spec.backdrop) {
    const backdrop = pick('backdrop', registry.backdrops, spec.backdrop);
    const place = backdrop.create();
    markObject(place, backdrop.id, 1);
    scene.add(place);
    background = spec.background ?? backdrop.background ?? background;
    if (backdrop.groundShadow) scene.add(groundShadow(backdrop.groundShadow, spec.position));
  }

  // The camera is set once, from the first moment, so it stays still while the mascot moves.
  setTime(0);
  scene.updateMatrixWorld(true);
  const camera = aimCamera(spec, character, loose);
  setTime(spec.t);

  return {
    scene, camera, character, background, width: spec.size[0], height: spec.size[1], lineScale: spec.lines, setTime,
    dispose() {
      scene.traverse((n) => {
        const mesh = n as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
    },
  };
}

export function resolvePose(spec: SceneSpec, own: Record<string, PoseSource> = {}): (t: number) => Pose {
  const named = (name: string): PoseSource => own[name] ?? pick('pose', withOwn(registry.poses, own), name).pose;
  const at = (source: PoseSource, t: number) => (typeof source === 'function' ? source(t) : source);
  const { pose } = spec;
  if (typeof pose === 'string') { const source = named(pose); return (t) => at(source, t); }
  const base: PoseSource = pose.name === undefined ? { joints: {} } : named(pose.name);
  return (t) => {
    const b = at(base, t);
    return {
      ...b, joints: overrideJoints(b.joints, pose.joints ?? {}),
      ...(pose.offset ? { offset: pose.offset } : {}), ...(pose.ground === undefined ? {} : { ground: pose.ground }),
    };
  };
}

export function resolveFace(spec: SceneSpec, own: Record<string, FaceState> = {}): FaceState {
  const named = (name: string): FaceState => own[name] ?? pick('face', withOwn(registry.faces, own), name).face;
  const { face } = spec;
  if (typeof face === 'string') return named(face);
  const base = named(face.name ?? 'neutral');
  return {
    brows: { L: { ...base.brows.L, ...face.brows?.L }, R: { ...base.brows.R, ...face.brows?.R } },
    eyes: face.eyes ?? base.eyes, gaze: face.gaze ?? base.gaze,
    lids: { ...base.lids, ...face.lids }, mouth: face.mouth ?? base.mouth,
  };
}

/** Adds a mascot's own names to the list used in "Available: ..." messages. */
const withOwn = <T>(shared: ReadonlyMap<string, T>, own: Record<string, unknown>): Map<string, T> =>
  new Map([...shared, ...Object.keys(own).map((k) => [k, undefined as T] as const)]);

function eachPoint(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>, visit: (p: THREE.Vector3) => void): void {
  const p = new THREE.Vector3();
  const walk = (n: THREE.Object3D): void => {
    if (!n.visible || skip.has(n)) return;
    const position = (n as THREE.Mesh).isMesh ? (n as THREE.Mesh).geometry.getAttribute('position') : undefined;
    if (position) for (let i = 0; i < position.count; i++) visit(p.fromBufferAttribute(position, i).applyMatrix4(n.matrixWorld));
    n.children.forEach(walk);
  };
  walk(root);
}

function lowest(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>): number {
  let y = Infinity;
  eachPoint(root, skip, (p) => { y = Math.min(y, p.y); });
  return Number.isFinite(y) ? y : 0;
}

function aimCamera(spec: SceneSpec, character: Character, loose: THREE.Object3D[]): THREE.PerspectiveCamera {
  const { angle, framing, pitch, zoom, shift, lens } = spec.camera;
  const [width, height] = spec.size;
  const yaw = ((typeof angle === 'number' ? angle : ANGLES[angle]) + spec.turn) * Math.PI / 180;
  const tilt = (pitch * Math.PI) / 180;
  const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = back.clone().cross(right);

  const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = min.clone().negate();
  const include = (p: THREE.Vector3): void => {
    const v = new THREE.Vector3(p.dot(right), p.dot(up), p.dot(back));
    min.min(v);
    max.max(v);
  };
  const jointAt = (name: keyof Character['joints']) => character.joints[name].getWorldPosition(new THREE.Vector3());
  let margin = 1.09;
  const none = new Set<THREE.Object3D>();
  if (framing === 'full' || framing === 'all') {
    eachPoint(character.root, none, include);
    if (framing === 'all') loose.forEach((o) => eachPoint(o, none, include));
  } else {
    eachPoint(character.joints.head, none, include);
    if (framing === 'waist') {
      for (const j of ['hips', 'shoulderL', 'shoulderR'] as const) include(jointAt(j));
      margin = 1.12;
    } else {
      include(jointAt('neck'));
      margin = 1.35;
    }
  }
  const half = Math.tan((lens * Math.PI) / 360);
  const spanY = (max.y - min.y) / 2, spanX = (max.x - min.x) / 2;
  const distance = Math.max(spanY, spanX * height / width) * margin / half / zoom + (max.z - min.z) / 4;

  const view = 2 * distance * half; // height of the picture in metres at the mascot
  const target = new THREE.Vector3()
    .addScaledVector(right, (min.x + max.x) / 2 - shift[0] * view * width / height)
    .addScaledVector(up, (min.y + max.y) / 2 - shift[1] * view)
    .addScaledVector(back, (min.z + max.z) / 2);
  const camera = new THREE.PerspectiveCamera(lens, width / height, Math.max(0.05, distance * 0.1), distance + 40);
  camera.position.copy(target).addScaledVector(back, distance);
  camera.up.copy(up);
  camera.lookAt(target);
  return camera;
}

function groundShadow(color: string, [x, y, z]: readonly [number, number, number]): THREE.Object3D {
  const g = new THREE.ShapeGeometry(ellipse(0.42, 0.26), 48);
  g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, surface({ color, shadowAt: -1, outline: 'none', layer: 1 }));
  mesh.position.set(x, y + 0.002, z);
  markObject(mesh, 'ground shadow', 1);
  return mesh;
}
