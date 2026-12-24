import { expect, test } from 'vitest';
import { parseScene } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';

test('a scene needs only a mascot', () => {
  const spec = parseScene({ mascot: 'placeholder' });
  expect(spec).toMatchObject({ pose: 'stand', face: 'neutral', size: [1080, 1080], t: 0, camera: { angle: 'front', framing: 'full', pitch: 12 } });
});

test('every problem is reported at once, with its place', () => {
  const bad = {
    pose: { joints: { elbowQ: [0, 0, 0], kneeL: [1, 2] } }, camera: { angle: 'sidee' }, background: 'red', colour: 1,
  };
  let message = '';
  try { parseScene(bad); } catch (e) { message = (e as Error).message; }
  for (const part of ['mascot:', '"elbowQ"', 'pose.joints.kneeL', 'camera.angle: must be degrees or one of: front', 'background: must be a colour', '"colour"']) {
    expect(message).toContain(part);
  }
});

test('an unknown name lists what exists', () => {
  expect(() => buildStage(parseScene({ mascot: 'nobody' }))).toThrow(/nobody.*placeholder/s);
  expect(() => buildStage(parseScene({ mascot: 'placeholder', pose: 'fly' }))).toThrow(/fly.*stand/s);
  expect(() => buildStage(parseScene({ mascot: 'placeholder', props: [{ id: 'desk', hand: 'L' }] }))).toThrow(/no grip/);
});
