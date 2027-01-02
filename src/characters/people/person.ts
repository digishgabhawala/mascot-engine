import * as THREE from 'three';
import { LINE, applyPose, createRig, defineCharacter, surface, type Character, type CharacterDef, type HandShape, type Side } from '../../engine/kit.ts';
import { inkLine, mirrored } from '../../shapes/index.ts';
import { Beard } from './beard.ts';
import { buildBody } from './body.ts';
import { Face } from './face.ts';
import { Fall } from './fall.ts';
import { FACES } from './faces.ts';
import type { OnForm } from './form.ts';
import { Glasses } from './glasses.ts';
import { buildHair } from './hair.ts';
import { FINGER_LINE, GRIP, PEN, handShape } from './hands.ts';
import { buildHead } from './head.ts';
import { Moustache } from './moustache.ts';
import { POSES } from './poses.ts';
import { moveShoulders } from './posing.ts';
import type { Sheet } from './sheet.ts';
import { H, HEAD_SCALE, PLAN } from './size.ts';

function create(sheet: Sheet): Character {
  const { root, joints } = createRig(PLAN);
  root.scale.setScalar(sheet.height ?? 1);
  const { parts } = buildBody(joints, sheet);
  const head = buildHead(sheet), glasses = sheet.glasses && new Glasses(sheet.glasses), beard = sheet.beard && new Beard(sheet.beard, sheet, head.turn), moustache = sheet.moustache && new Moustache(sheet.moustache, sheet, head.mesh.geometry, head.turn), face = new Face(head, sheet, { glasses, beard: beard?.mesh }), hair = buildHair(sheet.hair);
  const top = new THREE.Group();
  top.scale.set(...HEAD_SCALE);
  top.add(head.mesh, ...head.ears, face.root, ...(glasses ? [glasses.root] : []), ...(beard ? [beard.root] : []), ...(moustache ? [moustache.root] : []), hair.root);
  joints.head.add(top);
  const fall = sheet.hair.fall && new Fall(joints, sheet.hair.fall, sheet);

  const skin = { ...sheet.skin, region: 'skin', edge: 'heavy', fold: 0.0042 * H, inside: 0.2, shadowAt: 0.27, receives: false } as const;
  const palm = surface(skin), digit = Array.from({ length: 5 }, (_, i) => surface({ ...skin, outline: LINE.heavy * FINGER_LINE, edge: LINE.heavy * FINGER_LINE, part: `digit ${i + 1}`, seam: 0.0040 * H }));
  const hands: Record<Side, THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  const grips: Record<Side, THREE.Object3D> = { L: new THREE.Group(), R: new THREE.Group() };
  for (const side of ['L', 'R'] as const) {
    joints[`wrist${side}`].add(hands[side], grips[side]);
    setGrip(side, 'grip');
  }
  function setGrip(side: Side, shape: HandShape): void {
    const [x, y, z] = shape === 'pen' ? PEN.at : GRIP, k = side === 'L' ? 1 : -1;
    grips[side].position.set(x * H * k, y * H, z * H);
    grips[side].rotation.set(Math.PI / 2, 0, 0);
    // The short way round from the thumb side of a fist to the pen.
    if (shape === 'pen') grips[side].quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(PEN.up[0] * k, PEN.up[1], PEN.up[2]).normalize()));
  }
  // One set of meshes per side and shape, made when first asked for.
  const ready = new Map<string, THREE.Group>();
  const buildHand = (side: Side, shape: HandShape): THREE.Group => {
    const group = new THREE.Group(), form = handShape(shape), left = side === 'L';
    const own = (g: THREE.BufferGeometry) => (left ? g : mirrored(g));
    group.add(new THREE.Mesh(own(form.palm), palm), ...form.digits.map((g, i) => new THREE.Mesh(own(g), digit[i]!)));
    const mirror = ({ at, normal }: OnForm): OnForm => ({ at: at.clone().setX(-at.x), normal: normal.clone().setX(-normal.x) });
    for (const { line, on, width, taper } of form.marks) group.add(inkLine(left ? line : line.map(mirror), { host: on === 'palm' ? palm : digit[on]!, width: width * H, taper }));
    return group;
  };
  return {
    id: sheet.id, root, joints, grips, lips: face.lips.multiply(top.scale).toArray(),
    followJoints: () => moveShoulders(joints),
    setPose(pose) { applyPose(joints, pose); moveShoulders(joints); parts.forEach((p) => p.update()); fall?.update(); },
    setFace: (state) => face.set(state),
    setView: (view) => {
      // Nobody draws a bowed head as foreshortened as it is: beyond this it tips back half the way.
      const up = Math.max(0, Math.min(60, view.pitch) - 24) * 0.5, seen = { ...view, pitch: view.pitch - up }, turn = (view.head * Math.PI) / 180;
      top.quaternion.setFromAxisAngle(new THREE.Vector3(-Math.cos(turn), 0, Math.sin(turn)), (up * Math.PI) / 180);
      head.look(seen.head, seen.pitch);
      glasses?.look(seen.head, seen.pitch);
      beard?.look(seen.head);
      moustache?.look(seen.head);
      face.look(seen);
      hair.look(seen.head, seen.pitch);
      fall?.look(view.head, view.pitch);
    },
    setHand(side, shape) {
      const key = `${side} ${shape}`;
      if (!ready.has(key)) ready.set(key, buildHand(side, shape));
      hands[side].clear();
      hands[side].add(ready.get(key)!);
      setGrip(side, shape);
    },
  };
}

/** A mascot from its sheet. */
export const definePerson = (sheet: Sheet): CharacterDef =>
  defineCharacter({ id: sheet.id, about: sheet.about, create: () => create(sheet), poses: { ...POSES, ...sheet.poses }, faces: { ...FACES, ...sheet.faces } });
