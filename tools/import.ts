import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Dots } from '../src/assets/model.ts';
import type { Wanted } from '../src/assets/import.ts';
import { withLibrary } from './library.ts';
import { readPng } from './png.ts';

/** Bytes of a model, and of a picture next to it. */
const LARGEST = 20e6;

/** "Food Kit by Kenney, CC0, https://kenney.nl/assets/food-kit" in its three parts. The name may hold commas itself. */
export function readSource(text: string | undefined): Wanted['source'] {
  const parts = (text ?? '').split(',').map((s) => s.trim()), address = parts.pop() ?? '', licence = parts.pop() ?? '', name = parts.join(', ');
  if (!name || !licence || !/^https?:\/\/[^\s/]+\.\S+$/.test(address)) throw new Error('--source needs name, licence and address, such as "Food Kit by Kenney, CC0, https://kenney.nl/assets/food-kit"');
  return { name, licence, address };
}

/** The picture a model names. It must lie in the folder of the model or below: the name comes from a file that anybody may have written. */
export function pictureNextTo(model: string, from: string): Dots {
  let name = from;
  try { name = decodeURIComponent(from); } catch { /* as it is */ }
  const folder = dirname(resolve(model)), file = resolve(folder, name), inside = relative(folder, file);
  if (/^[a-z][a-z\d+.-]*:/i.test(name) || isAbsolute(name) || inside.startsWith('..') || isAbsolute(inside)) throw new Error(`The model takes its colours from "${name.slice(0, 100)}", which is not in its folder; export it with its pictures inside`);
  const found = statSync(file, { throwIfNoEntry: false });
  if (!found?.isFile()) throw new Error(`The model takes its colours from "${name.slice(0, 100)}", but there is no such file next to it`);
  if (found.size > LARGEST) throw new Error(`The picture "${name.slice(0, 100)}" is too large`);
  return readPng(readFileSync(file));
}

/** Writes the mesh and a first recipe. A recipe that is there already is somebody's work and stays. */
export async function importFile(model: string, wanted: Wanted): Promise<{ recipe: string; mesh: string; says: string }> {
  const { id } = wanted, root = fileURLToPath(new URL('..', import.meta.url)), recipe = resolve(root, `assets/${id}.json`), mesh = resolve(root, `assets/meshes/${id}.json`);
  if (!/^[a-z][A-Za-z\d]{0,30}$/.test(id)) throw new Error(`--id needs one word of letters and digits that begins small, such as birthdayCake, got "${id}"`);
  for (const file of [recipe, mesh]) if (await stat(file).catch(() => undefined)) throw new Error(`${relative(root, file)} is there already; choose another --id, or remove it first`);
  const size = (await stat(model).catch(() => { throw new Error(`Cannot read the file ${model}`); })).size;
  if (size > LARGEST) throw new Error(`${model} is ${(size / 1e6).toFixed(0)} MB, too large: at most ${LARGEST / 1e6} MB`);
  const bytes = await readFile(model), made = await withLibrary(async (load) => {
    const { importModel } = await load<typeof import('../src/assets/import.ts')>('/src/assets/import.ts'), { pretty } = await load<typeof import('../src/check/finding.ts')>('/src/check/finding.ts');
    const { mesh: shape, recipe: first } = importModel(bytes, (from) => (typeof from === 'string' ? pictureNextTo(model, from) : readPng(from)), wanted);
    return { shape, text: `${pretty(first)}\n` };
  });
  await mkdir(dirname(mesh), { recursive: true });
  const { points, faces } = made.shape, text = `{\n"points": ${JSON.stringify(points)},\n"faces": {\n${Object.entries(faces).map(([look, list]) => `${JSON.stringify(look)}: ${JSON.stringify(list)}`).join(',\n')}\n}}\n`;
  await writeFile(mesh, text);
  await writeFile(recipe, made.text);
  return { recipe: relative(root, recipe), mesh: relative(root, mesh), says: `${Object.values(faces).reduce((n, f) => n + f.length / 3, 0)} faces in ${Object.keys(faces).length} looks, ${(text.length / 1000).toFixed(1)} kB` };
}
