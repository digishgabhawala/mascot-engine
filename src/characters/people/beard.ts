import * as THREE from 'three';
import { lineScale, surface, type Surface } from '../../engine/kit.ts';
import { ease, gridMesh, onSection, sections, strip, through, type Sections } from './form.ts';
import type { Turn } from './head.ts';
import type { BeardSheet, Sheet } from './sheet.ts';
import { H, JOINT, fromFront, seat } from './size.ts';

/** Degrees round the jaw to which it goes; the end lies behind the ear. */
const ROUND = 122;

/** A trimmed beard: a shell over cheeks, lip and jaw, with a drawn upper edge that runs up into the hair. */
export class Beard {
  readonly root = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, Surface>;
  private readonly rest: THREE.BufferAttribute;
  private readonly turn: Turn;

  constructor({ edge, thick, streaks }: BeardSheet, { head: { skull }, hair: { tone } }: Sheet, turn: Turn) {
    this.turn = turn;
    const jaw = sections(skull, 0.016), rim = through(edge), rows = 26, under = 5, columns = 2 * ROUND + 1;
    const at = (y: number, d: number, out: number): THREE.Vector3 => outside(jaw, y, d, out);
    const top = (d: number) => fromFront(rim(Math.abs(d)), 0.03 + 0.062 * Math.cos((d * Math.PI) / 180));
    const shell = gridMesh(rows + under, columns, (i, j) => {
      const d = j - ROUND, high = top(d), low = jaw.low;
      if (i >= rows) {
        // Closed below the chin.
        const k = (i - rows + 1) / under, p = at(low, d, thick), middle = new THREE.Vector3(0, low - thick * 0.9, 0.064);
        return p.lerp(middle, k).setY(p.y + (middle.y - p.y) * Math.sin((k * Math.PI) / 2));
      }
      // The first rows come out of the skin.
      const t = (i / (rows - 1)) ** 1.25, y = high + (low - high) * t, out = thick * (ease(high - y, -0.002, 0.0075) * 1.12 - 0.12) * (0.72 + 0.28 * ease(y, 0.785, 0.755));
      return at(y, d, i === 0 ? -0.003 : out);
    }, { flip: true });
    const look = surface({ ...tone, region: 'hair', edge: 'medium', fold: 'none', shadowAt: -0.06 });
    this.mesh = new THREE.Mesh(seat(shell, JOINT.head), look);
    lineScale(shell, (p, n) => 1 + 0.35 * Math.max(0, -n.y) * Math.max(0, Math.min(1, ((0.785 - JOINT.head[1]) * H - p.y) / 0.03)));
    this.rest = shell.getAttribute('position').clone() as THREE.BufferAttribute;
    this.root.add(this.mesh);
    const light = surface({ color: tone.light, region: 'hair', edge: 'none', fold: 'none', shadowAt: -1, receives: false, layer: 2 });
    for (const m of [-1, 1]) for (const [from, to, high, low, w] of streaks) this.root.add(new THREE.Mesh(seat(strip((k, side) => {
      const half = (w / 2) * Math.sin(Math.PI * k) ** 0.75, d = m * (from + (to - from) * k) + (side * half * 57.3) / 0.08, p = at(high + (low - high) * k, d, thick * 1.04);
      return { at: p, normal: p.clone().sub(new THREE.Vector3(0, 0.79, 0.03)).normalize() };
    }), JOINT.head), light));
  }

  look(yaw: number): void { this.turn(this.mesh.geometry, yaw, this.rest); }
}

/** A place on the jaw, moved straight outwards; low on the chin that is downwards too. */
function outside(jaw: Sections, y: number, d: number, out: number): THREE.Vector3 {
  const p = onSection(jaw, y, d), a = onSection(jaw, y, d - 1), b = onSection(jaw, y, d + 1);
  const normal = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize().setY(-1.2 * ease(y, 0.768, 0.738)).normalize();
  return p.addScaledVector(normal, out);
}
