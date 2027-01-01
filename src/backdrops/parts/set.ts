import * as THREE from 'three';
import { Ink, Surface, shadeOf, surface, z, type PropDef, type View } from '../../engine/kit.ts';
import { Chance } from '../../shapes/index.ts';
import { mix, plate } from '../../assets/looks.ts';

/** What both places let a scene choose. */
export const placeOptions = {
  light: z.enum(['day', 'evening']).default('day'),
  /** Large soft leaves in a lower corner, in front of everything. */
  foreground: z.enum(['left', 'right', 'none']).default('none'),
  /** Pieces to leave out, by the names that the place gives them. */
  without: z.array(z.string()).default([]),
};

/** How things behind Dev are toned down: their colours move towards `towards`, their lines grow thin and soft. */
export interface Haze { towards: string; amount: number; ink: string; line: number }

/** Makes a prop part of the background. The shapes stay the same, so near and far belong to one drawing. */
export function quiet(root: THREE.Object3D, { towards, amount, ink, line }: Haze): THREE.Object3D {
  const done = new Map<Surface, Surface>();
  const thin = (w: Surface['options']['edge']) => (w === 'none' || w === 0 ? 0 : line);
  const soften = (s: Surface): Surface => {
    let made = done.get(s);
    if (!made) {
      const { color, shade, opacity = 1, outline, edge, fold } = s.options;
      made = surface(opacity < 1 ? { ...s.options, opacity: opacity * 0.7 } : {
        ...s.options, region: s.options.region ?? color, color: mix(color, towards, amount), shade: mix(shade ?? shadeOf(color), towards, amount),
        ink, outline: thin(outline), edge: thin(edge), fold: thin(fold), casts: false,
      });
      done.set(s, made);
    }
    return made;
  };
  const host = surface({ color: ink, outline: line, edge: line, fold: line, ink });
  root.traverse((n) => {
    const mesh = n as THREE.Mesh, m = mesh.material;
    if (m instanceof Surface) mesh.material = soften(m);
    else if (m instanceof Ink) mesh.material = new Ink(host, ink);
  });
  return root;
}

/** A set built from flat shapes without lines, and softened props. */
export class PlaceSet {
  readonly root = new THREE.Group();
  readonly chance: Chance;
  readonly view: View;
  private readonly haze: Haze;
  private readonly seed: number;

  constructor(view: View, seed: number, haze: Haze, name: string) {
    this.view = view;
    this.seed = seed;
    this.haze = haze;
    this.chance = new Chance(seed, name);
  }

  shape(shape: THREE.Shape, color: string, [x, y, z]: readonly [number, number, number], opacity = 1): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 32), surface({ color, opacity, ink: this.haze.ink, shadowAt: -1, outline: 'none', edge: 'none', fold: 'none' }));
    m.position.set(x, y, z);
    this.root.add(m);
    return m;
  }

  /** Gives a name to what `draw` adds, so that a scene can leave it out. */
  piece(name: string, draw: () => void): void {
    const from = this.root.children.length;
    draw();
    for (const n of this.root.children.slice(from)) n.userData.piece ??= name;
  }
  /** Takes pieces away again. All of it was drawn, so the rest is the same with and without them. */
  leaveOut(names: readonly string[]): void { for (const n of this.root.children.filter((c) => names.includes(c.userData.piece as string))) n.removeFromParent(); }

  /** Upright rectangle around (x, y). */
  box(w: number, h: number, color: string, at: readonly [number, number, number], round = 0, opacity = 1): THREE.Mesh { return this.shape(plate(w, h, round), color, at, opacity); }
  disc(r: number, color: string, at: readonly [number, number, number], opacity = 1): THREE.Mesh { return this.shape(new THREE.Shape().absellipse(0, 0, r, r, 0, Math.PI * 2, false, 0) as THREE.Shape, color, at, opacity); }
  poly(points: readonly (readonly [number, number])[], color: string, z: number, opacity = 1): THREE.Mesh { return this.shape(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), color, [0, 0, z], opacity); }

  /** The floor, from the wall at `back` to well in front of the picture. */
  floor(color: string, back: number): void {
    const m = this.box(30, 5 - back, color, [0, 0, (5 + back) / 2]);
    m.rotation.x = -Math.PI / 2;
  }

  /** Flat oval on the floor: a rug or a pool of light. */
  oval(rx: number, rz: number, color: string, [x, z]: readonly [number, number], lift = 0.001): void {
    const m = this.disc(1, color, [x, lift, z]);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(rx, rz, 1);
  }

  /** A real prop, toned down. (x, z) on the floor, or with `on` at a height. */
  prop<O>(def: PropDef, options: O, [x, z]: readonly [number, number], { turn = 0, on = 0, more = 0 } = {}): THREE.Object3D {
    const { root } = def.create(def.options.parse(options) as never, this.seed + this.root.children.length);
    const place = new THREE.Group();
    place.add(quiet(root, { ...this.haze, amount: Math.min(1, this.haze.amount + more) }));
    place.position.set(x, on, z);
    place.rotation.y = (turn * Math.PI) / 180;
    this.root.add(place);
    return place;
  }

  /** `share` of the picture's width at depth `z`: 0 is the left edge, 1 the right one. */
  across(share: number, z: number): number { const { left, right } = this.view.frame(z); return left + (right - left) * share; }

  /** Which side of the head has more room. */
  get roomy(): 1 | -1 { const { left, right } = this.view.frame(0); return this.view.head(0).x <= (left + right) / 2 ? 1 : -1; }

  /** Leaves that lean into a lower corner, close to the camera: one plain dark shape and a few lighter ones. */
  leaves(side: 'left' | 'right', colors: readonly [string, string, string]): void {
    // Near enough to the camera that the corner of the picture is above the floor there.
    let z = 0.9;
    while (z < 3 && this.view.frame(z).bottom < 0.16) z += 0.1;
    const { left, right, bottom, top } = this.view.frame(z), s = side === 'left' ? 1 : -1, size = (top - bottom) * 0.34, x0 = side === 'left' ? left : right;
    ([[4, 0.86, 0], [22, 1.08, 1], [44, 1.0, 0], [66, 0.84, 2], [88, 0.66, 1]] as const).forEach(([lean, long, tone], i) => {
      const l = size * long, w = l * 0.17, leaf = new THREE.Shape();
      leaf.moveTo(0, 0).bezierCurveTo(w * 1.5, l * 0.30, w * 1.15, l * 0.72, 0, l).bezierCurveTo(-w * 1.15, l * 0.72, -w * 1.5, l * 0.30, 0, 0);
      const m = this.shape(leaf, colors[tone]!, [x0 - s * size * 0.06, bottom - size * 0.12, z + (i === 1 || i === 3 ? 0.012 : 0) + i * 0.002]);
      m.rotation.z = (-s * (lean + this.chance.between(-4, 4)) * Math.PI) / 180;
    });
  }
}
