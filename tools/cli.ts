import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { SceneInput } from '../src/engine/scene.ts';
import type { Quality } from '../src/engine/style.ts';
import type { Result } from '../src/page/headless.ts';
import type { Cell } from '../src/page/draw.ts';
import type { Finding } from '../src/check/index.ts';
import { openEngine, type Engine } from './browser.ts';
import { encode } from './encode.ts';
import { importFile, readSource } from './import.ts';
import { withLibrary } from './library.ts';
import { ollama, plan, readApproved, readCards } from './draw.ts';

const HELP = `Usage: npm run <command> -- <arguments> [options]

  render <scene.json>               one scene to one PNG
  turnaround <mascot>               front, three-quarter, side and back on one sheet
  sheet <scene.json> [more...]      many scenes on one labelled sheet
  sheet --mascot <id> --poses all   or --faces all, --hands all, or a list: --poses stand,point
  props [id...]                     props by themselves, each from the front, three-quarter and side
  compare <scene.json> <image.png>  render, reference and 50% overlay at the same height
  loop <scene.json>                 a moving scene to an MP4 (1080 x 1080, 24 pictures a second)
  strip <scene.json>                pictures of a moving scene side by side, to judge it without watching
  slides <list.json>                a list of scenes to numbered PNGs and one PDF
  check <scene.json> [more...]      what is wrong with scenes, measured without drawing them; ends with 1 if there are errors
  asset check [file.json...]        what is wrong with assets: the file, floating or hidden parts, size, grip, contacts and the ways to use it; without a file, all
  asset show <file.json>            an asset from three sides, small, and with Dev as its card says. See docs/ASSETS.md
  asset schema                      the contract of an asset file, as a JSON schema; -o asset.schema.json saves it
  asset import <file.glb>           a free 3D model becomes an asset: its shape in assets/meshes, and a first recipe to go on from
  asset sketch <file.json...>       a thing described in a few parts, as a small text model can, becomes a recipe; --guide says how to describe one
  draw <words>                      a picture from words: a text model picks an approved scene and changes its details
  menu                              one page with everything a scene may use, for a text model; -o writes it to a file
  moves                             the menu of named moves, as JSON: what each is for, what it needs, how long it takes

Options for all
  -o, --out <file>     where to write (default: out/<name>.png)
  --cpu                draw in software, no graphics card needed (default: --gpu)
  --set <key=value>    change the scene, repeatable: --set camera.angle=side --set pose=walk --set t=0.25
  --crop x,y,w,h       keep only this part of the finished picture
  --zoom <n>           enlarge every pixel n times, to inspect lines
  --quality <name>     draft (fast), film (what loops use), normal, or fine (slow, smoothest lines)

turnaround   --pose <name>  --face <name>  --height <px> (900)
             --angles front,side,...  names, degrees, or body/head degrees such as 70/55
sheet        --columns <n>  --cell <px> (420)
props        --angles 0,35,90  --cell <px> (420)  --with '{"control":"dial"}'  options of the prop
             A name may carry options itself: 'controlBox{"control":"dial"}'
compare      --height <px> (900)  --fit   crop both to their figure first (plain backgrounds only)
loop         --gif   also a GIF, --gif-size <px> (540)   --fps <n> (24)   --strip   also a strip, next to it
             --twos   12 drawings a second, each shown twice, as in many cartoons: half the time
strip        --every <n> (3)  --cell <px> (260)  --columns <n> (8)  --from <s>  --to <s>
             --paths   pictures laid over each other, with the paths and speeds of head and hands
slides       -o <folder> (out/<name>)
check        --json   for programs: { ok, scenes, findings }. Also for asset check
find         --schema   the JSON schema of a plan instead, with the names of the assets that were found
plan         -o <file> (out/<name>.scene.json)  --seed <n>  another number gives another room   --json   for programs: { ok, scene, mistakes }
asset show   --with '{"color":"blue"}'  options of the asset   --cell <px> (420)   --ways  Dev in every way on its card
asset sketch -o <file> (out/<name>.json)   --guide   what a model must know   --schema   the form of its answer   --json   for programs: { ok, recipe, mistakes, findings }
asset import --id <name>  --height <metres>  --source "<name, licence, address>"  who made it and how it may be used
draw         --model <name>  --llm <url> (http://127.0.0.1:11434)  an Ollama model
             --seed <n>  another number gives another try. Also writes the scene, next to the picture`;

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', short: 'o' }, cpu: { type: 'boolean' }, gpu: { type: 'boolean' }, set: { type: 'string', multiple: true },
    crop: { type: 'string' }, zoom: { type: 'string' }, quality: { type: 'string' }, pose: { type: 'string' }, face: { type: 'string' },
    height: { type: 'string' }, id: { type: 'string' }, source: { type: 'string' }, angles: { type: 'string' }, columns: { type: 'string' }, cell: { type: 'string' }, fit: { type: 'boolean' },
    model: { type: 'string' }, llm: { type: 'string' }, seed: { type: 'string' },
    json: { type: 'boolean' }, schema: { type: 'boolean' }, guide: { type: 'boolean' }, with: { type: 'string' }, ways: { type: 'boolean' }, title: { type: 'string' },
    gif: { type: 'boolean' }, 'gif-size': { type: 'string' }, fps: { type: 'string' }, strip: { type: 'boolean' }, twos: { type: 'boolean' }, every: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, paths: { type: 'boolean' },
    mascot: { type: 'string' }, poses: { type: 'string' }, faces: { type: 'string' }, hands: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  },
});

const number = (name: string, text: string | undefined, otherwise: number): number => {
  if (text === undefined) return otherwise;
  const n = Number(text);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`--${name} needs a number above zero, got "${text}"`);
  return n;
};
const need = (what: string, value: string | undefined): string => {
  if (!value) throw new Error(`Missing ${what}.\n\n${HELP}`);
  return value;
};

/** Applies --set key=value. The value is read as JSON when it can be, else as text. */
function change(scene: SceneInput): SceneInput {
  for (const item of o.set ?? []) {
    const at = item.indexOf('=');
    if (at < 1) throw new Error(`--set needs key=value, got "${item}"`);
    const keys = item.slice(0, at).split('.'), text = item.slice(at + 1);
    let value: unknown = text;
    try { value = JSON.parse(text); } catch { /* plain text */ }
    let node = scene as unknown as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) node = (typeof node[k] === 'object' && node[k] !== null ? node[k] : (node[k] = {})) as Record<string, unknown>;
    node[keys.at(-1)!] = value;
  }
  return scene;
}

/** 'side', '45', or '70/55': the body seen from 70 degrees and the head from 55. */
function viewOf(text: string): Pick<SceneInput, 'camera' | 'headTurn'> {
  const [body, head] = text.split('/').map(Number) as [number, number | undefined];
  if (Number.isNaN(body)) return { camera: { angle: text as 'front' } };
  if (head !== undefined && !Number.isFinite(head)) throw new Error(`--angles: "${text}" should look like 70/55`);
  return { camera: { angle: body }, ...(head === undefined ? {} : { headTurn: body - head }) };
}

/** Bytes of a scene or an asset. They are written by hand or by a model, so more is a mistake. */
const LARGEST = 1e6;
async function readJson(file: string): Promise<unknown> {
  const lost = (): never => { throw new Error(`Cannot read the file ${file}`); }, { size } = await stat(file).catch(lost);
  if (size > LARGEST) throw new Error(`${file} is ${(size / 1e6).toFixed(1)} MB, too large: at most ${LARGEST / 1e6} MB`);
  const text = await readFile(file, 'utf8').catch(lost);
  try { return JSON.parse(text) as unknown; } catch (e) { throw new Error(`${file} is not valid JSON: ${(e as Error).message}`); }
}
const readScene = async (file: string): Promise<SceneInput> => change(await readJson(file) as SceneInput);
const nameOf = (file: string): string => basename(file, extname(file));
const readOptions = (text: string): Record<string, unknown> => { try { return JSON.parse(text) as Record<string, unknown>; } catch { throw new Error(`Options must be JSON, got ${text}`); } };

const ms = (n: number) => `${Math.round(n)} ms`;
const mode = () => (o.cpu ? 'CPU' : 'GPU');
/** Opens the engine, does the work, and always closes it again. */
async function withEngine(work: (engine: Engine) => Promise<void>): Promise<void> {
  const engine = await openEngine(o.cpu ? 'cpu' : 'gpu');
  try { await work(engine); } finally { await engine.close(); }
}
const seconds = (name: 'from' | 'to') => { if (o[name] === undefined) return {}; const n = Number(o[name]); if (!Number.isFinite(n) || n < 0) throw new Error(`--${name} needs seconds, got "${o[name]}"`); return { [name]: n }; };
const stripOptions = () => ({ every: number('every', o.every, 3), cell: number('cell', o.cell, o.paths ? 640 : 260), ...(o.columns ? { columns: number('columns', o.columns, 1) } : {}), ...seconds('from'), ...seconds('to') });

async function save(name: string, work: (engine: Engine) => Promise<Result>): Promise<void> {
  const start = performance.now();
  const engine = await openEngine(o.cpu ? 'cpu' : 'gpu');
  try {
    const ready = performance.now();
    const r = await work(engine);
    const file = resolve(o.out ?? `out/${name}.png`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(r.png, 'base64'));
    console.log(`${file}  ${r.width}x${r.height}`);
    console.log(`build ${ms(r.buildMs)}, draw ${ms(r.drawMs)}, browser start ${ms(ready - start)}, total ${ms(performance.now() - start)}  [${o.cpu ? 'CPU' : 'GPU'}: ${engine.driver}]`);
  } finally { await engine.close(); }
}

/** Checks scenes or assets one after another. A file that cannot be read is a fault of that file, not of the run. */
async function check(files: string[], kind: 'scenes' | 'assets' = 'scenes'): Promise<void> {
  const findings: (Finding & { scene: string })[] = [], counted = (n: number, what: string) => (n ? [`${n} ${what}${n > 1 ? 's' : ''}`] : []);
  await withLibrary(async (load) => {
    const test = kind === 'scenes' ? (await load<typeof import('../src/check/index.ts')>('/src/check/index.ts')).checkScene : undefined, whole = test ? undefined : (await load<typeof import('../src/check/ways.ts')>('/src/check/ways.ts')).checkWhole;
    for (const scene of files) {
      const broken = (e: Error): Finding[] => [{ level: 'error', check: 'file', what: 'file', problem: `the check could not finish: ${e.message}`, try: 'leave out the last thing that was added' }];
      const own = await readJson(scene).then((v) => { try { return test ? test(change(v as SceneInput)) : whole!(nameOf(scene), v); } catch (e) { return broken(e as Error); } }, (e: Error): Finding[] => [{ level: 'error', check: 'file', what: 'scene', problem: e.message.replace(`${scene} is`, 'the file is'), try: /^Cannot read/.test(e.message) ? 'check the name of the file' : /too large/.test(e.message) ? 'use repeat and values, or make two files' : test ? 'write one JSON object, such as {"mascot": "dev", "pose": "stand"}' : 'write one JSON object, as in docs/ASSETS.md' }]);
      findings.push(...own.map((f) => ({ scene, ...f })));
      if (o.json) continue;
      const errors = own.filter((f) => f.level === 'error').length;
      console.log(`${scene}: ${[...counted(errors, 'error'), ...counted(own.length - errors, 'warning')].join(', ') || 'ok'}`);
      for (const f of own) console.log(`  ${f.level.padEnd(7)}  ${f.check}: ${(f.check === 'file' || !test) && f.what !== 'scene' ? `${f.what}: ` : ''}${f.problem}${f.at === undefined ? '' : ` (worst at ${f.at} s)`}\n           try: ${f.try}`);
    }
  });
  const ok = !findings.some((f) => f.level === 'error');
  if (o.json) console.log(JSON.stringify({ ok, [kind]: files, findings }, null, 2));
  if (!ok) process.exitCode = 1;
}

/** Plans in words to scene files. What is wrong with a plan is said in words too, so that whoever wrote it can correct it. */
async function plans(files: string[]): Promise<void> {
  const seed = o.seed === undefined ? 1 : Math.round(number('seed', o.seed, 1)), all: { ok: boolean; plan: string; scene?: string; mistakes: Finding[]; warnings: Finding[] }[] = [];
  await withLibrary(async (load) => {
    const { makeScene } = await load<typeof import('../src/plan/scene.ts')>('/src/plan/scene.ts');
    for (const file of files) {
      const start = performance.now(), { scene, mistakes, warnings, tries } = makeScene(await readJson(file), seed), to = resolve(files.length === 1 && o.out ? o.out : `${o.out ?? 'out'}/${nameOf(file)}.scene.json`);
      if (scene) { await mkdir(dirname(to), { recursive: true }); await writeFile(to, `${JSON.stringify(scene, null, 2)}\n`); }
      all.push({ ok: !!scene, plan: file, ...(scene ? { scene: to } : {}), mistakes, warnings });
      if (o.json) continue;
      console.log(scene ? `${to}  ${ms(performance.now() - start)}, ${tries} ${tries === 1 ? 'try' : 'tries'}` : `${file}: this plan cannot be drawn`);
      for (const f of mistakes) console.log(`  ${f.what}: ${f.problem}\n    try: ${f.try}`);
      for (const f of warnings) console.log(`  worth a look: ${f.problem}`);
    }
  });
  if (o.json) console.log(JSON.stringify(all.length === 1 ? all[0] : all, null, 2));
  if (all.some((p) => !p.ok)) process.exitCode = 1;
}

/** Sketches to recipes. Mistakes are said in the words of the sketch, so that the model that wrote it can correct them. */
async function sketches(files: string[]): Promise<void> {
  const all: { ok: boolean; sketch: string; recipe?: string; mistakes: Finding[]; findings: Finding[] }[] = [];
  await withLibrary(async (load) => {
    const { makeAsset } = await load<typeof import('../src/sketch/make.ts')>('/src/sketch/make.ts'), { pretty } = await load<typeof import('../src/check/finding.ts')>('/src/check/finding.ts'), { RecipeError } = await load<typeof import('../src/assets/recipe.ts')>('/src/assets/recipe.ts');
    for (const file of files) {
      const input = await readJson(file), to = resolve(files.length === 1 && o.out ? o.out : `${o.out ?? 'out'}/${nameOf(file).replace(/\.sketch$/, '')}.json`);
      if (to === resolve(file)) throw new Error(`${file} would be written over; name another file with -o`);
      try {
        const { recipe, findings } = makeAsset(input);
        await mkdir(dirname(to), { recursive: true });
        await writeFile(to, `${pretty(recipe)}\n`);
        all.push({ ok: !findings.some((f) => f.level === 'error'), sketch: file, recipe: to, mistakes: [], findings });
      } catch (e) { if (!(e instanceof RecipeError)) throw e; all.push({ ok: false, sketch: file, mistakes: e.mistakes, findings: [] }); }
      const { recipe, mistakes, findings } = all.at(-1)!;
      if (o.json) continue;
      console.log(recipe ?? `${file}: this sketch cannot be made`);
      for (const f of [...mistakes, ...findings]) console.log(`  ${f.what}: ${f.problem}\n    try: ${f.try}`);
    }
  });
  if (o.json) console.log(JSON.stringify(all.length === 1 ? all[0] : all, null, 2));
  if (all.some((s) => !s.ok)) process.exitCode = 1;
}

async function main(): Promise<void> {
  const [command, ...args] = positionals;
  if (o.help || !command) { console.log(HELP); return; }
  const look = {
    ...(o.crop ? { crop: o.crop.split(',').map(Number) as [number, number, number, number] } : {}),
    zoom: number('zoom', o.zoom, 1),
  };
  if (look.crop && (look.crop.length !== 4 || look.crop.some((n) => !Number.isFinite(n)))) throw new Error('--crop needs x,y,w,h');
  const quality = (o.quality ?? (command === 'loop' ? 'film' : 'normal')) as Quality;
  if (!['draft', 'film', 'normal', 'fine'].includes(quality)) throw new Error(`--quality must be draft, film, normal or fine, got "${quality}"`);

  if (command === 'render') {
    const file = need('a scene file', args[0]);
    const scene = await readScene(file);
    await save(nameOf(file), ({ page }) => page.evaluate(([s, l, n]) => window.mascot.render(s, l, n), [scene, look, quality] as const));
  } else if (command === 'turnaround') {
    const mascot = need('a mascot id', args[0]);
    const height = number('height', o.height, 900);
    const cells: Cell[] = (o.angles ?? 'front,three-quarter,side,back').split(',').map((a) => ({
      label: a,
      scene: change({
        mascot, pose: o.pose ?? 'stand', face: o.face ?? 'neutral', size: [Math.round(height * 0.62), height], ...viewOf(a),
      }),
    }));
    await save(`${mascot}-turnaround`, ({ page }) => page.evaluate(([c, opt, l, n]) => window.mascot.sheet(c, opt, l, n),
      [cells, { columns: cells.length, cell: height, title: `${mascot}: ${o.pose ?? 'stand'}` }, look, quality] as const));
  } else if (command === 'sheet') {
    const files = await Promise.all(args.map(async (f) => ({ label: nameOf(f), scene: await readScene(f) })));
    await save(o.mascot ? `${o.mascot}-sheet` : 'sheet', async ({ page }) => {
      const cells: Cell[] = [...files];
      if (o.mascot) {
        const mascot = o.mascot, names = await page.evaluate(() => window.mascot.names());
        const own = names.own[mascot];
        const list = (text: string, all: string[]) => (text === 'all' ? [...new Set(all)] : text.split(','));
        for (const pose of o.poses ? list(o.poses, [...names.poses, ...(own?.poses ?? [])]) : []) cells.push({ label: pose, scene: change({ mascot, pose, camera: { angle: 25 } }) });
        for (const face of o.faces ? list(o.faces, [...names.faces, ...(own?.faces ?? [])]) : []) cells.push({ label: face, scene: change({ mascot, face, camera: { framing: 'closeup' } }) });
        for (const h of o.hands ? list(o.hands, ['relaxed', 'fist', 'point', 'open', 'cup', 'grip', 'thumbsUp']) : []) {
          cells.push({ label: h, scene: change({ mascot, pose: 'hold', hands: { L: h as 'fist', R: h as 'fist' }, camera: { angle: -50, framing: 'handR' } }) });
        }
      }
      if (!cells.length) throw new Error('sheet needs scene files, or --mascot with --poses, --faces or --hands');
      const options = { cell: number('cell', o.cell, 420), ...(o.columns ? { columns: number('columns', o.columns, 1) } : {}), ...(o.title ? { title: o.title } : {}) };
      return page.evaluate(([c, opt, l, n]) => window.mascot.sheet(c, opt, l, n), [cells, options, look, quality] as const);
    });
  } else if (command === 'props') {
    const angles = (o.angles ?? '0,35,90').split(',').map(Number);
    if (!angles.every(Number.isFinite)) throw new Error(`--angles needs degrees, such as 0,35,90, got "${o.angles}"`);
    await save('props', async ({ page }) => {
      const wanted = args.length ? args : (await page.evaluate(() => window.mascot.names())).props;
      const cells: Cell[] = wanted.flatMap((w) => {
        const [, id, own] = /^([^{]+)(\{.*\})?$/.exec(w)!, options = { ...(o.with ? readOptions(o.with) : {}), ...(own ? readOptions(own) : {}) };
        const note = Object.values(options).map(String).join(' ');
        return angles.map((angle) => ({ label: `${id}${note ? ` (${note})` : ''}${angles.length > 1 ? ` ${angle}°` : ''}`, prop: { id: id!, options, angle } }));
      });
      const options = { cell: number('cell', o.cell, 420), columns: number('columns', o.columns, angles.length), ...(o.title ? { title: o.title } : {}) };
      return page.evaluate(([c, opt, l, n]) => window.mascot.sheet(c, opt, l, n), [cells, options, look, quality] as const);
    });
  } else if (command === 'compare') {
    const scene = await readScene(need('a scene file', args[0]));
    const image = need('a reference image', args[1]);
    const type = extname(image).slice(1).toLowerCase().replace('jpg', 'jpeg');
    const data = `data:image/${type};base64,${(await readFile(image)).toString('base64')}`;
    await save(`${nameOf(args[0]!)}-vs-${nameOf(image)}`, ({ page }) => page.evaluate(([s, d, opt, l, n]) => window.mascot.compare(s, d, opt, l, n),
      [scene, data, { height: number('height', o.height, 900), fit: o.fit ?? false }, look, quality] as const));
  } else if (command === 'strip') {
    const file = need('a scene file', args[0]), scene = await readScene(file);
    await save(`${nameOf(file)}-${o.paths ? 'paths' : 'strip'}`, ({ page }) => page.evaluate(([s, opt, l, n, paths]) => (paths ? window.mascot.paths(s, opt, l, n) : window.mascot.strip(s, opt, l, n)),
      [scene, stripOptions(), look, quality, o.paths ?? false] as const));
  } else if (command === 'loop') {
    const file = need('a scene file', args[0]), scene = await readScene(file), out = resolve(o.out ?? `out/${nameOf(file)}.mp4`), base = out.slice(0, -extname(out).length || undefined);
    const [w, h] = scene.size ?? [1080, 1080], even = (n: number) => Math.round(n) - (Math.round(n) % 2);
    await mkdir(dirname(out), { recursive: true });
    await withEngine(async (engine) => {
      const film = async (kind: 'mp4' | 'gif', fps: number, height: number, to: string, hold = 1) => {
        const start = performance.now();
        const r = await encode(engine, { kind, fps, hold, width: even((w * height) / h), height: even(height), file: to },
          (url) => engine.page.evaluate(([s, u, opt, n]) => window.mascot.film(s, u, opt, n), [scene, url, { fps: fps / hold, size: height }, quality] as const));
        console.log(`${to}  ${r.width}x${r.height}, ${r.count * hold} pictures${hold > 1 ? ` from ${r.count} drawings` : ''}, ${((await stat(to)).size / 1e6).toFixed(2)} MB`);
        console.log(`build ${ms(r.buildMs)}, all pictures ${ms(r.drawMs)} (${(r.drawMs / r.count).toFixed(0)} ms each, ${(r.moveMs / r.count).toFixed(0)} of them moving the figure), total ${ms(performance.now() - start)}  [${mode()}: ${engine.driver}]`);
      };
      await film('mp4', number('fps', o.fps, 24), h, `${base}.mp4`, o.twos ? 2 : 1);
      // A GIF counts time in hundredths of a second, so 20 pictures a second keeps the length exact.
      if (o.gif) await film('gif', 20, number('gif-size', o['gif-size'], 540), `${base}.gif`);
      if (o.strip) {
        const r = await engine.page.evaluate(([s, opt, n]) => window.mascot.strip(s, opt, {}, n), [scene, stripOptions(), quality] as const);
        await writeFile(`${base}-strip.png`, Buffer.from(r.png, 'base64'));
        console.log(`${base}-strip.png  ${r.width}x${r.height}`);
      }
    });
  } else if (command === 'slides') {
    const file = need('a slide list', args[0]), name = nameOf(file), folder = resolve(o.out ?? `out/${name}`), list = JSON.parse(await readFile(file, 'utf8')) as object;
    await mkdir(folder, { recursive: true });
    await withEngine(async ({ page, driver }) => {
      const start = performance.now(), { pages, pdf } = await page.evaluate(([l, n]) => window.mascot.slides(l, n), [list, quality] as const);
      for (const [i, p] of pages.entries()) await writeFile(`${folder}/${name}-${String(i + 1).padStart(2, '0')}.png`, Buffer.from(p.png, 'base64'));
      await writeFile(`${folder}/${name}.pdf`, Buffer.from(pdf, 'base64'));
      console.log(`${folder}  ${pages.length} pages of ${pages[0]!.width}x${pages[0]!.height}, and ${name}.pdf (${((await stat(`${folder}/${name}.pdf`)).size / 1e6).toFixed(2)} MB)`);
      console.log(`total ${ms(performance.now() - start)}  [${mode()}: ${driver}]`);
    });
  } else if (command === 'check') {
    need('a scene file', args[0]);
    await check(args);
  } else if (command === 'find') {
    const words = need('words, such as "a deadline that comes too soon"', args.join(' ').trim());
    console.log(await withLibrary(async (load) => {
      const { find, findText } = await load<typeof import('../src/plan/find.ts')>('/src/plan/find.ts');
      return o.schema ? JSON.stringify((await load<typeof import('../src/plan/words.ts')>('/src/plan/words.ts')).jsonSchema(find(words).map((f) => f.id)), null, 2) : findText(words);
    }));
  } else if (command === 'plan') {
    need('a plan file', args[0]);
    await plans(args);
  } else if (command === 'asset') {
    const [what, ...files] = args;
    if (what === 'check') await check(files.length ? files : (await readdir('assets')).filter((f) => f.endsWith('.json')).map((f) => `assets/${f}`), 'assets');
    else if (what === 'show') {
      const file = need('an asset file', files[0]), id = nameOf(file), recipe = await readJson(file);
      await withLibrary(async (load) => (await load<typeof import('../src/assets/recipe.ts')>('/src/assets/recipe.ts')).readRecipe(id, recipe)); // mistakes show before a browser opens
      await save(`asset-${id}`, ({ page }) => page.evaluate(([name, r, opt, l, n]) => window.mascot.asset(name, r, opt, l, n), [id, recipe, { options: o.with ? readOptions(o.with) : {}, cell: number('cell', o.cell, 420), ways: o.ways ?? false }, look, quality] as const));
    } else if (what === 'schema') {
      const text = await withLibrary(async (load) => (await load<typeof import('../src/assets/schema.ts')>('/src/assets/schema.ts')).assetSchemaText());
      if (o.out) await writeFile(resolve(o.out), text); else process.stdout.write(text);
    } else if (what === 'import') {
      const model = need('a model file (.glb)', files[0]), { recipe, mesh, says } = await importFile(model, { id: need('--id', o.id), height: number('height', need('--height, in metres', o.height), 1), source: readSource(o.source) });
      console.log(`${mesh}  ${says}\n${recipe}  a first recipe: correct its card, and write the "ways" to use it`);
      await check([recipe], 'assets');
    } else if (what === 'sketch') {
      if (o.schema || o.guide) console.log(await withLibrary(async (load) => { const { GUIDE, jsonSchema } = await load<typeof import('../src/sketch/words.ts')>('/src/sketch/words.ts'); return o.guide ? GUIDE : JSON.stringify(jsonSchema(), null, 2); }));
      else { need('a sketch file, or --guide or --schema', files[0]); await sketches(files); }
    } else throw new Error(`asset needs "check", "show", "schema", "import" or "sketch", got "${what ?? ''}"`);
  } else if (command === 'draw') {
    const wanted = need('words that describe the picture', args.join(' ').trim()), model = need('--model', o.model), out = resolve(o.out ?? 'out/draw.png');
    const log = (line: string) => { console.error(`draw: ${line}`); };
    const { ask, free } = await ollama(o.llm ?? 'http://127.0.0.1:11434', model);
    const planned = await withLibrary(async (load) => {
      const { checkScene } = await load<typeof import('../src/check/index.ts')>('/src/check/index.ts');
      const menu = (await load<typeof import('../src/menu.ts')>('/src/menu.ts')).menu().split('## Examples')[0]!;
      return plan(wanted, number('seed', o.seed, 1), { ask, cards: await readCards(), menu, approved: readApproved, check: checkScene, log });
    }).finally(free);
    const { scene, ...about } = planned;
    await mkdir(dirname(out), { recursive: true });
    await writeFile(`${out.slice(0, -extname(out).length || undefined)}.json`, `${JSON.stringify(scene, null, 2)}\n`);
    await save('draw', ({ page }) => page.evaluate(([s, l, n]) => window.mascot.render(s, l, n), [scene, look, quality] as const));
    console.log(JSON.stringify(about));
  } else if (command === 'menu') {
    const text = await withLibrary(async (load) => (await load<typeof import('../src/menu.ts')>('/src/menu.ts')).menu());
    if (o.out) await writeFile(resolve(o.out), text); else process.stdout.write(text);
  } else if (command === 'moves') {
    await withEngine(async ({ page }) => { console.log(JSON.stringify(await page.evaluate(() => window.mascot.menu()), null, 2)); });
  } else throw new Error(`Unknown command "${command}".\n\n${HELP}`);
}

main().catch((e: Error) => {
  // Errors from the page arrive with the browser's stack; only the message helps the reader.
  console.error(e.message.replace(/^page\.evaluate: \w*Error: /, '').replace(/\n\s+at .*/g, ''));
  process.exitCode = 1;
});
