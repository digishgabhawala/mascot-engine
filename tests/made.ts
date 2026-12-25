import * as THREE from 'three';
import { expect, test } from 'vitest';
import type { PropDef } from '../src/engine/define.ts';
import { registry } from '../src/engine/registry.ts';

// What must hold for every prop. The test files that use this run side by side.
export const make = (id: string, options: object = {}, seed = 1) => {
  const def = registry.props.get(id) as PropDef;
  const prop = def.create(def.options.parse(options) as never, seed);
  const hand = (x: number, y: number) => ({ at: new THREE.Vector3(x, y, 0), along: new THREE.Vector3(0, 1, 0), fingers: new THREE.Vector3(0, 0, 1), palm: new THREE.Vector3(-Math.sign(x), 0, 0) });
  prop.follow?.({ L: hand(0.1, 0.25), R: hand(-0.1, 0.3) });
  prop.root.updateMatrixWorld(true);
  return prop;
};

/** Everything that decides how a part looks, as one number for each part. Places count to a hundredth of a millimetre. */
export const fingerprint = (root: THREE.Object3D): string => {
  const parts: string[] = [];
  root.updateMatrixWorld(true);
  const sum = (values: ArrayLike<number>, from = 17): number => { let h = from; for (let i = 0; i < values.length; i++) h = Math.imul(h ^ Math.round(values[i]! * 1e5), 0x01000193) + i | 0; return h; };
  root.traverseVisible((n) => {
    const g = (n as THREE.Mesh).geometry;
    if (g) parts.push(`${sum(g.getAttribute('position').array, sum(n.matrixWorld.elements))}/${g.drawRange.start}/${g.drawRange.count}`);
  });
  return parts.join('|');
};

/** Its lowest point is on the ground, its flat top is where it says, and its places to touch lie on it. */
export function checkStands(id: string, variants: object[]): void {
  test(`${id} stands on the ground in every variant, and its touching points are part of it`, () => {
    for (const options of variants) {
      const { root, contacts = {}, grip, top } = make(id, options), box = new THREE.Box3().setFromObject(root, true), which = `${id} ${JSON.stringify(options)}`;
      expect(box.min.y, which).toBeGreaterThan(-0.01);
      expect(box.min.y, which).toBeLessThan(0.02);
      if (top !== undefined) expect(box.max.y, which).toBeCloseTo(top, 1);
      const near = box.clone().expandByScalar(0.01);
      for (const [name, { at }] of [...Object.entries(contacts), ...(grip ? [['grip', { at: grip }] as const] : [])]) {
        let up: THREE.Object3D = at;
        while (up.parent) up = up.parent;
        expect(up, `${which} ${name}`).toBe(root);
        expect(near.containsPoint(at.getWorldPosition(new THREE.Vector3())), `${which} ${name}`).toBe(true);
      }
    }
  });
}

/** `change` must give exactly what building the prop that way gives, and must be able to go back. */
export function checkMoves(id: string, pairs: [from: object, to: object][]): void {
  test(`${id} moves to the look it would be built with, and back`, () => {
    const def = registry.props.get(id) as PropDef, all = (o: object) => def.options.parse(o) as Record<string, unknown>;
    for (const [from, to] of pairs) {
      const prop = make(id, from), first = fingerprint(prop.root), then = { ...from, ...to };
      for (const name of Object.keys(to)) expect(def.moving, `${id}.${name}`).toContain(name);
      prop.change!(all(then));
      expect(fingerprint(prop.root), JSON.stringify(then)).toBe(fingerprint(make(id, then).root));
      expect(fingerprint(prop.root), JSON.stringify(then)).not.toBe(first);
      prop.change!(all(from));
      expect(fingerprint(prop.root), JSON.stringify(from)).toBe(first);
    }
  });
}
