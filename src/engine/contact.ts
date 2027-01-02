import * as THREE from 'three';
import type { Moment, Put, Stance } from './moment.ts';
import { fasten, limbOf, type Reacher } from './reach.ts';
import { restPosition } from './pose.ts';
import type { Character, Pose, Side } from './types.ts';

const RAD = Math.PI / 180;
/** The place and direction of an object, without its scale. */
const frameOf = (o: THREE.Object3D): THREE.Matrix4 =>
  new THREE.Matrix4().compose(o.getWorldPosition(new THREE.Vector3()), o.getWorldQuaternion(new THREE.Quaternion()), new THREE.Vector3(1, 1, 1));
const mixFrames = (a: THREE.Matrix4, b: THREE.Matrix4, w: number): THREE.Matrix4 => {
  const [pa, qa, pb, qb, s] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  a.decompose(pa, qa, s);
  b.decompose(pb, qb, s);
  return new THREE.Matrix4().compose(pa.lerp(pb, w), qa.slerp(qb, w), new THREE.Vector3(1, 1, 1));
};

/** Where a hand or foot is in the still scene, and what it is fastened to. */
interface Anchor {
  /** It moves along when this moves: a lever, a screen, or the room itself. */
  to: THREE.Object3D;
  /** Wrist or ankle, in the space of `to`. */
  end: THREE.Matrix4;
  /** The axes for `Put.by` and `Put.turn`, with their origin on the spot that touches, in the space of `to`. */
  axes: THREE.Matrix4;
  /** For a foot: the spot under its heel, in `axes`. */
  heel?: THREE.Vector3;
  touches: boolean;
}

/** What a hand touches: an object whose +Z points out of the surface, and the spot in world space. */
export interface Touch { surface?: THREE.Object3D; spot: THREE.Vector3 }

/**
 * Keeps feet on the floor and hands on what they touch while the body moves. Made once from the
 * still scene; after that every moment is worked out by itself.
 */
export class Contacts {
  private readonly character: Character;
  private readonly anchors = {} as Record<Reacher, Anchor>;
  /** From the wrist to the rim of the thing to drink from, for each hand that has one. */
  private readonly rims: Partial<Record<Reacher, { rim: THREE.Matrix4; radius: number }>> = {};
  private readonly lips: THREE.Vector3;

  /** Matrices must be up to date and the still pose set. `room` is the space the mascot stands in, turned as it is. */
  constructor(character: Character, room: THREE.Object3D, touching: Partial<Record<Reacher, Touch>>, rims: Partial<Record<Reacher, { at: THREE.Object3D; radius: number }>>) {
    this.character = character;
    for (const who of ['footL', 'footR', 'handL', 'handR'] as const) {
      const { arm, side, names } = limbOf(who), end = character.joints[names[2]], touch = touching[who], to = touch?.surface ?? room;
      const inTo = frameOf(to).invert();
      const axes = touch?.surface ? new THREE.Matrix4()
        // Resting on something flat, seen as he sees it: right, away from him, up out of it.
        : arm && touch ? new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))
        : new THREE.Matrix4();
      const sole = arm ? undefined : soleOf(end), spot = touch?.spot ?? sole?.ball ?? character.grips[side].getWorldPosition(new THREE.Vector3());
      axes.setPosition(spot.clone().applyMatrix4(inTo));
      this.anchors[who] = { to, end: inTo.clone().multiply(frameOf(end)), axes, touches: !arm || !!touch, ...(sole ? { heel: sole.heel.applyMatrix4(inTo).applyMatrix4(axes.clone().invert()) } : {}) };
    }
    for (const [who, { at, radius }] of Object.entries(rims) as [Reacher, { at: THREE.Object3D; radius: number }][]) {
      this.rims[who] = { rim: frameOf(character.joints[limbOf(who).names[2]]).invert().multiply(frameOf(at)), radius };
    }
    this.lips = lipsOf(character);
  }

  touches(who: Reacher): boolean { return this.anchors[who].touches; }

  /** Where the spot that touches should be now, in world space: for a foot with its toes up, the heel. For checks. */
  spot(who: Reacher, put: Put = {}): THREE.Vector3 {
    const { to, axes } = this.anchors[who];
    return this.moved(who, put).over.applyMatrix4(frameOf(to).multiply(axes));
  }

  /** How the feet stand in the still scene. Ask before anything moves. */
  stance(): Record<Side, Stance> {
    const { joints } = this.character, middle = joints.hipL.getWorldPosition(new THREE.Vector3()).lerp(joints.hipR.getWorldPosition(new THREE.Vector3()), 0.5);
    const of = (side: Side): Stance => {
      const { to, end, axes } = this.anchors[`foot${side}`], hips = middle.clone().applyMatrix4(frameOf(to).invert());
      const ankle = new THREE.Vector3().setFromMatrixPosition(end), ball = new THREE.Vector3().setFromMatrixPosition(axes), toes = new THREE.Vector3(0, 0, 1).transformDirection(end);
      const [hip, knee, foot] = limbOf(`foot${side}`).names.map((n) => joints[n].getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      return { left: ankle.x - hips.x, ahead: ankle.z - hips.z, below: hips.y - ankle.y, leg: hip.distanceTo(knee) + knee.distanceTo(foot), yaw: Math.atan2(toes.x, toes.z) / RAD, ball: Math.hypot(ball.x - ankle.x, ball.z - ankle.z) };
    };
    return { L: of('L'), R: of('R') };
  }

  /** How far the body must sink so that both feet can stay where they are. */
  sink(puts: Moment['limbs'] = {}): number {
    let down = 0;
    for (const who of ['footL', 'footR'] as const) {
      const { names } = limbOf(who), [hip, knee, ankle] = names.map((n) => this.character.joints[n].getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const long = hip.distanceTo(knee) + knee.distanceTo(ankle) - 2e-4, goal = new THREE.Vector3().setFromMatrixPosition(this.goal(who, puts[who]));
      const across = Math.hypot(hip.x - goal.x, hip.z - goal.z);
      down = Math.max(down, hip.y - goal.y - Math.sqrt(Math.max(0, long * long - across * across)));
    }
    return down;
  }

  /** Bends the limbs until hands and feet are where they belong, and returns the pose that does it. `held` = 0 lets go of what the still pose touches. */
  settle(pose: Pose, puts: Moment['limbs'] = {}, held = 1, feet = true): { pose: Pose; missing: Partial<Record<Reacher, number>> } {
    const joints = { ...pose.joints }, missing: Partial<Record<Reacher, number>> = {};
    for (const who of ['footL', 'footR', 'handL', 'handR'] as const) {
      const { arm, side, names } = limbOf(who), put = puts[who];
      if (!arm && !feet) continue;
      const hold = this.anchors[who].touches ? (arm ? held : 1) : Math.min(1, Math.max(0, put?.hold ?? 0));
      const sip = put?.sip && put.sip.share > 0 ? put.sip : undefined;
      if (hold <= 0 && !sip) continue;
      const now = frameOf(this.character.joints[names[2]]);
      let goal = hold > 0 ? mixFrames(now, this.goal(who, put), hold) : now;
      if (sip) goal = this.drink(who, goal, sip);
      let done = fasten(this.character.joints, who, goal, arm ? pose.handTwist?.[side] : 0);
      // A shoulder that goes along with its arm takes the hand off its place again, less each time.
      for (let round = 0; arm && this.character.followJoints && round < 8; round++) {
        this.character.followJoints();
        this.character.root.updateWorldMatrix(true, true);
        const off = this.character.joints[names[2]].getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3().setFromMatrixPosition(goal));
        if (off < done.missing + 1e-4) break;
        done = fasten(this.character.joints, who, goal, pose.handTwist?.[side]);
      }
      Object.assign(joints, done.joints);
      missing[who] = done.missing;
    }
    return { pose: { ...pose, joints }, missing };
  }

  /** What a `Put` does, in the axes of the anchor, without the tilt; and the spot it tilts over. */
  private moved(who: Reacher, { by = [0, 0, 0], turn = [0, 0, 0] }: Put): { flat: THREE.Matrix4; over: THREE.Vector3 } {
    const { heel } = this.anchors[who], spot = new THREE.Vector3(...by);
    const flat = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, turn[1] * RAD, turn[2] * RAD)).setPosition(spot);
    return { flat, over: turn[0] < 0 && heel ? heel.clone().applyMatrix4(flat) : spot };
  }

  private goal(who: Reacher, put: Put = {}): THREE.Matrix4 {
    const { to, end, axes } = this.anchors[who], { flat, over } = this.moved(who, put);
    const tilt = new THREE.Matrix4().makeRotationX((put.turn?.[0] ?? 0) * RAD), back = new THREE.Matrix4().makeTranslation(over.clone().negate());
    const moved = new THREE.Matrix4().makeTranslation(over).multiply(tilt).multiply(back).multiply(flat);
    return frameOf(to).multiply(axes).multiply(moved).multiply(axes.clone().invert()).multiply(end);
  }

  /** The hand's place on the way to the mouth. The rim stays level until it is near, then tips. */
  private drink(who: Reacher, from: THREE.Matrix4, { share, tip }: { share: number; tip: number }): THREE.Matrix4 {
    const held = this.rims[who];
    if (!held) return from;
    const { head } = this.character.joints, side = who === 'handL' ? 1 : -1;
    const lips = head.localToWorld(this.lips.clone()), ahead = new THREE.Vector3(0, 0, 1).transformDirection(head.matrixWorld).setY(0).normalize();
    const left = new THREE.Vector3(0, 1, 0).cross(ahead);
    // Upright as it is held now, turned a little inwards, because the forearm comes from the side.
    const rim = from.clone().multiply(held.rim), q = new THREE.Quaternion().setFromRotationMatrix(rim);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    q.premultiply(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(0, 1, 0)));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -side * 48 * RAD));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(left, -tip * RAD));
    const away = ahead.clone().applyAxisAngle(left, -tip * RAD); // across the rim, from the lips to the far side
    const goal = new THREE.Matrix4().compose(lips.addScaledVector(away, held.radius), q, new THREE.Vector3(1, 1, 1)).multiply(held.rim.clone().invert());
    const at = mixFrames(from, goal, share);
    // An arc, so the cup goes round the chin and not through it.
    return at.setPosition(new THREE.Vector3().setFromMatrixPosition(at).addScaledVector(ahead, 0.05 * Math.sin(Math.PI * Math.min(1, Math.max(0, share)))));
  }
}

/** The spots the foot stands and turns on, in world space: under the toes and under the back of the heel, so that none of the shoe goes through the floor when either comes up. */
function soleOf(ankle: THREE.Object3D): { ball: THREE.Vector3; heel: THREE.Vector3 } {
  const box = new THREE.Box3(), p = new THREE.Vector3(), inside = ankle.matrixWorld.clone().invert();
  ankle.traverse((n) => {
    const position = (n as THREE.Mesh).isMesh ? (n as THREE.Mesh).geometry.getAttribute('position') : undefined;
    if (position) for (let i = 0; i < position.count; i++) box.expandByPoint(p.fromBufferAttribute(position, i).applyMatrix4(n.matrixWorld).applyMatrix4(inside));
  });
  const at = (z: number) => ankle.localToWorld(box.isEmpty() ? new THREE.Vector3() : new THREE.Vector3(0, box.min.y, z * 0.93));
  return { ball: at(box.max.z), heel: at(box.min.z) };
}

/** The lips in the space of the head: on the front of the face, a little above the chin. */
function lipsOf(character: Character): THREE.Vector3 {
  if (character.lips) return new THREE.Vector3(...character.lips);
  const { head } = character.joints, inside = frameOf(head).invert(), p = new THREE.Vector3();
  const all: THREE.Vector3[] = [];
  head.traverse((n) => {
    const position = n.visible && (n as THREE.Mesh).isMesh ? (n as THREE.Mesh).geometry.getAttribute('position') : undefined;
    if (position) for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(n.matrixWorld).applyMatrix4(inside);
      if (Math.abs(p.x) < 0.02 && p.z > 0) all.push(p.clone());
    }
  });
  const height = Math.max(...all.map((q) => q.y)) + restHeight(head), y = 0.018 * height;
  const near = all.filter((q) => Math.abs(q.y - y) < 0.008 * height).map((q) => q.z);
  return new THREE.Vector3(0, y, near.length ? Math.max(...near) : 0.09 * height);
}
function restHeight(joint: THREE.Object3D): number {
  let y = 0;
  for (let j: THREE.Object3D | null = joint; j?.name; j = j.parent) y += restPosition(j).y;
  return y;
}
