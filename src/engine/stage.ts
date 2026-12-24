import * as THREE from 'three';
import { ellipse } from '../shapes/solids.ts';
import { reach, type Reacher } from './reach.ts';
import type { PoseSource } from './define.ts';
import { pick, registry } from './registry.ts';
import type { Stage } from './renderer.ts';
import { VIEWS, type SceneSpec } from './scene.ts';
import { markObject, surface } from './surface.ts';
import type { Character, FaceState, Pose, Side, ViewAngles } from './types.ts';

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
  markObject(character.root, spec.mascot);

  const poseAt = resolvePose(spec, def.poses);
  const face = resolveFace(spec, def.faces);
  const holder = new THREE.Group();
  holder.add(character.root);
  holder.position.set(...spec.position);
  holder.rotation.y = (spec.turn * Math.PI) / 180;

  const scene = new THREE.Scene();
  scene.add(holder);

  let camera: THREE.PerspectiveCamera | undefined;
  const headTurn = spec.headTurn ?? (typeof spec.camera.angle === 'string' ? VIEWS[spec.camera.angle].headTurn : 0);

  const setTime = (t: number): void => {
    const pose = poseAt(t);
    const [hx, hy, hz] = pose.joints.head ?? [0, 0, 0];
    pose.joints = { ...pose.joints, head: [hx, hy + headTurn, hz] };
    character.root.position.set(0, 0, 0);
    character.setPose(pose);
    character.setFace(face);
    for (const side of ['L', 'R'] as Side[]) character.setHand(side, spec.hands[side] ?? pose.hands?.[side] ?? 'relaxed');
    character.root.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    eachPoint(character.root, held, (p) => box.expandByPoint(p));
    if (pose.ground ?? true) character.root.position.y = spec.position[1] - box.min.y;

    const targets = Object.entries(spec.reach) as [Reacher, [number, number, number]][];
    if (targets.length) {
      for (const [who, target] of targets) {
        const { joints, missing } = reach(character, who, new THREE.Vector3(...target));
        pose.joints = { ...pose.joints, ...joints };
        if (missing > 0.02 && !warned.has(who)) console.warn(`${who} is ${Math.round(missing * 100)} cm short of its target; move the target closer or bend the body`);
        if (missing > 0.02) warned.add(who);
      }
      character.setPose(pose);
    }
    if (camera && character.setView) character.setView(viewFrom(camera, character));
    if (shadow) {
      const low = new THREE.Box3(); // only what is near the floor
      eachPoint(character.root, held, (p) => { if (p.y < box.min.y + 0.25) low.expandByPoint(p); });
      const middle = low.getCenter(new THREE.Vector3()), size = low.getSize(new THREE.Vector3());
      shadow.position.set(middle.x, spec.position[1] + 0.002, middle.z);
      shadow.scale.set(size.x / 2 + 0.14, 1, size.z / 2 + 0.1);
    }
  };

  const held = new Set<THREE.Object3D>();
  const warned = new Set<string>();
  let shadow: THREE.Object3D | undefined;
  const loose: THREE.Object3D[] = [];
  spec.props.forEach((p, i) => {
    const prop = pick('prop', registry.props, p.id).create();
    // The wrapper carries the placing, so a prop may move its own root freely.
    const place = new THREE.Group();
    markObject(place, `${p.id} ${i + 1}`);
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
    markObject(place, backdrop.id, true);
    // The set always stands behind the mascot as the camera sees it, whatever the angle.
    place.position.set(...spec.position);
    place.rotation.y = cameraYaw(spec);
    scene.add(place);
    background = spec.background ?? backdrop.background ?? background;
    if (backdrop.groundShadow) scene.add(shadow = groundShadow(backdrop.groundShadow));
  }

  // The camera is set once, from the first moment, so it stays still while the mascot moves.
  setTime(0);
  scene.updateMatrixWorld(true);
  const { camera: aimed, focus } = aimCamera(spec, character, loose);
  camera = aimed;
  setTime(spec.t);

  return {
    scene, camera, focus, character, background, width: spec.size[0], height: spec.size[1], lineScale: spec.lines, setTime,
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
  const at = (source: PoseSource, t: number): Pose => ({ ...(typeof source === 'function' ? source(t) : source) });
  const { pose } = spec;
  if (typeof pose === 'string') { const source = named(pose); return (t) => at(source, t); }
  const base: PoseSource = pose.name === undefined ? { joints: {} } : named(pose.name);
  return (t) => {
    const b = at(base, t);
    return {
      ...b, joints: { ...b.joints, ...pose.joints },
      handTwist: { ...b.handTwist, ...pose.handTwist }, forearmStretch: { ...b.forearmStretch, ...pose.forearmStretch },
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
    browL: { ...base.browL, ...face.browL }, browR: { ...base.browR, ...face.browR },
    lidL: face.lidL ?? base.lidL, lidR: face.lidR ?? base.lidR,
    gaze: face.gaze ?? base.gaze, mouth: { ...base.mouth, ...face.mouth },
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

function cameraYaw({ camera: { angle }, turn }: SceneSpec): number {
  return (((typeof angle === 'number' ? angle : VIEWS[angle].yaw) + turn) * Math.PI) / 180;
}

function viewFrom(camera: THREE.Camera, character: Character): ViewAngles {
  character.root.updateWorldMatrix(true, true);
  const seenBy = (joint: THREE.Object3D) => joint.worldToLocal(camera.position.clone());
  const body = seenBy(character.root), head = seenBy(character.joints.head);
  const degrees = 180 / Math.PI;
  return {
    body: Math.atan2(body.x, body.z) * degrees, head: Math.atan2(head.x, head.z) * degrees,
    pitch: Math.atan2(head.y, Math.hypot(head.x, head.z)) * degrees,
  };
}

/** `focus` is the distance to the mascot, which sets the scale of the lines. */
function aimCamera(spec: SceneSpec, character: Character, loose: THREE.Object3D[]): { camera: THREE.PerspectiveCamera; focus: number } {
  const { framing, pitch, zoom, shift, lens } = spec.camera;
  const [width, height] = spec.size;
  const yaw = cameraYaw(spec);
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
  } else if (framing === 'handL' || framing === 'handR') {
    eachPoint(character.joints[framing === 'handL' ? 'wristL' : 'wristR'], none, include);
    margin = 1.7;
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
  camera.updateMatrixWorld(true);
  return { camera, focus: distance };
}

/** A flat oval of radius 1; `setTime` stretches it to the feet, or to hands and knees. */
function groundShadow(color: string): THREE.Object3D {
  const g = new THREE.ShapeGeometry(ellipse(1), 64).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, surface({ color, shadowAt: -1, outline: 'none', layer: 1 }));
  markObject(mesh, 'ground shadow', true);
  return mesh;
}
