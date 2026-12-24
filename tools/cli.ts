import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { SceneInput } from '../src/engine/scene.ts';
import type { Quality } from '../src/engine/style.ts';
import type { Result } from '../src/page/headless.ts';
import type { Cell } from '../src/page/draw.ts';
import { openEngine, type Engine } from './browser.ts';

const HELP = `Usage: npm run <command> -- <arguments> [options]

  render <scene.json>               one scene to one PNG
  turnaround <mascot>               front, three-quarter, side and back on one sheet
  sheet <scene.json> [more...]      many scenes on one labelled sheet
  sheet --mascot <id> --poses all   or --faces all, --hands all, or a list: --poses stand,point
  props [id...]                     props by themselves, each from the front, three-quarter and side
  compare <scene.json> <image.png>  render, reference and 50% overlay at the same height

Options for all
  -o, --out <file>     where to write (default: out/<name>.png)
  --cpu                draw in software, no graphics card needed (default: --gpu)
  --set <key=value>    change the scene, repeatable: --set camera.angle=side --set pose=walk --set t=0.25
  --crop x,y,w,h       keep only this part of the finished picture
  --zoom <n>           enlarge every pixel n times, to inspect lines
  --quality <name>     draft (fast), normal, or fine (slow, smoothest lines)

turnaround   --pose <name>  --face <name>  --height <px> (900)
             --angles front,side,...  names, degrees, or body/head degrees such as 70/55
sheet        --columns <n>  --cell <px> (420)
props        --angles 0,35,90  --cell <px> (420)  --with '{"control":"dial"}'  options of the prop
             A name may carry options itself: 'controlBox{"control":"dial"}'
compare      --height <px> (900)  --fit   crop both to their figure first (plain backgrounds only)`;

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', short: 'o' }, cpu: { type: 'boolean' }, gpu: { type: 'boolean' }, set: { type: 'string', multiple: true },
    crop: { type: 'string' }, zoom: { type: 'string' }, quality: { type: 'string' }, pose: { type: 'string' }, face: { type: 'string' },
    height: { type: 'string' }, angles: { type: 'string' }, columns: { type: 'string' }, cell: { type: 'string' }, fit: { type: 'boolean' },
    with: { type: 'string' }, title: { type: 'string' },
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

async function readScene(file: string): Promise<SceneInput> {
  const text = await readFile(file, 'utf8').catch(() => { throw new Error(`Cannot read scene file ${file}`); });
  try { return change(JSON.parse(text) as SceneInput); } catch (e) { throw new Error(`${file} is not valid JSON: ${(e as Error).message}`); }
}

async function save(name: string, work: (engine: Engine) => Promise<Result>): Promise<void> {
  const start = performance.now();
  const engine = await openEngine(o.cpu ? 'cpu' : 'gpu');
  try {
    const ready = performance.now();
    const r = await work(engine);
    const file = resolve(o.out ?? `out/${name}.png`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(r.png, 'base64'));
    const ms = (n: number) => `${Math.round(n)} ms`;
    console.log(`${file}  ${r.width}x${r.height}`);
    console.log(`build ${ms(r.buildMs)}, draw ${ms(r.drawMs)}, browser start ${ms(ready - start)}, total ${ms(performance.now() - start)}  [${o.cpu ? 'CPU' : 'GPU'}: ${engine.driver}]`);
  } finally { await engine.close(); }
}

async function main(): Promise<void> {
  const [command, ...args] = positionals;
  if (o.help || !command) { console.log(HELP); return; }
  const look = {
    ...(o.crop ? { crop: o.crop.split(',').map(Number) as [number, number, number, number] } : {}),
    zoom: number('zoom', o.zoom, 1),
  };
  if (look.crop && (look.crop.length !== 4 || look.crop.some((n) => !Number.isFinite(n)))) throw new Error('--crop needs x,y,w,h');
  const quality = (o.quality ?? 'normal') as Quality;
  if (!['draft', 'normal', 'fine'].includes(quality)) throw new Error(`--quality must be draft, normal or fine, got "${quality}"`);
  const nameOf = (file: string) => basename(file, extname(file));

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
        for (const h of o.hands ? list(o.hands, ['relaxed', 'fist', 'point', 'open', 'grip', 'thumbsUp']) : []) {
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
    const read = (text: string): Record<string, unknown> => { try { return JSON.parse(text) as Record<string, unknown>; } catch { throw new Error(`Options must be JSON, got ${text}`); } };
    await save('props', async ({ page }) => {
      const wanted = args.length ? args : (await page.evaluate(() => window.mascot.names())).props;
      const cells: Cell[] = wanted.flatMap((w) => {
        const [, id, own] = /^([^{]+)(\{.*\})?$/.exec(w)!, options = { ...(o.with ? read(o.with) : {}), ...(own ? read(own) : {}) };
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
  } else throw new Error(`Unknown command "${command}".\n\n${HELP}`);
}

main().catch((e: Error) => {
  // Errors from the page arrive with the browser's stack; only the message helps the reader.
  console.error(e.message.replace(/^page\.evaluate: (Scene)?Error: /, '').replace(/\n\s+at .*/g, ''));
  process.exitCode = 1;
});
