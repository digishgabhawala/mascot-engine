import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { registry } from '../src/engine/registry.ts';
import { parseScene } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';
import { fingerprint } from './made.ts';

// The studio and the meeting room. Shapes that catch the eye (lamps, screen, bars, accents) are named `strong`.
const PLACES: Record<string, object[]> = {
  studio: ['sun', 'arch', 'hills', 'sweep', 'pebble'].map((shape) => ({ shape })),
  meetingRoom: [{}, { light: 'evening' }],
};
const VIEWS: [angle: number, framing: string, shift: number, pitch: number, zoom: number][] = [
  [0, 'full', 0, 8, 1], [35, 'full', 0.1, 12, 1.1], [-65, 'waist', -0.2, 9, 0.8], [-12, 'waist', 0.13, 6, 1], [70, 'waist', 0.2, 5, 0.75], [10, 'closeup', 0, 4, 1],
];

describe('places', () => {
  for (const [id, variants] of Object.entries(PLACES)) {
    test(`${id}: nothing strong stands behind his head, from any side`, () => {
      let found = 0;
      for (const options of variants) for (const [angle, framing, shift, pitch, zoom] of VIEWS) {
        const { scene, camera, character } = buildStage(parseScene({ mascot: 'placeholder', backdrop: { id, options: { ...options } }, camera: { angle, framing: framing as 'full', pitch, zoom, shift: [shift, 0] } }));
        scene.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        const p = new THREE.Vector3(), seen = (o: THREE.Object3D): THREE.Box2 => {
          const box = new THREE.Box2();
          o.traverse((n) => {
            const g = (n as THREE.Mesh).geometry?.getAttribute('position');
            if (g) for (let i = 0; i < g.count; i++) { p.fromBufferAttribute(g, i).applyMatrix4(n.matrixWorld).project(camera); box.expandByPoint(new THREE.Vector2(p.x, p.y)); }
          });
          return box;
        };
        const head = seen(character.joints.head);
        scene.traverse((n) => { if (n.name === 'strong') { found++; expect(seen(n).intersectsBox(head), `${id} ${JSON.stringify(options)} ${angle} ${framing}`).toBe(false); } });
      }
      expect(found).toBeGreaterThan(5);
    });

    test(`${id}: every choice can be built, and a seed always gives the same place`, () => {
      const def = registry.backdrops.get(id)!, view = { head: () => ({ x: 0, y: 1.5, r: 0.25 }), frame: () => ({ left: -1.2, right: 1, bottom: 0, top: 2 }) };
      const build = (options: object, seed: number) => { const made = def.create(def.options.parse(options) as never, { seed, view }); return 'root' in made ? made : { root: made as THREE.Object3D, background: undefined }; };
      for (const options of [...variants, { foreground: 'left' }, { foreground: 'right', light: 'evening' }]) expect(fingerprint(build(options, 3).root)).toBe(fingerprint(build(options, 3).root));
      expect(build({ light: 'evening' }, 3).background).not.toBe(build({}, 3).background);
      expect(new Set([1, 2, 3, 4].map((seed) => build({}, seed).background)).size).toBeGreaterThan(2);
    });
  }
});
