import * as THREE from 'three';
import { defineProp, z } from '../engine/kit.ts';
import { extrude, inkLine, lathe, roundedBox, smoothShape, tube } from '../shapes/index.ts';
import { footShadow, marker, plate, slab, solidOf } from './parts/looks.ts';

/** Bends a flat panel (facing +Z) around whoever leans on it. */
function hollow(geometry: THREE.BufferGeometry, bend: number): THREE.BufferGeometry {
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getX(i) ** 2 * bend);
  geometry.computeVertexNormals();
  return geometry;
}

/** Chair facing +Z. `office` rolls on castors, `wood` has four legs. */
export default defineProp({
  id: 'chair',
  options: z.strictObject({
    kind: z.enum(['office', 'wood']).default('office'),
    color: z.enum(['blue', 'coral', 'yellow', 'slate', 'pale']).default('blue'),
    /** Top of the seat. Dev sits best at 0.28. */
    seat: z.number().min(0.2).max(0.6).default(0.28),
    wood: z.enum(['oak', 'walnut', 'birch']).default('oak'),
  }),
  create({ kind, color, seat, wood }) {
    const root = new THREE.Group();
    const contacts = {
      seat: { at: marker(root, [0, seat, -0.01], [-90, 0]) },
      back: { at: marker(root, [0, seat + 0.50, -0.23]) },
    };
    if (kind === 'wood') {
      const frame = solidOf(wood, 'chair frame'), cushion = solidOf(color, 'cushion');
      root.add(slab([0.42, 0.035, 0.40], [0, seat - 0.0475, 0], frame, { round: 0.014, lines: false }), new THREE.Mesh(roundedBox(0.38, 0.045, 0.36, 0.02).translate(0, seat - 0.018, 0.005), cushion));
      for (const x of [-1, 1]) {
        root.add(new THREE.Mesh(tube([[x * 0.17, seat - 0.05, 0.16], [x * 0.185, 0.012, 0.185]], 0.017), frame));
        root.add(new THREE.Mesh(tube([[x * 0.185, 0.012, -0.21], [x * 0.18, seat - 0.02, -0.18], [x * 0.18, seat + 0.26, -0.205], [x * 0.175, seat + 0.50, -0.245]], 0.017), frame));
      }
      for (const [y, tall] of [[0.42, 0.10], [0.24, 0.065]] as const) root.add(new THREE.Mesh(hollow(roundedBox(0.36, tall, 0.022, 0.01), -0.5).translate(0, seat + y, -0.205 - (y - 0.24) * 0.14), frame));
      root.add(footShadow([0.27, 0.26]));
      return { root, contacts };
    }
    const cloth = solidOf(color, 'cloth'), shell = solidOf('dark', 'shell'), metal = solidOf('steel', 'base');
    const cushion = extrude(plate(0.47, 0.45, 0.12), 0.075, 0.028).rotateX(-Math.PI / 2).translate(0, seat - 0.0375, 0);
    const around = new THREE.Vector3(), seam = plate(0.455, 0.435, 0.115).getSpacedPoints(160).map((p) => ({ at: new THREE.Vector3(p.x, seat - 0.026, p.y).add(around.set(Math.sign(p.x) * 0.006, 0, Math.sign(p.y) * 0.006)), normal: new THREE.Vector3(p.x, 0, p.y).normalize() }));
    root.add(new THREE.Mesh(cushion, cloth), inkLine(seam, { host: cloth, width: 'fine' }));
    root.add(new THREE.Mesh(extrude(plate(0.36, 0.34, 0.08), 0.03, 0.008).rotateX(-Math.PI / 2).translate(0, seat - 0.082, 0), shell));
    const back = smoothShape([[-0.19, -0.19], [0, -0.215], [0.19, -0.19], [0.215, 0.02], [0.185, 0.21], [0, 0.245], [-0.185, 0.21], [-0.215, 0.02]]);
    const rest = new THREE.Group();
    rest.add(new THREE.Mesh(hollow(extrude(back, 0.065, 0.028), 0.45), cloth));
    rest.position.set(0, seat + 0.33, -0.245);
    rest.rotation.x = -0.12;
    root.add(rest, new THREE.Mesh(tube([[0, seat - 0.085, -0.05], [0, seat - 0.085, -0.24], [0, seat - 0.02, -0.285], [0, seat + 0.24, -0.285]], 0.020), shell));
    const low = 0.055;
    root.add(new THREE.Mesh(lathe([[0.022, low], [0.022, seat - 0.08]]), metal), new THREE.Mesh(lathe([[0, low - 0.012], [0.036, low - 0.012], [0.036, low + 0.03], [0.022, low + 0.045]]), metal));
    for (let i = 0; i < 5; i++) {
      const a = ((90 + 36 + i * 72) * Math.PI) / 180, x = Math.cos(a), z = Math.sin(a);
      root.add(new THREE.Mesh(tube([[0, low + 0.008, 0], [x * 0.14, low + 0.004, z * 0.14], [x * 0.25, low - 0.004, z * 0.25]], (t) => 0.019 - 0.006 * t), metal));
      root.add(new THREE.Mesh(new THREE.SphereGeometry(0.028, 24, 16).translate(x * 0.255, 0.028, z * 0.255), shell));
    }
    root.add(footShadow([0.31, 0.29]));
    return { root, contacts };
  },
});
