import * as THREE from 'three';
import { expect, test, vi } from 'vitest';
import { defineBackdrop, defineProp, z, type View } from '../src/engine/kit.ts';
import { registry } from '../src/engine/registry.ts';
import { parseScene, type SceneInput } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';
import { roundedBox } from '../src/shapes/index.ts';
import { surface } from '../src/engine/surface.ts';

// Plain test pieces, so these tests do not depend on how the real props look.
const box = (w: number, h: number, d: number) => {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(roundedBox(w, h, d, 0.005).translate(0, h / 2, 0), surface({ color: '#888888' })));
  return root;
};
const point = (root: THREE.Object3D, x: number, y: number, z: number) => {
  const at = new THREE.Object3D();
  at.name = 'contact';
  at.position.set(x, y, z);
  root.add(at);
  return at;
};
const followed: { L: THREE.Vector3; R: THREE.Vector3 }[] = [];
for (const def of [
  defineProp({
    id: 'test-table', options: z.strictObject({ height: z.number().min(0.3).default(0.7) }),
    create: ({ height }) => ({ root: box(1.2, height, 0.6), top: height }),
  }),
  defineProp({
    id: 'test-screen',
    create() { const root = box(0.6, 0.6, 0.04); return { root, contacts: { screen: { at: point(root, 0, 0.35, 0.02), area: [0.25, 0.2] } } }; },
  }),
  defineProp({
    id: 'test-knob',
    create() { const root = box(0.2, 0.2, 0.2); return { root, contacts: { knob: { at: point(root, 0, 0.2, 0) } } }; },
  }),
  defineProp({ id: 'test-rope', create: () => ({ root: box(0.1, 0.1, 0.1), follow: ({ L, R }) => { followed.push({ L: L.at, R: R.at }); } }) }),
]) registry.props.set(def.id, def);

const build = (scene: Omit<SceneInput, 'mascot'>) => {
  const stage = buildStage(parseScene({ mascot: 'placeholder', ...scene }));
  stage.scene.updateMatrixWorld(true);
  const contacts: THREE.Vector3[] = [];
  stage.scene.traverse((n) => { if (n.name === 'contact') contacts.push(n.getWorldPosition(new THREE.Vector3())); });
  const hand = (side: 'L' | 'R') => stage.character.grips[side].getWorldPosition(new THREE.Vector3());
  return { ...stage, contacts, hand };
};

test('a prop standing on another starts from the middle of its top and turns with it', () => {
  const { contacts } = build({ props: [
    { id: 'test-table', position: [1, 0, 2], rotation: [0, 90, 0], options: { height: 0.5 } },
    { id: 'test-knob', on: 'test-table', position: [0.3, 0, 0] },
  ] });
  expect(contacts[0]!.x).toBeCloseTo(1);
  expect(contacts[0]!.y).toBeCloseTo(0.7);
  expect(contacts[0]!.z).toBeCloseTo(1.7);
});

test('a screen slides along the table until the fingertip touches it, and stays on the table', () => {
  const { scene, contacts, character } = build({
    pose: 'point', position: [0.2, 0, 0.1], turn: 20,
    props: [{ id: 'test-table', position: [0, 0, 0.6] }, { id: 'test-screen', on: 'test-table', rotation: [0, 200, 0], meet: { to: 'fingerR', spot: [0.5, 0] } }],
  });
  const c = scene.getObjectByName('contact')!;
  // The nearest place on the screen's plane to any point of the hand is the fingertip itself.
  const normal = new THREE.Vector3(0, 0, 1).transformDirection(c.matrixWorld);
  let nearest = Infinity;
  const p = new THREE.Vector3(), at = new THREE.Vector3();
  character.joints.wristR.traverse((n) => {
    const g = (n as THREE.Mesh).geometry?.getAttribute('position');
    if (g) for (let i = 0; i < g.count; i++) {
      const d = p.fromBufferAttribute(g, i).applyMatrix4(n.matrixWorld).sub(contacts[0]!).dot(normal);
      if (d < nearest) { nearest = d; at.copy(p); }
    }
  });
  expect(Math.abs(nearest)).toBeLessThan(0.02);
  const across = new THREE.Vector3(1, 0, 0).transformDirection(c.matrixWorld);
  expect(at.dot(across)).toBeCloseTo(0.125, 1); // half of the half-width to the right
  expect(contacts[0]!.y).toBeCloseTo(0.7 + 0.35);
});

test('for a single point the prop comes below the hand and the hand closes the gap', () => {
  const { contacts, hand } = build({
    pose: 'hold', props: [{ id: 'test-table', position: [0, 0, 0.6], options: { height: 0.6 } }, { id: 'test-knob', on: 'test-table', meet: 'handR' }],
  });
  expect(contacts[0]!.y).toBeCloseTo(0.8);
  expect(hand('R').distanceTo(contacts[0]!)).toBeLessThan(0.01);
});

test('things that bend are told where both hands are', () => {
  followed.length = 0;
  const { hand } = build({ pose: 'hold', props: [{ id: 'test-rope', position: [0, 0.5, 0] }] });
  const last = followed.at(-1)!;
  expect(last.R.distanceTo(hand('R').sub(new THREE.Vector3(0, 0.5, 0)))).toBeLessThan(0.001);
  expect(last.L.distanceTo(hand('L').sub(new THREE.Vector3(0, 0.5, 0)))).toBeLessThan(0.001);
});

test('mistakes in props name the place and what is allowed', () => {
  expect(() => build({ props: [{ id: 'test-table', options: { height: 0.1, wide: 2 } }] })).toThrow(/props\[0\]\.options.*height.*props\[0\]\.options.*"wide"/s);
  expect(() => build({ props: [{ id: 'test-knob', options: { a: 1 } }] })).toThrow(/props\[0\]\.options.*"a"/);
  expect(() => build({ props: [{ id: 'test-knob', on: 'test-table' }] })).toThrow(/props\[0\]\.on.*test-table/);
  expect(() => build({ props: [{ id: 'test-table', meet: 'handR' }] })).toThrow(/test-table.*no contact/);
  expect(() => build({ props: [{ id: 'test-knob', meet: { to: 'handR', at: 'lid' } }] })).toThrow(/lid.*knob/);
});

test('a hand that cannot get there says so', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  build({ pose: 'stand', props: [{ id: 'test-knob', position: [0, 2.6, 0], meet: 'handR' }] });
  expect(warn.mock.calls.flat().join()).toMatch(/handR.*test-knob/);
  warn.mockRestore();
});

test('a place knows where head and picture edges are, at any depth', () => {
  let view: View | undefined;
  registry.backdrops.set('test-place', defineBackdrop({
    id: 'test-place', options: z.strictObject({ light: z.enum(['day', 'evening']).default('day') }),
    create({ light }, seen) { view = seen.view; return { root: new THREE.Group(), background: light === 'day' ? '#ffffff' : '#222222' }; },
  }));
  const stage = build({ backdrop: { id: 'test-place', options: { light: 'evening' } }, camera: { angle: 40, framing: 'waist' }, position: [0.5, 0, 0] });
  expect(stage.background).toBe('#222222');
  const head = view!.head(0), wall = view!.head(-2), near = view!.frame(0), far = view!.frame(-2);
  expect(Math.abs(head.x)).toBeLessThan(0.1);
  expect(head.y).toBeGreaterThan(1.2);
  expect(wall.y).toBeLessThan(head.y - 0.2); // the camera looks down, so what is behind the head is lower
  expect(wall.r).toBeGreaterThan(head.r);
  expect(far.right - far.left).toBeGreaterThan(near.right - near.left);
  expect(near.top).toBeGreaterThan(head.y);
});
