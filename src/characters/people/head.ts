import * as THREE from 'three';
import { lineScale, shadowPatch, surface } from '../../engine/kit.ts';
import { SurfaceProjector, blend, chain, cut, egg, mirroredPart, place, smoothShape, solid, type Field } from '../../shapes/index.ts';
import { ease, loft, type P3 } from './form.ts';
import type { Sheet } from './sheet.ts';
import { H, JOINT, seat } from './size.ts';

/** Where the skin of the face turns to shade: 0 is a right angle to the light. */
const SHADE_AT = 0.12;

/** Moves what belongs to the face, or lies on it, to where it is in a head seen from `yaw` degrees. `rest`: its points from the front. */
export type Turn = (geometry: THREE.BufferGeometry, yaw: number, rest?: THREE.BufferAttribute) => void;

export interface Head {
  mesh: THREE.Mesh<THREE.BufferGeometry, ReturnType<typeof surface>>;
  ears: THREE.Object3D[];
  turn: Turn;
  /** `yaw` and `pitch`: degrees from which the head is seen, round it and above it. */
  look(yaw: number, pitch: number): void;
}

/**
 * A drawn side view is not the front view seen from the side: the nose is a longer wedge with a
 * straight ridge, and the lips stand out a little. This moves the face there as the head turns.
 */
export const turnedFace = ({ head: { nose: { out, drawn: { base } } }, face: { mouth: mouthAt } }: Sheet): Turn => (geometry, yaw, rest) => {
  const turned = Math.abs(yaw), back = 1 - ease(turned, 100, 130), position = geometry.getAttribute('position');
  const nose = out * ease(turned, 34, 70) * (1 - 0.20 * ease(turned, 72, 90)) * back, lips = ease(turned, 58, 84) * back;
  if (!rest && nose === 0) return;
  const from = rest ?? position, up = base - 0.7888, lower = mouthAt - 0.7735;
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(from.getX(i)) / H, y = from.getY(i) / H + JOINT.head[1], z = from.getZ(i) / H;
    if (z < 0.05) continue;
    const ridge = Math.max(0, Math.min(1, (0.860 - y) / 0.046)) * ease(y, 0.7985 + up, 0.8075 + up) * (1 - ease(x, 0.007, 0.023));
    const lip = (at: number, high: number) => Math.exp(-(((y - at) / high) ** 2));
    const mouth = (0.0026 * lip(0.7835 + lower, 0.0055) + 0.0018 * lip(0.7680 + lower, 0.0055) - 0.0014 * lip(0.7550 + lower, 0.0060)) * (1 - ease(x, 0.010, 0.034));
    position.setXYZ(i, from.getX(i), from.getY(i) - 0.45 * nose * ridge * H, (z + nose * ridge + lips * mouth) * H);
  }
  position.needsUpdate = true;
};

/** The chin line is the heaviest in the drawing. Shades drawn on the cheek need it too, where they touch the outline. */
export function heavyJaw(geometry: THREE.BufferGeometry): void {
  const low = (0.785 - JOINT.head[1]) * H;
  lineScale(geometry, (at, n) => 1 + 0.45 * Math.max(0, -n.y) * Math.max(0, Math.min(1, (low - at.y) / 0.03)));
}

export function buildHead(sheet: Sheet): Head {
  const { skin, head: { skull, nose: { ridge, r, wing: [[wx, wy, wz], wing] }, ear: { at: earAt, size, ring, covered } } } = sheet, turn = turnedFace(sheet);
  const nose = blend(0.006, chain(ridge, r, 0.006), egg([wx, wy, wz], wing), egg([-wx, wy, wz], wing));
  const shape = seat(solid(blend(0.007, loft(skull, 0.016), nose), { min: [-0.085, Math.min(0.725, skull[0]!.y - 0.009), Math.min(-0.075, ...skull.map((s) => s.back - 0.010))], max: [0.085, 0.985, 0.125], cell: 0.0032 }), JOINT.head);
  heavyJaw(shape);
  // The nose takes no shade from the light; the patch under it is drawn (see face.ts).
  const position = shape.getAttribute('position'), normal = shape.getAttribute('normal'), n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(position.getX(i)) / H, y = position.getY(i) / H + JOINT.head[1], z = position.getZ(i) / H;
    if (z < 0.06 || x > 0.045 || y < 0.795 || y > 0.9) continue;
    n.fromBufferAttribute(normal, i);
    n.lerp(new THREE.Vector3(0, 0, 1), 0.85 * Math.min(1, (0.045 - x) / 0.012)).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  // No line of its own: whatever touches the face (hair, ear, neck) brings the line it needs.
  const mesh = new THREE.Mesh(shape, surface({ ...skin, region: 'head', edge: 'none', fold: 'medium', shadowAt: SHADE_AT, drops: 0.024 }));

  // Ears stand out at 45 degrees, so they show both from the front and from the side.
  const plate = blend(0.014, egg([0, 0.006, -0.001], [0.0075, 0.0225, 0.0215]), egg([0, -0.0145, 0.004], [0.0065, 0.0135, 0.013]));
  const bowl = egg([0.011, 0.003, 0.002], [0.0075, 0.0145, 0.0115]);
  const whole = cut(plate, bowl, 0.004), sized: Field = (x, y, z) => whole(x / size, y / size, z / size) * size;
  const earShape = seat(solid(place(sized, earAt, [0, -46, 4]), { min: [0.045, 0.78, -0.05], max: [0.117, 0.866, 0.025], cell: 0.002 }), JOINT.head);
  const earSkin = surface({ ...skin, region: 'ear', edge: 'heavy', fold: 'none', shadowAt: -1 });
  const ear = new THREE.Mesh(earShape, earSkin);
  const onEar = new SurfaceProjector(earShape, { facing: 46, origin: [earAt[0] * H, (earAt[1] - JOINT.head[1]) * H, earAt[2] * H] });
  const p = (points: readonly (readonly [number, number])[]) => points.map(([x, y]) => [x * H * size, y * H * size] as const);
  // Seen from outside: x to the right is towards the back of the head.
  ear.add(
    onEar.shape(smoothShape(p([[-0.010, 0.012], [0.000, 0.0165], [0.0085, 0.010], [0.0085, -0.002], [0.002, -0.012], [-0.006, -0.012], [-0.002, -0.002], [-0.003, 0.006]])), shadowPatch(earSkin)),
    onEar.stroke(p([[-0.011, 0.013], [-0.002, 0.0178], [0.0085, 0.013], [0.0105, 0.003], [0.007, -0.006]]), { host: earSkin, width: 0.0046, taper: [0.15, 0.5], layer: 2 }),
    onEar.stroke(p([[0.001, 0.007], [-0.0035, 0.002], [0.0005, -0.003], [-0.002, -0.0095], [-0.007, -0.0105]]), { host: earSkin, width: 0.0046, taper: [0.4, 0.25], layer: 2 }),
  );
  if (ring) {
    // A stud and a small drop under it, on the lobe.
    const at = (x: number, y: number, z: number): P3 => [earAt[0] + x * size, earAt[1] + y * size, earAt[2] + z * size];
    const drop = seat(solid(blend(0.002, egg(at(0.0060, -0.0270, 0.0100), [0.0034, 0.0034, 0.0034]), egg(at(0.0060, -0.0375, 0.0100), [0.0046, 0.0064, 0.0046])), { min: at(-0.006, -0.05, -0.002), max: at(0.018, -0.018, 0.022), cell: 0.0011 }), JOINT.head);
    ear.add(new THREE.Mesh(drop, surface({ ...ring, region: 'earring', edge: 'fine', outline: 'medium', shadowAt: 0.1 })));
  }
  const rest = shape.getAttribute('position').clone() as THREE.BufferAttribute;
  return {
    mesh, turn, ears: covered ? [] : [ear, mirroredPart(ear)],
    look(yaw, pitch) {
      turn(shape, yaw, rest);
      // Seen from his right the front of the face turns away from the light; only the jaw keeps its shade there.
      // On a bowed head the light comes from straight above; a drawing then still keeps the face bright, down to the jaw.
      mesh.material.uniforms.uShadowAt!.value = SHADE_AT - 0.30 * ease(-yaw, 28, 62) - 0.42 * ease(pitch, 19, 34);
    },
  };
}
