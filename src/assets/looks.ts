import * as THREE from 'three';
import { surface, type Surface, type SurfaceOptions } from '../engine/kit.ts';
import { creases, ellipse, roundedBox } from '../shapes/index.ts';

/** Colours that props share, chosen to sit beside Dev's green shirt, skin and dark hair without matching any of them. */
export const TONE = {
  steel: ['#b9c4d1', '#8c98a8'], pale: ['#e8edf3', '#bcc7d4'], slate: ['#5b687c', '#414c5e'], dark: ['#3c4557', '#2a3140'],
  oak: ['#d39a5f', '#a87343'], walnut: ['#a56a45', '#7d4c30'], birch: ['#e6c493', '#c09a68'],
  red: ['#dd5144', '#a93730'], blue: ['#4b86c6', '#33629a'], coral: ['#ee7a5c', '#bd5540'], yellow: ['#f3bb45', '#c48d2a'],
  cream: ['#f7f3ea', '#cfc8bb'], terracotta: ['#d9805a', '#a95a3c'], leaf: ['#6fae97', '#4b8573'], cork: ['#dcae7c', '#b48655'], brass: ['#e9b14a', '#b27a24'],
} as const;
export type Tone = keyof typeof TONE;
/** Light and shade of a tone that somebody else names. */
export const toneOf = (name: unknown): readonly [string, string] => { if (!Object.hasOwn(TONE, String(name))) throw new Error(`there is no tone "${String(name)}"; there are: ${Object.keys(TONE).join(', ')}`); return TONE[name as Tone]; };

/** Outline for things smaller than a hand or two: a line as heavy as Dev's would swallow them. */
export const SMALL = 0.0105;

/** Solid part of a prop: a line where it meets another part, heavy black outline as on Dev. */
export const solidOf = (tone: Tone | readonly [string, string], region: string, more: Partial<SurfaceOptions> = {}): Surface => {
  const [color, shade] = typeof tone === 'string' ? TONE[tone] : tone;
  return surface({ color, shade, region, edge: 'medium', fold: 'medium', ...more });
};

/** Colour between `a` and `b`: 0 gives `a`. */
export function mix(a: string, b: string, share: number): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * share).toString(16).padStart(2, '0')).join('')}`;
}

/** Box with thin pen lines along its edges. (x, y, z) is its middle. */
export function slab(size: readonly [number, number, number], at: readonly [number, number, number], look: Surface, { round = 0.008, lines = true } = {}): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(roundedBox(...size, round), look));
  if (lines) g.add(creases(new THREE.BoxGeometry(...size.map((s) => s - round * 0.6) as [number, number, number]), look, { width: 'fine' }));
  g.position.set(...at);
  return g;
}

/** An empty marker for a grip or a contact. `turn` in degrees around x, then y. */
export function marker(root: THREE.Object3D, at: readonly [number, number, number], [x, y] = [0, 0]): THREE.Object3D {
  const m = new THREE.Object3D();
  m.position.set(...at);
  m.rotation.set((x * Math.PI) / 180, (y * Math.PI) / 180, 0, 'YXZ');
  root.add(m);
  return m;
}

/** Soft dark patch under something that stands, so it does not seem to float. Works on any floor or table, and disappears when the prop is held. */
export function footShadow(shape: THREE.Shape | readonly [number, number], at: readonly [number, number] = [0, 0], strength = 0.2): THREE.Mesh {
  const outline = shape instanceof THREE.Shape ? shape : ellipse(shape[0], shape[1]);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(outline, 32).rotateX(-Math.PI / 2), surface({ color: '#1d2438', opacity: strength, shadowAt: -1, outline: 'none' }));
  m.position.set(at[0], 0.0015, at[1]);
  m.userData.footShadow = true;
  return m;
}

/** Outline of a rounded rectangle around the origin. */
export function plate(w: number, h: number, round: number): THREE.Shape {
  const s = new THREE.Shape(), x = w / 2, y = h / 2, r = Math.min(round, x, y);
  s.moveTo(r - x, -y).lineTo(x - r, -y).absarc(x - r, r - y, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(r - x, y).absarc(r - x, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, r - y).absarc(r - x, r - y, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
