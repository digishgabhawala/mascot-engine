import * as THREE from 'three';
import { ellipse } from '../shapes/solids.ts';
import { handsIn, meeterAt, slide, spotOn, type Meeter } from './meet.ts';
import { fasten, limbOf, reach, turnInWorld, type Reacher } from './reach.ts';
import type { Contact, PoseSource, Prop, View } from './define.ts';
import { pick, registry } from './registry.ts';
import type { Stage } from './renderer.ts';
import { Contacts, type Touch } from './contact.ts';
import type { Moment } from './moment.ts';
import { planMotion, type MovingProp, type Now } from './motion.ts';
import { applyPose } from './pose.ts';
import { VIEWS, parseOptions, type MotionSpec, type SceneSpec } from './scene.ts';
import { markObject, surface } from './surface.ts';
import type { Character, FaceState, Pose, Side, ViewAngles } from './types.ts';

export interface BuiltStage extends Stage {
  character: Character;
  /** The props in the order of the scene file, each with the group that carries its placing. */
  props: readonly { name: string; prop: Prop; place: THREE.Object3D }[];
  /** Moves everything to time `t`. The result depends on the scene and `t`, never on earlier calls. */
  setTime(t: number): void;
  /** For a scene with `motion`. */
  moving?: {
    duration: number; loop: boolean;
    contacts: Contacts;
    /** What was worked out for the present moment. */
    now(): Now;
  };
  dispose(): void;
}

/** From the hips to what somebody sits on. */
const HAUNCH = 0.11;
/** Half a forearm with its sleeve. */
const FOREARM = 0.045;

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

  const turned = (pose: Pose): Pose => { const [x, y, z] = pose.joints.head ?? [0, 0, 0]; return { ...pose, joints: { ...pose.joints, head: [x, y + headTurn, z] } }; };
  /** Lowest point of the figure as it is now, without what it holds. */
  const lowest = (): number => { let low = Infinity; eachPoint(character.root, held, (p) => { low = Math.min(low, p.y); }); return low; };
  const layShadow = (floor: number): void => {
    if (!shadow) return;
    const low = new THREE.Box3(); // only what is near the floor
    eachPoint(character.root, held, (p) => { if (p.y < floor + 0.25) low.expandByPoint(p); });
    const middle = low.getCenter(new THREE.Vector3()), size = low.getSize(new THREE.Vector3());
    shadow.position.set(middle.x, spec.position[1] + 0.002, middle.z);
    shadow.scale.set(size.x / 2 + 0.14, 1, size.z / 2 + 0.1);
  };

  /** Poses are written for somebody of scale 1: where a point of a shorter or taller one would be then, both standing on the same spot. */
  const asWritten = (p: THREE.Vector3): THREE.Vector3 => {
    const { root } = character, from = root.getWorldPosition(new THREE.Vector3()), size = root.scale.y;
    return p.sub(from).divideScalar(size).add(from.setY(spec.position[1] + root.position.y / size));
  };
  /** How much higher they must go to sit as high as the chair is, which is made for scale 1 too. Matrices must be up to date. */
  const ontoSeat = (): number => {
    const { root, joints } = character, hips = joints.hips.getWorldPosition(new THREE.Vector3());
    return root.scale.y === 1 || !seated ? 0 : asWritten(hips.clone()).y - HAUNCH * (1 - root.scale.y) - hips.y;
  };
  /** Is there something to lean on right under this place? */
  const restsAt = (p: THREE.Vector3): boolean => {
    const ray = new THREE.Raycaster(p.clone().setY(p.y + 0.01), new THREE.Vector3(0, -1, 0), 0, 0.10), solid: THREE.Object3D[] = [];
    for (const o of loose) o.traverseVisible((n) => { if ((n as THREE.Mesh).isMesh) solid.push(n); });
    return ray.intersectObjects(solid, false).length > 0;
  };
  /** Furniture is as high for everybody: a shorter or taller one sits on it, puts the feet on the floor and the hands on what they touch. */
  const fitIn = (pose: Pose): void => {
    const { root, joints } = character;
    if (root.scale.y === 1) return;
    scene.updateMatrixWorld(true);
    const goals = (['footL', 'footR', 'handL', 'handR'] as const).flatMap((who) => {
      const { arm, side, names } = limbOf(who), end = joints[names[2]], at = end.getWorldPosition(new THREE.Vector3());
      if (arm) {
        if (spec.reach[who] || !(busy.has(side) || restsAt(asWritten(character.grips[side].getWorldPosition(new THREE.Vector3()))))) return [];
        asWritten(at);
      } else {
        let low = Infinity;
        eachPoint(end, held, (p) => { low = Math.min(low, p.y); });
        if (!seated || low > spec.position[1] + 0.02) return [];
      }
      return [{ who, arm, side, end, at, goal: new THREE.Matrix4().compose(at, end.getWorldQuaternion(new THREE.Quaternion()), new THREE.Vector3(1, 1, 1)) }];
    });
    root.position.y += ontoSeat();
    // A shoulder goes along with its arm, so this takes a few steps.
    for (let round = 0; round < 4; round++) {
      root.updateWorldMatrix(true, true);
      const off = goals.filter(({ end, at }) => end.getWorldPosition(new THREE.Vector3()).distanceTo(at) > 0.001);
      if (!off.length) break;
      for (const { who, arm, side, goal } of off) pose.joints = { ...pose.joints, ...fasten(joints, who, goal, arm ? pose.handTwist?.[side] : 0).joints };
      character.setPose(pose);
    }
  };

  /** At a table that is high for them, shorter people hold their elbows out, so that the forearms lie on it and not in it. */
  const liftElbows = (pose: Pose): void => {
    const { root, joints } = character, tops = named.filter((n) => n.prop.top !== undefined && !n.heldBy).map((n) => n.prop.root), down = new THREE.Vector3(0, -1, 0);
    if (root.scale.y >= 1 || !tops.length) return;
    for (const side of ['L', 'R'] as const) for (let round = 0; round < 4; round++) {
      const who = `hand${side}` as const, [shoulder, elbow, wrist] = limbOf(who).names.map((n) => joints[n]) as [THREE.Object3D, THREE.Object3D, THREE.Object3D];
      root.updateWorldMatrix(true, true);
      const [a, b, c] = [shoulder, elbow, wrist].map((o) => o.getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const high = Math.max(...[0, 0.25, 0.5, 0.75].map((k) => {
        const at = b.clone().lerp(c, k), top = new THREE.Raycaster(at.clone().setY(at.y + 0.3), down, 0, 0.35).intersectObjects(tops, true).find((h) => (h.object as THREE.Mesh).isMesh);
        return top ? c.y + (top.point.y + FOREARM - c.y) / (1 - k) : -Infinity;
      }));
      if (high < b.y + 0.002) break;
      // Round the line from shoulder to hand, which leaves both where they are.
      const line = c.clone().sub(a).normalize(), foot = a.clone().addScaledVector(line, b.clone().sub(a).dot(line)), out = b.clone().sub(foot);
      const up = new THREE.Vector3(0, 1, 0).addScaledVector(line, -line.y), most = out.length() * up.length();
      const wanted = Math.acos(Math.max(-1, Math.min(1, (high - foot.y) / most))), now = Math.acos(Math.max(-1, Math.min(1, (b.y - foot.y) / most)));
      const goal = new THREE.Matrix4().compose(c, wrist.getWorldQuaternion(new THREE.Quaternion()), new THREE.Vector3(1, 1, 1));
      turnInWorld(shoulder, new THREE.Quaternion().setFromAxisAngle(line, (now - wanted) * Math.sign(out.cross(up).dot(line) || 1)));
      pose.joints = { ...pose.joints, ...fasten(joints, who, goal, pose.handTwist?.[side]).joints };
      character.setPose(pose);
    }
  };

  /** The still scene at time `t`. Returns the pose with hands and feet where `reach` and `meet` put them. */
  const setStill = (t: number): Pose => {
    const pose = turned(poseAt(t));
    character.root.position.set(0, 0, 0);
    character.setPose(pose);
    character.setFace(face);
    for (const side of ['L', 'R'] as Side[]) character.setHand(side, spec.hands[side] ?? pose.hands?.[side] ?? 'relaxed');
    character.root.updateWorldMatrix(true, true);
    const low = lowest();
    if (pose.ground ?? true) character.root.position.y = spec.position[1] - low;
    fitIn(pose);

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
    for (const { who, contact, spot, id } of meets) {
      if (who === 'seat') continue;
      // A fingertip moves a little when the arm turns, so go there in a few steps.
      for (let round = 0; round < 4; round++) {
        character.root.updateWorldMatrix(true, true);
        const from = meeterAt(character, who), goal = spotOn(contact, from, spot);
        if (from.distanceTo(goal) < 0.002) break;
        const side = who.endsWith('L') ? 'L' : 'R';
        const { joints, missing } = reach(character, `hand${side}`, character.grips[side].getWorldPosition(new THREE.Vector3()).add(goal).sub(from));
        pose.joints = { ...pose.joints, ...joints };
        character.setPose(pose);
        if (missing > 0.02 && !settling && !warned.has(who + id)) { console.warn(`${who} is ${Math.round(missing * 100)} cm short of "${id}"`); warned.add(who + id); }
      }
    }
    liftElbows(pose);
    character.root.updateWorldMatrix(true, true);
    for (const { prop, place } of bending) { place.updateWorldMatrix(true, false); prop.follow!(handsIn(character, place)); }
    if (camera && character.setView) character.setView(viewFrom(camera, character));
    layShadow(low);
    return pose;
  };

  const held = new Set<THREE.Object3D>();
  /** Hands that a prop is brought to. */
  const busy = new Set<Side>();
  const seated = spec.props.some((p) => p.meet && (typeof p.meet === 'string' ? p.meet : p.meet.to) === 'seat');
  const warned = new Set<string>();
  let settling = false;
  let shadow: THREE.Object3D | undefined;
  const loose: THREE.Object3D[] = [];
  const meets: { who: Meeter; contact: Contact; spot: readonly [number, number]; id: string; place: THREE.Object3D; entry: MovingProp }[] = [];
  const bending: { prop: Prop; place: THREE.Object3D }[] = [];
  const named: (MovingProp & { prop: Prop; shown: string; place: THREE.Object3D })[] = [];
  const standing = new Map<string, THREE.Object3D>();
  spec.props.forEach((p, i) => {
    const def = pick('prop', registry.props, p.id);
    const options = parseOptions(def.options, p.options, `props[${i}].options`), prop = def.create(options, p.seed ?? spec.seed);
    const same = spec.props.slice(0, i).filter((q) => q.id === p.id).length;
    // The wrapper carries the placing, so a prop may move its own root freely.
    const place = new THREE.Group();
    const entry: (typeof named)[number] = {
      place, name: same ? `${p.id} ${same + 1}` : p.id, options, moving: prop.change ? def.moving ?? [] : [], prop, shown: JSON.stringify(options), follows: !!prop.follow,
      ...(p.hand ? { heldBy: p.hand, drink: !!prop.contacts?.rim } : {}),
    };
    named.push(entry);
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
      // What is held stands on nothing.
      prop.root.traverse((n) => { if (n.userData.footShadow) n.visible = false; });
      character.grips[p.hand].add(place);
      held.add(place);
    } else {
      const under = p.on === undefined ? scene : standing.get(p.on);
      if (!under) throw new Error(`props[${i}].on: no earlier prop "${p.on}" with a top to stand on. Available: ${[...standing.keys()].join(', ') || 'none'}`);
      under.add(place);
      loose.push(place);
    }
    if (prop.top !== undefined) {
      const top = new THREE.Group();
      top.position.y = prop.top;
      place.add(top);
      for (const name of [p.id, entry.name]) if (!standing.has(name)) standing.set(name, top);
    }
    if (p.meet) {
      const { to, at, spot = [0, 0] } = typeof p.meet === 'string' ? { to: p.meet } : p.meet;
      const names = Object.keys(prop.contacts ?? {});
      const contact = prop.contacts?.[at ?? names[0] ?? ''];
      if (!contact) throw new Error(`Prop "${p.id}" has no contact${at ? ` "${at}"` : ''}. Available: ${names.join(', ') || 'none'}`);
      meets.push({ who: to, contact, spot, id: p.id, place, entry });
      if (to !== 'seat') busy.add(entry.touchedBy = to.endsWith('L') ? 'L' : 'R');
    }
    if (prop.follow) bending.push({ prop, place });
  });

  // Props come to the hands as they are at the first moment, and then stay where they are. A hand that
  // must go lower than in the pose may not get as far out, so the prop then comes closer.
  const waiting = meets.splice(0);
  settling = waiting.length > 0;
  for (let round = 0; settling && round < 6; round++) {
    setStill(0);
    scene.updateMatrixWorld(true);
    let off = 0;
    for (const m of waiting) {
      const target = meeterAt(character, m.who), spot = spotOn(m.contact, target, m.spot);
      off = Math.max(off, Math.hypot(target.x - spot.x, target.z - spot.z));
      slide(m.place, spot, target);
    }
    if (round === 0) meets.push(...waiting);
    else if (off < 0.002) break;
  }
  settling = false;
  setStill(0);
  scene.updateMatrixWorld(true);
  // The camera is set once, from the first moment, so it stays still while the mascot moves.
  const aim = aimCamera(spec, character, loose), aimed = aim.camera;

  let background = spec.background ?? '#ffffff';
  if (spec.backdrop) {
    const { id, options = {}, seed = spec.seed } = typeof spec.backdrop === 'string' ? { id: spec.backdrop } : spec.backdrop;
    const def = pick('backdrop', registry.backdrops, id);
    const place = new THREE.Group();
    markObject(place, id, true);
    // The set always stands behind the mascot as the camera sees it, whatever the angle.
    place.position.set(...spec.position);
    place.rotation.y = cameraYaw(spec);
    scene.add(place);
    place.updateMatrixWorld(true);
    const made = def.create(parseOptions(def.options, options, 'backdrop.options'), { seed, view: viewOf(aimed, place, character) });
    const { root, background: own = def.background, groundShadow: oval = def.groundShadow } = made instanceof THREE.Object3D ? { root: made } : made;
    place.add(root);
    background = spec.background ?? own ?? background;
    if (oval) scene.add(shadow = groundShadow(oval));
  }
  camera = aimed;
  const stage: BuiltStage = {
    scene, camera, focus: aim.focus, character, props: named, background, width: spec.size[0], height: spec.size[1], lineScale: spec.lines, setTime: setStill,
    dispose() {
      scene.traverse((n) => {
        const mesh = n as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
    },
  };
  if (spec.motion) setMotion(spec.motion);
  stage.setTime(spec.t);
  return stage;

  /** Everything that moves starts from the still scene, so a scene looks the same with and without `motion` until something happens. */
  function setMotion(motion: MotionSpec): void {
    const still = setStill(0), own = spec.pose, name = typeof own === 'string' ? own : own.name;
    scene.updateMatrixWorld(true);
    const self = name !== undefined && typeof (def.poses?.[name] ?? registry.poses.get(name)?.pose) === 'function';
    const ground = character.root.position.y, view = viewFrom(aimed, character);
    const touching: Partial<Record<Reacher, Touch>> = {};
    for (const side of ['L', 'R'] as const) {
      const who = `hand${side}` as const, grip = character.grips[side].getWorldPosition(new THREE.Vector3());
      let low = new THREE.Vector3(0, Infinity, 0);
      eachPoint(character.joints[`wrist${side}`], held, (p) => { if (p.y < low.y) low = p.clone(); });
      if (spec.reach[who]) touching[who] = { spot: grip };
      else if (low.y < spec.position[1] + 0.03) touching[who] = { spot: low };
    }
    for (const { who, contact, entry } of meets) {
      if (who === 'seat') continue;
      const spot = meeterAt(character, who), { x, y } = contact.at.worldToLocal(spot.clone());
      touching[who.endsWith('L') ? 'handL' : 'handR'] = { surface: contact.at, spot };
      entry.at = [x, y];
    }
    const rims = Object.fromEntries(named.flatMap(({ heldBy, prop }) => {
      const rim = prop.contacts?.rim;
      return heldBy && rim ? [[`hand${heldBy}`, { at: rim.at, radius: rim.area?.[0] ?? 0 }]] : [];
    }));
    const contacts = new Contacts(character, holder, touching, rims);
    const find = <T>(from: (name: string) => T | undefined) => (...names: string[]): T | undefined => { for (const n of names) { const found = from(n); if (found) return found; } return undefined; };
    const at0 = (source: PoseSource | undefined): Pose | undefined => (typeof source === 'function' ? source(0) : source);
    const groundOf = (pose: Pose): number => {
      if (pose === still) return ground;
      character.root.position.set(0, 0, 0);
      character.setPose(pose);
      character.root.updateWorldMatrix(true, true);
      return pose.ground ?? true ? spec.position[1] - lowest() + ontoSeat() : 0;
    };
    const plan = planMotion({
      spec, motion, still, face, groundOf, ...(self ? { poseAt: (t: number) => turned(poseAt(t)) } : {}),
      resolvePose: (pose) => turned(resolvePose({ ...spec, pose }, def.poses)(0)), resolveFace: (f) => resolveFace({ ...spec, face: f }, def.faces),
      feet: contacts.stance(),
      findPose: find((n) => at0(def.poses?.[n] ?? registry.poses.get(n)?.pose)), findFace: find((n) => def.faces?.[n] ?? registry.faces.get(n)?.face),
      props: named, touching: { L: !!touching.handL, R: !!touching.handR }, sits: seated,
    });
    // Locked knees look wooden, and jerk when the weight shifts: he always stands a little lower.
    const soft = !self && (motion.life > 0 || motion.moves.length > 0) ? 0.002 : 0;
    let now = plan(0), hands = '', looks = '';
    const lain = shadow && { at: shadow.position.clone(), size: shadow.scale.clone() };
    const walks = (limbs: Moment['limbs'] = {}): boolean => [limbs.footL, limbs.footR].some((put) => put?.by?.some((v) => v !== 0));

    stage.moving = { duration: motion.duration, loop: motion.loop, contacts, now: () => now };
    stage.setTime = (t) => {
      now = plan(t);
      for (const p of named) {
        const options = now.options.get(p.name) ?? p.options, text = JSON.stringify(options);
        if (text !== p.shown) { p.prop.change?.(options); p.shown = text; }
      }
      scene.updateMatrixWorld(true);
      character.root.position.set(0, self ? groundOf(now.pose) : now.ground, 0);
      applyPose(character.joints, now.pose);
      character.followJoints?.();
      character.root.updateWorldMatrix(true, true);
      if (!self) {
        character.root.position.y -= soft + contacts.sink(now.limbs);
        character.root.updateWorldMatrix(true, true);
      }
      const { pose, missing } = contacts.settle(now.pose, now.limbs, now.held, !self);
      for (const [who, far] of Object.entries(missing)) if (far > 0.005 && !warned.has(who)) { console.warn(`At ${t.toFixed(2)} s ${who} is ${Math.round(far * 1000)} mm short of its place`); warned.add(who); }
      now = { ...now, pose, missing };
      character.setPose(pose);
      // Drawing a face or a hand anew costs time, so only when it changes by something that can be seen.
      const look = JSON.stringify(now.face, (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)), shapes = JSON.stringify(now.hands);
      if (look !== looks) { character.setFace(JSON.parse(look)); looks = look; }
      if (shapes !== hands) { for (const side of ['L', 'R'] as const) character.setHand(side, now.hands[side] ?? 'relaxed'); hands = shapes; }
      character.root.updateWorldMatrix(true, true);
      for (const { prop, place } of bending) { place.updateWorldMatrix(true, false); prop.follow!(handsIn(character, place)); }
      // The shadow lies under the feet, also when they leave their place.
      if (self || walks(now.limbs)) layShadow(spec.position[1]);
      else if (shadow && lain) { shadow.position.copy(lain.at); shadow.scale.copy(lain.size); }
      for (const { prop } of named) prop.live?.(now.clock);
      if (Object.keys(now.camera).length) {
        const turnedBy = aim.move(now.camera);
        stage.focus = turnedBy.focus;
        // What a mascot redraws for the camera stays as it is for his own small movements, or lines would jump. Only a camera that goes round changes it.
        character.setView?.({ body: view.body + turnedBy.yaw, head: view.head + turnedBy.yaw, pitch: view.pitch + turnedBy.pitch });
      }
    };
  }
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

/** Lets a place arrange itself around the head and within the picture. */
function viewOf(camera: THREE.PerspectiveCamera, place: THREE.Object3D, character: Character): View {
  const eye = place.worldToLocal(camera.position.clone());
  /** The point at depth `z` that is seen at (u, v) in the picture; both run from -1 to 1. */
  const seen = (u: number, v: number, z: number): THREE.Vector3 => {
    const ahead = place.worldToLocal(new THREE.Vector3(u, v, 0.5).unproject(camera)).sub(eye);
    return ahead.multiplyScalar((z - eye.z) / ahead.z).add(eye);
  };
  const box = new THREE.Box2(), at = new THREE.Vector2();
  eachPoint(character.joints.head, new Set(), (p) => { const q = p.clone().project(camera); box.expandByPoint(at.set(q.x, q.y)); });
  const middle = box.getCenter(new THREE.Vector2());
  return {
    head(z) {
      const { x, y } = seen(middle.x, middle.y, z);
      return { x, y, r: Math.max(seen(box.max.x, middle.y, z).x - x, seen(middle.x, box.max.y, z).y - y) };
    },
    frame: (z) => ({ left: seen(-1, 0, z).x, right: seen(1, 0, z).x, bottom: seen(0, -1, z).y, top: seen(0, 1, z).y }),
  };
}

interface Aim {
  camera: THREE.PerspectiveCamera;
  /** Distance to the mascot, which sets the scale of the lines. */
  focus: number;
  /** Goes round, nearer or aside, about the point first aimed at. Returns the new distance, and how many degrees it went round and up. */
  move(to: { angle?: number; pitch?: number; zoom?: number; shift?: readonly [number, number] }): { focus: number; yaw: number; pitch: number };
}

function aimCamera(spec: SceneSpec, character: Character, loose: THREE.Object3D[]): Aim {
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

  const centre = new THREE.Vector3().addScaledVector(right, (min.x + max.x) / 2).addScaledVector(up, (min.y + max.y) / 2).addScaledVector(back, (min.z + max.z) / 2);
  const deep = (max.z - min.z) / 4, first = (yaw * 180) / Math.PI - spec.turn;
  return {
    camera, focus: distance,
    move({ angle = first, pitch: raised = pitch, zoom: nearer = zoom, shift: aside = shift }) {
      const a = ((angle + spec.turn) * Math.PI) / 180, b = (raised * Math.PI) / 180, far = ((distance - deep) * zoom) / nearer + deep, high = 2 * far * half;
      const out = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)), across = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), over = out.clone().cross(across);
      const to = centre.clone().addScaledVector(across, (-aside[0] * high * width) / height).addScaledVector(over, -aside[1] * high);
      camera.near = Math.max(0.05, far * 0.1);
      camera.far = far + 40;
      camera.position.copy(to).addScaledVector(out, far);
      camera.up.copy(over);
      camera.lookAt(to);
      camera.updateMatrixWorld(true);
      return { focus: far, yaw: angle - first, pitch: raised - pitch };
    },
  };
}

/** A flat oval of radius 1; `setTime` stretches it to the feet, or to hands and knees. */
function groundShadow(color: string): THREE.Object3D {
  const g = new THREE.ShapeGeometry(ellipse(1), 64).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, surface({ color, shadowAt: -1, outline: 'none', layer: 1 }));
  markObject(mesh, 'ground shadow', true);
  return mesh;
}
