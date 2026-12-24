import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, test, vi } from 'vitest';
import { DESIGNS, drawing } from '../src/drawings/index.ts';
import type { PropDef } from '../src/engine/define.ts';
import { registry } from '../src/engine/registry.ts';
import { parseScene, type SceneInput } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';

const make = (id: string, options: object = {}, seed = 1) => {
  const def = registry.props.get(id) as PropDef;
  const prop = def.create(def.options.parse(options) as never, seed);
  prop.follow?.({ L: { at: new THREE.Vector3(0.1, 0.25, 0), along: new THREE.Vector3(0, 1, 0) }, R: { at: new THREE.Vector3(-0.1, 0.3, 0), along: new THREE.Vector3(0, 1, 0) } });
  prop.root.updateMatrixWorld(true);
  return prop;
};
/** Everything that decides how a part looks, as text. */
const fingerprint = (root: THREE.Object3D): string => {
  const parts: string[] = [];
  root.updateMatrixWorld(true);
  root.traverse((n) => {
    const g = (n as THREE.Mesh).geometry;
    if (g) parts.push([...n.matrixWorld.elements, ...Array.from(g.getAttribute('position').array)].map((v) => v.toFixed(5)).join());
  });
  return parts.join('|');
};

const VARIANTS: Record<string, object[]> = {
  desk: [{}, { legs: 'drawers', height: 0.61 }],
  chair: [{}, { kind: 'wood' }],
  monitor: [{}, { design: 'off' }, { paper: 'dark', glow: true, tilt: 0 }],
  whiteboard: [{}, { wiped: 0.5, dim: true }],
  controlBox: [{}, { control: 'dial', value: 0 }, { control: 'lock', value: 1 }],
  laptop: [{}, { open: 0 }, { open: 60 }],
  cable: [{}, { state: 'free' }],
  noteWall: [{}, { content: 'charts', count: 5 }, { content: 'threads' }, { free: [0, 0.2, 0.3] }],
  mug: [{}, { steam: true }],
  plant: [{}, { kind: 'sword' }, { kind: 'small' }],
};

describe('props', () => {
  for (const [id, variants] of Object.entries(VARIANTS)) test(`${id} stands on the ground in every variant, and its touching points are part of it`, () => {
    for (const options of variants) {
      const { root, contacts = {}, grip, top } = make(id, options), box = new THREE.Box3().setFromObject(root);
      expect(box.min.y).toBeGreaterThan(-0.01);
      expect(box.min.y).toBeLessThan(0.02);
      if (top !== undefined) expect(box.max.y).toBeCloseTo(top, 1);
      const near = box.clone().expandByScalar(0.01);
      for (const [name, { at }] of [...Object.entries(contacts), ...(grip ? [['grip', { at: grip }] as const] : [])]) {
        let up: THREE.Object3D = at;
        while (up.parent) up = up.parent;
        expect(up, name).toBe(root);
        expect(near.containsPoint(at.getWorldPosition(new THREE.Vector3())), name).toBe(true);
      }
    }
  });

  test('the same seed gives the same prop, another seed another one', () => {
    for (const id of ['monitor', 'noteWall', 'cable', 'plant']) {
      expect(fingerprint(make(id, {}, 5).root)).toBe(fingerprint(make(id, {}, 5).root));
      expect(fingerprint(make(id, {}, 6).root)).not.toBe(fingerprint(make(id, {}, 5).root));
    }
  });
});

test('drawings repeat for a seed, change with it, and stay on their sheet', () => {
  for (const design of DESIGNS) for (const [width, height] of [[0.6, 0.38], [1.34, 0.89], [0.3, 0.2]] as const) {
    const draw = (seed: number) => drawing(design, { width, height, seed });
    expect(fingerprint(draw(3))).toBe(fingerprint(draw(3)));
    if (design !== 'off') expect(fingerprint(draw(4)), design).not.toBe(fingerprint(draw(3)));
    for (let seed = 1; seed <= 25; seed++) {
      const { min, max } = new THREE.Box3().setFromObject(draw(seed));
      expect(Math.max(-min.x, max.x), `${design} ${seed}`).toBeLessThanOrEqual(width / 2 + 1e-6);
      expect(Math.max(-min.y, max.y), `${design} ${seed}`).toBeLessThanOrEqual(height / 2 + 1e-6);
    }
  }
});

test('no window bar of the office stands behind his head, from any side', () => {
  for (const angle of [0, 40, -65, 70]) for (const [framing, shift, pitch] of [['full', 0, 12], ['waist', 0.18, 5], ['waist', -0.2, 9]] as const) {
    const { scene, camera, character } = buildStage(parseScene({
      mascot: 'placeholder', backdrop: 'office', camera: { angle, framing, pitch, zoom: 0.8, shift: [shift, 0] },
    }));
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const seen = (o: THREE.Object3D, box = new THREE.Box2()) => {
      const p = new THREE.Vector3();
      o.traverse((n) => {
        const g = (n as THREE.Mesh).geometry?.getAttribute('position');
        if (g) for (let i = 0; i < g.count; i++) { p.fromBufferAttribute(g, i).applyMatrix4(n.matrixWorld).project(camera); box.expandByPoint(new THREE.Vector2(p.x, p.y)); }
      });
      return box;
    };
    const head = seen(character.joints.head), bars: THREE.Object3D[] = [];
    scene.traverse((n) => { if (n.name === 'window bar') bars.push(n); });
    expect(bars.length).toBeGreaterThan(2);
    for (const b of bars) expect(seen(b).intersectsBox(head), `${angle} ${framing}`).toBe(false);
  }
});

describe('example scenes', () => {
  for (const file of readdirSync('scenes').filter((f) => f.startsWith('lib-'))) test(`${file}: hands reach what they should, and nothing hangs in the air`, () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const input = JSON.parse(readFileSync(`scenes/${file}`, 'utf8')) as SceneInput;
    const { scene } = buildStage(parseScene(input));
    expect(warn.mock.calls.flat()).toEqual([]);
    warn.mockRestore();
    scene.updateMatrixWorld(true);
    (input.props ?? []).forEach((p, i) => {
      if (p.hand) return;
      const place: THREE.Object3D[] = [];
      scene.traverse((n) => { if ((n.userData.drawnObject as { name: string } | undefined)?.name === `${p.id} ${i + 1}`) place.push(n); });
      const box = new THREE.Box3().setFromObject(place[0]!), at = place[0]!.getWorldPosition(new THREE.Vector3());
      expect(Math.abs(box.min.y - at.y), p.id).toBeLessThan(0.02);
      if (p.on === undefined) { expect(at.y).toBe(0); return; }
      // What stands on a desk stands on it entirely.
      const top = place[0]!.parent!, foot = new THREE.Box3(), v = new THREE.Vector3();
      place[0]!.traverse((n) => {
        const g = (n as THREE.Mesh).geometry?.getAttribute('position');
        if (g && !n.userData.footShadow) for (let k = 0; k < g.count; k++) { v.fromBufferAttribute(g, k).applyMatrix4(n.matrixWorld); if (v.y < at.y + 0.02) foot.expandByPoint(top.worldToLocal(v)); }
      });
      const desk = input.props!.find((d) => d.id === p.on)!.options as { width?: number; depth?: number } | undefined;
      expect(Math.max(-foot.min.x, foot.max.x), `${p.id} across`).toBeLessThan((desk?.width ?? 1.3) / 2);
      expect(Math.max(-foot.min.z, foot.max.z), `${p.id} deep`).toBeLessThan((desk?.depth ?? 0.6) / 2);
    });
  });
});
