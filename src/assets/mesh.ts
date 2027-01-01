import * as THREE from 'three';
import { z } from 'zod';

// Ready shapes, such as those of a free 3D model: points and faces in assets/meshes/<id>.json, which `asset import` writes.
// The file holds as little as possible. What makes it look drawn is worked out here: which faces are one round surface, and how it curves between them.

/** So that no model can hang the page. Models for games have a few hundred faces, and 20,000 are more than any picture shows. */
export const MOST = { faces: 20_000, looks: 24, reach: 60_000 } as const;
/** Faces that meet at less than this many degrees are one round surface. Where more than a few meet at one edge, there is none. */
const ROUND = 40, MEET = 8;

const whole = (most: number, least = 0) => z.int().min(least).max(most);
/** `points`: x, y, z after each other, in tenths of a millimetre. `faces`: for each look of the recipe, three points a face, against the clock as seen from outside. */
const meshSchema = z.strictObject({
  points: z.array(whole(MOST.reach, -MOST.reach)).min(9).max(MOST.faces * 9).refine((p) => p.length % 3 === 0, 'needs three numbers for each point'),
  faces: z.record(z.string().regex(/^[A-Za-z]\w{0,30}$/), z.array(whole(MOST.faces * 3)).min(3).refine((f) => f.length % 3 === 0, 'needs three points for each face')),
});
export type MeshFile = z.output<typeof meshSchema>;

/** As they stand in the files, by name. They are read when something uses them, so that one with mistakes harms no other. */
export const meshes = new Map<string, unknown>(Object.entries(import.meta.glob<unknown>('../../assets/meshes/*.json', { eager: true, import: 'default' })).map(([file, input]) => [file.slice(file.lastIndexOf('/') + 1, -'.json'.length), input]));
const known = new WeakMap<object, MeshFile>(), made = new WeakMap<MeshFile, Map<number, Piece[]>>();

/** One mesh, checked. Throws a plain message. */
export function meshOf(id: string): MeshFile {
  const input = meshes.get(id);
  if (!input || typeof input !== 'object') throw new Error(`there is no mesh "${id}"; use one of: ${[...meshes.keys()].join(', ') || 'none yet'}`);
  const before = known.get(input);
  if (before) return before;
  const { data, error } = meshSchema.safeParse(input), wrong = (why: string): never => { throw new Error(`the file assets/meshes/${id}.json has a mistake: ${why}; use "asset import" to write it again`); };
  if (!data) return wrong(`${error.issues[0]!.path.join('.') || 'it'}: ${error.issues[0]!.message}`);
  const lists = Object.values(data.faces), count = lists.reduce((n, f) => n + f.length / 3, 0);
  if (!count || count > MOST.faces || lists.length > MOST.looks) wrong(`it has ${count} faces in ${lists.length} looks, but may have 1 to ${MOST.faces} in at most ${MOST.looks}`);
  if (lists.some((f) => f.some((i) => i >= data.points.length / 3))) wrong('a face names a point that is not there');
  known.set(input, data);
  return data;
}

interface Piece { look: string; position: Float32Array; normal: Float32Array; index: number[] }
/** Its surfaces, one for each look. Every call gives new ones, which may be moved. `round`: faces that meet at less than so many degrees are one round surface. */
export function surfacesOf(id: string, round = ROUND): { look: string; geometry: THREE.BufferGeometry }[] {
  const file = meshOf(id), all = made.get(file) ?? new Map<number, Piece[]>();
  made.set(file, all);
  if (!all.has(round)) all.set(round, smoothed(file, round));
  return all.get(round)!.map(({ look, position, normal, index }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position.slice(), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal.slice(), 3));
    return { look, geometry: geometry.setIndex(index) };
  });
}

/** Parts of an edge after rounding: few for what is round already, so that the whole stays small. */
const partsOf = (faces: number): number => Math.max(1, Math.min(4, Math.floor(Math.sqrt(24_000 / faces))));

/**
 * Rounds a model made of few flat faces, as "PN triangles" do: each face becomes a small curved patch that only asks its own corners,
 * and bends the way their normals say. Where surfaces meet at a corner that is meant, such as the rim of a tin, the edge follows both of them, so it is round and sharp.
 */
function smoothed({ points, faces }: MeshFile, round: number): Piece[] {
  const at = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(points, i * 3).multiplyScalar(1e-4), P = Array.from({ length: points.length / 3 }, (_, i) => at(i));
  const corners = Object.values(faces).flat(), count = corners.length / 3, flat: THREE.Vector3[] = [], area: number[] = [], e = new THREE.Vector3();
  for (let f = 0; f < count; f++) {
    const [a, b, c] = [P[corners[f * 3]!]!, P[corners[f * 3 + 1]!]!, P[corners[f * 3 + 2]!]!], n = b.clone().sub(a).cross(e.subVectors(c, a));
    area.push(n.length());
    flat.push(n.normalize());
  }
  // Corners at one point belong together when their faces are one round surface: then they share a normal.
  const own = corners.map((_, i) => i), top = (i: number): number => { while (own[i] !== i) i = own[i] = own[own[i]!]!; return i; };
  /** The corners at which faces begin to walk along an edge, by the edge. `next`: the other end. */
  const edges = new Map<number, number[]>(), next = (c: number): number => (c % 3 === 2 ? c - 2 : c + 1), key = (a: number, b: number): number => Math.min(a, b) * P.length + Math.max(a, b), limit = Math.cos((round * Math.PI) / 180);
  corners.forEach((p, c) => { const k = key(p, corners[next(c)]!), list = edges.get(k); if (list) list.push(c); else edges.set(k, [c]); });
  for (const list of edges.values()) if (list.length <= MEET) for (const c of list) for (const d of list) {
    if (c >= d || corners[c] === corners[d] || !area[Math.floor(c / 3)] || !area[Math.floor(d / 3)] || flat[Math.floor(c / 3)]!.dot(flat[Math.floor(d / 3)]!) < limit) continue;
    own[top(c)] = top(next(d));
    own[top(next(c))] = top(d);
  }
  // Large faces count more, so that a narrow bevel does not bend the flat side next to it.
  const sum = new Map<number, THREE.Vector3>();
  corners.forEach((p, c) => {
    const f = Math.floor(c / 3), a = P[corners[next(c)]!]!.clone().sub(P[p]!), b = P[corners[next(next(c))]!]!.clone().sub(P[p]!), n = sum.get(top(c)) ?? new THREE.Vector3();
    sum.set(top(c), n.addScaledVector(flat[f]!, (area[f] ? a.angleTo(b) : 0) * area[f]!));
  });
  for (const n of sum.values()) n.normalize();
  const normal = (c: number): THREE.Vector3 => sum.get(top(c))!;

  /** Where an edge wants to go from one of its ends: a third of its length along the surface, or along both where two meet. All faces at the edge must get the same answer, or a gap opens. */
  const pulls = new Map<number, [low: THREE.Vector3, high: THREE.Vector3]>(), cross = new THREE.Vector3();
  const pull = (c: number): [near: THREE.Vector3, far: THREE.Vector3] => {
    const d = next(c), a = corners[c]!, b = corners[d]!, k = key(a, b);
    let both = pulls.get(k);
    if (!both) pulls.set(k, both = [Math.min(a, b), Math.max(a, b)].map((from) => {
      const way = P[from === a ? b : a]!.clone().sub(P[from]!), long = way.length(), all = [...new Set(edges.get(k)!.map((x) => top(corners[x] === from ? x : next(x))))].sort((x, y) => x - y).map((x) => sum.get(x)!);
      let along: THREE.Vector3 | undefined, most = 0.1;
      if (all.length <= MEET) for (const [i, m] of all.entries()) for (const n of all.slice(i + 1)) if (cross.crossVectors(m, n).length() > most) { most = cross.length(); along = cross.clone().normalize(); }
      along = along ? along.multiplyScalar(Math.sign(along.dot(way)) || 1) : way.clone().addScaledVector(all[0]!, -way.dot(all[0]!)).normalize();
      // An edge that would have to turn sharply is no curve.
      return P[from]!.clone().add(along.dot(way) > 0.6 * long ? along.multiplyScalar(long / 3) : way.divideScalar(3));
    }) as [THREE.Vector3, THREE.Vector3]);
    return a < b ? both : [both[1], both[0]];
  };

  const n = partsOf(count), out: Piece[] = [], spot = new THREE.Vector3(), up = new THREE.Vector3();
  let c = 0;
  for (const [look, list] of Object.entries(faces)) {
    const position: number[] = [], normals: number[] = [], index: number[] = [];
    for (const end = c + list.length; c < end; c += 3) {
      if (!area[c / 3]) continue;
      const [a, b, d] = [c, c + 1, c + 2].map((i) => P[corners[i]!]!) as [THREE.Vector3, THREE.Vector3, THREE.Vector3], [na, nb, nd] = [normal(c), normal(c + 1), normal(c + 2)];
      const [ab, ba] = pull(c), [bd, db] = pull(c + 1), [da, ad] = pull(c + 2), middle = new THREE.Vector3();
      for (const p of [ab, ba, bd, db, da, ad]) middle.addScaledVector(p, 1 / 4);
      for (const p of [a, b, d]) middle.addScaledVector(p, -1 / 6);
      const from = position.length / 3, row = (i: number): number => from + (i * (i + 1)) / 2;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= i; j++) {
        // u, v and w are the shares of a, b and d.
        const u = 1 - i / n, w = j / n, v = i / n - w;
        spot.set(0, 0, 0).addScaledVector(a, u ** 3).addScaledVector(b, v ** 3).addScaledVector(d, w ** 3).addScaledVector(middle, 6 * u * v * w);
        for (const [p, k] of [[ab, u * u * v], [ba, u * v * v], [bd, v * v * w], [db, v * w * w], [da, w * w * u], [ad, w * u * u]] as const) spot.addScaledVector(p, 3 * k);
        up.set(0, 0, 0).addScaledVector(na, u).addScaledVector(nb, v).addScaledVector(nd, w).normalize();
        position.push(spot.x, spot.y, spot.z);
        normals.push(up.x, up.y, up.z);
        if (i && j) index.push(row(i - 1) + j - 1, row(i) + j - 1, row(i) + j);
        if (i && j && j < i) index.push(row(i - 1) + j - 1, row(i) + j, row(i - 1) + j);
      }
    }
    out.push({ look, position: new Float32Array(position), normal: new Float32Array(normals), index });
  }
  return out;
}
