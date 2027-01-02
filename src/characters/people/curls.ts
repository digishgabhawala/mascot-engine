import * as THREE from 'three';
import { surface, type Surface } from '../../engine/kit.ts';
import { Chance, inkLine } from '../../shapes/index.ts';
import { onSection, strip, type OnForm, type Sections } from './form.ts';
import type { CurlSheet, HairSheet } from './sheet.ts';
import { H, JOINT, seat } from './size.ts';

/**
 * Short curls: round tufts that sit close together on the cap. Each is a real ball with a spiral drawn on it,
 * so the outline is made of curls from every side and nothing depends on the camera.
 */
export function buildCurls({ size: [small, large], from, lift }: CurlSheet, cap: Sections, edge: (degrees: number) => number, tone: HairSheet['tone'], host: Surface): THREE.Group {
  const root = new THREE.Group(), luck = new Chance(7, 'curls'), middle = new THREE.Vector3(0, 0.885, 0.01);
  const wool = surface({ ...tone, lightWidth: 0.008, region: 'hair', edge: 0.0115, fold: 'none', shadowAt: -0.12, inside: 0.4, drops: 0.012 });
  const light = surface({ color: tone.light, region: 'hair', edge: 'none', fold: 'none', shadowAt: -1, receives: false, layer: 2 });
  const sized = (y: number) => small + (large - small) * Math.max(0, Math.min(1, (y - from) / (cap.high - from)));
  // Rows from the lowest curls to the crown, as far apart as the curls there are thick, measured over the head.
  const rows = [from], ahead = (y: number, d: number) => onSection(cap, y, d);
  for (let y = from, gone = 0; y < cap.high - 1e-4;) {
    const next = y + 2e-4;
    gone += (ahead(y, 90).distanceTo(ahead(next, 90)) + ahead(y, 0).distanceTo(ahead(next, 0)) + ahead(y, 180).distanceTo(ahead(next, 180))) / 3;
    y = next;
    if (gone > sized(y) * 1.16) { rows.push(y); gone = 0; }
  }
  rows.push(cap.high);
  rows.forEach((y, row) => {
    const r = sized(y), round = Math.PI * (cap.w(y) + (cap.front(y) - cap.back(y)) / 2), many = Math.max(1, Math.round(round / (r * 1.45)));
    for (let i = 0; i < many; i++) {
      const own = r * luck.between(0.82, 1.18), d = ((i + (row % 2) / 2 + luck.between(-0.22, 0.22)) / many) * 360 - 180, at = onSection(cap, Math.min(cap.high, y + luck.between(-0.25, 0.25) * r * (y < cap.high - 0.02 ? 1 : 0)), d);
      if (at.y < edge(d) + own * 0.55) continue;
      const out = at.clone().sub(middle).normalize();
      curl(at.addScaledVector(out, own * lift), out, own, luck.between(-50, 50));
    }
  });
  return root;

  function curl(centre: THREE.Vector3, out: THREE.Vector3, r: number, turn: number): void {
    const side = new THREE.Vector3(0, 1, 0).cross(out).normalize(), up = out.clone().cross(side);
    /** `off`: degrees from the middle of the ball as seen from outside; `round`: degrees from its right, up. */
    const on = (off: number, round: number): OnForm => {
      const a = (off * Math.PI) / 180, b = (round * Math.PI) / 180;
      const normal = out.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a) * Math.cos(b)).addScaledVector(up, Math.sin(a) * Math.sin(b));
      return { at: centre.clone().addScaledVector(normal, r), normal };
    };
    const metres = ({ at, normal }: OnForm): OnForm => ({ at: at.sub(new THREE.Vector3(...JOINT.head)).multiplyScalar(H), normal });
    const ball = new THREE.SphereGeometry(r, 20, 14).translate(centre.x, centre.y, centre.z);
    root.add(new THREE.Mesh(seat(ball, JOINT.head), wool));
    root.add(inkLine(Array.from({ length: 40 }, (_, i) => { const k = i / 39; return metres(on(80 - 66 * k ** 0.85, 160 + turn + 470 * k)); }), { host, width: 0.0038 * H, taper: [0.20, 0.50], layer: 3 }));
    root.add(new THREE.Mesh(strip((k, v) => metres(on(56 - 14 * k + v * 7 * Math.sin(Math.PI * k) ** 0.7, 80 + 95 * k)), 14), light));
  }
}
