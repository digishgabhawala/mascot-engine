import * as THREE from 'three';
import { applyPose, createRig, defineCharacter, surface, type Character, type HandShape, type Side } from '../../engine/kit.ts';
import { inkLine, mirrored } from '../../shapes/index.ts';
import { buildBody, moveShoulders } from './body.ts';
import { DEV_FACES } from './dev-faces.ts';
import { DEV_POSES } from './dev-poses.ts';
import { Face } from './face.ts';
import type { OnForm } from './form.ts';
import { Glasses } from './glasses.ts';
import { buildHair } from './hair.ts';
import { GRIP, handShape } from './hands.ts';
import { buildHead } from './head.ts';
import { H, HEAD_SCALE, PLAN, PALETTE } from './size.ts';

function create(): Character {
  const { root, joints } = createRig(PLAN);
  const { parts } = buildBody(joints);
  const head = buildHead(), glasses = new Glasses(), face = new Face(head.mesh, glasses.lens), hair = buildHair();
  const top = new THREE.Group();
  top.scale.set(...HEAD_SCALE);
  top.add(head.mesh, ...head.ears, face.root, glasses.root, hair.root);
  joints.head.add(top);

  const skin = surface({ color: PALETTE.skin, shade: PALETTE.skinShade, light: PALETTE.skinLight, region: 'skin', edge: 'heavy', inside: 0.2, shadowAt: -0.12 });
  const hands: Record<Side, THREE.Mesh> = { L: new THREE.Mesh(undefined, skin), R: new THREE.Mesh(undefined, skin) };
  const grips: Record<Side, THREE.Object3D> = { L: new THREE.Group(), R: new THREE.Group() };
  for (const side of ['L', 'R'] as const) {
    joints[`wrist${side}`].add(hands[side], grips[side]);
    grips[side].position.set(GRIP[0] * H * (side === 'L' ? 1 : -1), GRIP[1] * H, GRIP[2] * H);
    grips[side].rotation.x = Math.PI / 2;
  }
  const right = new Map<HandShape, THREE.BufferGeometry>();
  const mirror = ({ at, normal }: OnForm): OnForm => ({ at: at.clone().setX(-at.x), normal: normal.clone().setX(-normal.x) });
  return {
    id: 'dev', root, joints, grips,
    setPose(pose) { applyPose(joints, pose); moveShoulders(joints); parts.forEach((p) => p.update()); },
    setFace: (state) => face.set(state),
    setView: (view) => { glasses.look(view.head); face.look(view); hair.look(view.head); },
    setHand(side, shape) {
      const { geometry, lines } = handShape(shape), hand = hands[side];
      if (side === 'R' && !right.has(shape)) right.set(shape, mirrored(geometry));
      hand.geometry = side === 'L' ? geometry : right.get(shape)!;
      hand.clear();
      for (const l of lines) hand.add(inkLine(side === 'L' ? l : l.map(mirror), { host: skin, width: 0.0034 * H, taper: [0.4, 0.05] }));
    },
  };
}

export default defineCharacter({ id: 'dev', create, poses: DEV_POSES, faces: DEV_FACES });
