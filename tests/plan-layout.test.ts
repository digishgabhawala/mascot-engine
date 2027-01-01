import * as THREE from 'three';
import { expect, test } from 'vitest';
import '../src/engine/registry.ts';
import { bodyOf, place, propThing, type Region } from '../src/plan/layout.ts';
import { moved, type Eye } from '../src/plan/spots.ts';

// Seen straight from the front, from far away. A parcel is 0.44 m wide and stands in the middle.
const eye: Eye = { right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), back: new THREE.Vector3(0, 0, 1), middle: new THREE.Vector3(0, 0.5, 0), far: 20 };
const parcel = { id: 'parcel', options: {}, seed: 1 }, at = new THREE.Vector3();
const there = bodyOf(eye, 'parcel', 'thing', moved(propThing(parcel, 0).thing, at), { at });
const best = (spots: Region['spots']) => place(eye, [there], parcel, { spots, y: 0, yaw: 0 })?.body.at.toArray();

test('two things do not run into each other', () => {
  expect(best([[0.1, 0, 0], [0.6, 0, 1]])).toEqual([0.6, 0, 0]);
});
test('outlines that only just meet are avoided, whether they touch or overlap a little', () => {
  expect(best([[0.46, -0.6, 0], [0.54, -0.6, 0.12]])).toEqual([0.54, 0, -0.6]);
  expect(best([[0.43, -0.6, 0], [0.54, -0.6, 0.12]])).toEqual([0.54, 0, -0.6]);
});
test('what would be hidden is not placed there', () => {
  expect(best([[0, -0.6, 0]])).toBeUndefined();
});
test('the middle of a thing stays in sight, also where it is hollow', () => {
  // A parcel as high as the opening of the pipe: the pipe goes to one side.
  const pipe = { id: 'pipe', options: {}, seed: 1 }, up = new THREE.Vector3(0, 0.35, 0), high = bodyOf(eye, 'parcel', 'thing', moved(propThing(parcel, 0).thing, up), { at: up });
  expect(place(eye, [high], pipe, { spots: [[0, -0.8, 0], [0.9, -0.8, 0.3]], y: 0, yaw: 0, hidden: 1 })!.body.at.x).toBe(0.9);
});
