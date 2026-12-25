import * as THREE from 'three';
import { lineScale, shadowPatch, surface } from '../../engine/kit.ts';
import { SurfaceProjector, blend, chain, cut, egg, mirroredPart, place, smoothShape, solid } from '../../shapes/index.ts';
import { ease, loft, type Slice } from './form.ts';
import { H, JOINT, PALETTE, seat } from './size.ts';

/** A soft wedge: cheeks almost straight, then round into a broad flat chin. Behind y = 0.79 the jaw sweeps up to the ear. */
const SKULL: Slice[] = [
  { y: 0.7360, w: 0.0230, front: 0.0835, back: 0.052, n: 2.8 },
  { y: 0.7405, w: 0.0325, front: 0.0890, back: 0.043, n: 2.7 },
  { y: 0.7500, w: 0.0440, front: 0.0920, back: 0.029, n: 2.5 },
  { y: 0.7620, w: 0.0545, front: 0.0935, back: 0.016, n: 2.45 },
  { y: 0.7750, w: 0.0625, front: 0.0945, back: 0.006, n: 2.45 },
  { y: 0.7884, w: 0.0680, front: 0.0955, back: 0.000, n: 2.5 },
  { y: 0.8004, w: 0.0706, front: 0.0960, back: -0.008, n: 2.55 },
  { y: 0.8158, w: 0.0718, front: 0.0962, back: -0.028, n: 2.6 },
  { y: 0.8366, w: 0.0725, front: 0.0955, back: -0.050, n: 2.6 },
  { y: 0.8746, w: 0.0740, front: 0.0965, back: -0.062, n: 2.5 },
  { y: 0.9185, w: 0.071, front: 0.093, back: -0.060, n: 2.3 },
  { y: 0.9340, w: 0.054, front: 0.070, back: -0.043, n: 2.1 },
  { y: 0.9420, w: 0.028, front: 0.036, back: -0.018, n: 2 },
];

/** Where the skin of the face turns to shade: 0 is a right angle to the light. */
const SHADE_AT = 0.12;

const skin = (region: string, edge: 'none' | 'heavy', shadowAt: number) =>
  surface({ color: PALETTE.skin, shade: PALETTE.skinShade, light: PALETTE.skinLight, region, edge, fold: 'none', shadowAt });

export interface Head {
  mesh: THREE.Mesh<THREE.BufferGeometry, ReturnType<typeof surface>>;
  ears: THREE.Object3D[];
  /** `yaw` and `pitch`: degrees from which the head is seen, round it and above it. */
  look(yaw: number, pitch: number): void;
}

/**
 * A drawn side view is not the front view seen from the side: the nose is a longer wedge with a
 * straight ridge, and the lips stand out a little. This moves the face there as the head turns.
 */
export function turnedFace(geometry: THREE.BufferGeometry, yaw: number, rest?: THREE.BufferAttribute): void {
  const turned = Math.abs(yaw), back = 1 - ease(turned, 100, 130), position = geometry.getAttribute('position');
  const nose = 0.0110 * ease(turned, 34, 70) * (1 - 0.20 * ease(turned, 72, 90)) * back, lips = ease(turned, 58, 84) * back;
  if (!rest && nose === 0) return;
  const from = rest ?? position;
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(from.getX(i)) / H, y = from.getY(i) / H + JOINT.head[1], z = from.getZ(i) / H;
    if (z < 0.05) continue;
    const ridge = Math.max(0, Math.min(1, (0.860 - y) / 0.046)) * ease(y, 0.7985, 0.8075) * (1 - ease(x, 0.007, 0.023));
    const lip = (at: number, high: number) => Math.exp(-(((y - at) / high) ** 2));
    const mouth = (0.0026 * lip(0.7835, 0.0055) + 0.0018 * lip(0.7680, 0.0055) - 0.0014 * lip(0.7550, 0.0060)) * (1 - ease(x, 0.010, 0.034));
    position.setXYZ(i, from.getX(i), from.getY(i) - 0.45 * nose * ridge * H, (z + nose * ridge + lips * mouth) * H);
  }
  position.needsUpdate = true;
}

/** The chin line is the heaviest in the drawing. Shades drawn on the cheek need it too, where they touch the outline. */
export function heavyJaw(geometry: THREE.BufferGeometry): void {
  const low = (0.785 - JOINT.head[1]) * H;
  lineScale(geometry, (at, n) => 1 + 0.45 * Math.max(0, -n.y) * Math.max(0, Math.min(1, (low - at.y) / 0.03)));
}

export function buildHead(): Head {
  const nose = blend(0.006,
    chain([[0, 0.8640, 0.0905], [0, 0.8390, 0.0985], [0, 0.8200, 0.1055]], [0.0045, 0.0055, 0.0088], 0.006),
    egg([0.0088, 0.8155, 0.0985], [0.0062, 0.0062, 0.0075]), egg([-0.0088, 0.8155, 0.0985], [0.0062, 0.0062, 0.0075]));
  const shape = seat(solid(blend(0.007, loft(SKULL, 0.016), nose), { min: [-0.085, 0.725, -0.075], max: [0.085, 0.985, 0.125], cell: 0.0032 }), JOINT.head);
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
  const mesh = new THREE.Mesh(shape, surface({ color: PALETTE.skin, shade: PALETTE.skinShade, light: PALETTE.skinLight, region: 'head', edge: 'none', fold: 'medium', shadowAt: SHADE_AT, drops: 0.024 }));

  // Ears stand out at 45 degrees, so they show both from the front and from the side.
  const plate = blend(0.014, egg([0, 0.006, -0.001], [0.0075, 0.0225, 0.0215]), egg([0, -0.0145, 0.004], [0.0065, 0.0135, 0.013]));
  const bowl = egg([0.011, 0.003, 0.002], [0.0075, 0.0145, 0.0115]);
  const earShape = seat(solid(place(cut(plate, bowl, 0.004), [0.0835, 0.8247, -0.013], [0, -46, 4]),
    { min: [0.045, 0.78, -0.05], max: [0.117, 0.866, 0.025], cell: 0.002 }), JOINT.head);
  const earSkin = skin('ear', 'heavy', -1);
  const ear = new THREE.Mesh(earShape, earSkin);
  const onEar = new SurfaceProjector(earShape, { facing: 46, origin: [0.0835 * H, (0.8247 - JOINT.head[1]) * H, -0.013 * H] });
  const p = (points: readonly (readonly [number, number])[]) => points.map(([x, y]) => [x * H, y * H] as const);
  // Seen from outside: x to the right is towards the back of the head.
  ear.add(
    onEar.shape(smoothShape(p([[-0.010, 0.012], [0.000, 0.0165], [0.0085, 0.010], [0.0085, -0.002], [0.002, -0.012], [-0.006, -0.012], [-0.002, -0.002], [-0.003, 0.006]])), shadowPatch(earSkin)),
    onEar.stroke(p([[-0.011, 0.013], [-0.002, 0.0178], [0.0085, 0.013], [0.0105, 0.003], [0.007, -0.006]]), { host: earSkin, width: 0.0046, taper: [0.15, 0.5], layer: 2 }),
    onEar.stroke(p([[0.001, 0.007], [-0.0035, 0.002], [0.0005, -0.003], [-0.002, -0.0095], [-0.007, -0.0105]]), { host: earSkin, width: 0.0046, taper: [0.4, 0.25], layer: 2 }),
  );
  const rest = shape.getAttribute('position').clone() as THREE.BufferAttribute;
  return {
    mesh, ears: [ear, mirroredPart(ear)],
    look(yaw, pitch) {
      turnedFace(shape, yaw, rest);
      // Seen from his right the front of the face turns away from the light; only the jaw keeps its shade there.
      // On a bowed head the light comes from straight above; a drawing then still keeps the face bright, down to the jaw.
      mesh.material.uniforms.uShadowAt!.value = SHADE_AT - 0.30 * ease(-yaw, 28, 62) - 0.42 * ease(pitch, 19, 34);
    },
  };
}
