import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { SceneInput } from '../src/engine/scene.ts';
import { readSlides } from '../src/page/slides.ts';
import { openEngine, type Engine } from '../tools/browser.ts';
import { encode, FFMPEG } from '../tools/encode.ts';

let engine: Engine;
const folder = mkdtempSync(join(tmpdir(), 'mascot-'));
beforeAll(async () => { engine = await openEngine('cpu'); });
afterAll(async () => { await engine?.close(); rmSync(folder, { recursive: true }); });

const probe = FFMPEG.replace(/ffmpeg(?=(\.exe)?$)/, 'ffprobe');
const hasFfmpeg = (() => { try { execFileSync(FFMPEG, ['-version']); execFileSync(probe, ['-version']); return true; } catch { return false; } })();

const waving: SceneInput = { mascot: 'placeholder', size: [161, 160], camera: { framing: 'waist' }, motion: { duration: 3.5, moves: ['wave'] } };
const picture = async (t: number) => (await engine.page.evaluate((s) => window.mascot.render(s, {}, 'draft'), { ...waving, t })).png;

test('a moving scene gives the same picture for the same time, and the end is the start', async () => {
  const one = await picture(1.4);
  expect(await picture(0)).not.toBe(one);
  expect(await picture(1.4)).toBe(one);
  expect(await picture(3.5)).toBe(await picture(0));
});

test.skipIf(!hasFfmpeg)('a loop becomes a film that plays everywhere, and a GIF of the same length', async () => {
  const film = async (kind: 'mp4' | 'gif', fps: number, hold = 1) => {
    const file = join(folder, `wave.${kind}`);
    const r = await encode(engine, { kind, fps, hold, width: 160, height: 160, file }, (url) => engine.page.evaluate(([s, u, o]) => window.mascot.film(s, u, o, 'draft'), [waving, url, { fps: fps / hold, size: 160 }] as const));
    const told = JSON.parse(execFileSync(probe, ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file]).toString()) as { streams: Record<string, string>[]; format: { duration: string } };
    return { r, stream: told.streams[0]!, streams: told.streams.length, seconds: Number(told.format.duration), file };
  };
  const mp4 = await film('mp4', 24);
  expect(mp4.r.count).toBe(84);
  expect(mp4.streams).toBe(1);
  expect(mp4.stream).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 160, height: 160, r_frame_rate: '24/1', nb_read_frames: '84', color_space: 'bt709' });
  expect(mp4.seconds).toBeCloseTo(3.5, 2);
  const bytes = readFileSync(mp4.file);
  expect(bytes.indexOf('moov'), 'can start before it is loaded').toBeLessThan(bytes.indexOf('mdat'));
  const twos = await film('mp4', 24, 2);
  expect(twos.r.count, '12 drawings a second').toBe(42);
  expect(twos.stream).toMatchObject({ r_frame_rate: '24/1', nb_read_frames: '84' });
  expect(twos.seconds).toBeCloseTo(3.5, 2);
  const gif = await film('gif', 20);
  expect(gif.stream).toMatchObject({ codec_name: 'gif', nb_read_frames: '70' });
  expect(gif.seconds).toBeCloseTo(3.5, 2);
  expect(statSync(gif.file).size).toBeGreaterThan(1000);
});

test('slides share what they have in common, and the PDF holds every page without loss', async () => {
  const list = { shared: { mascot: 'placeholder', size: [120, 150] as [number, number], camera: { framing: 'waist' as const } }, slides: [{ pose: 'stand' }, { pose: 'walk', camera: { angle: 40 } }] };
  expect(readSlides(list)[1]).toMatchObject({ mascot: 'placeholder', size: [120, 150], pose: 'walk', camera: { framing: 'waist', angle: 40 } });
  const { pages, pdf } = await engine.page.evaluate((l) => window.mascot.slides(l, 'draft'), list), file = Buffer.from(pdf, 'base64'), text = file.toString('latin1');
  expect(pages).toHaveLength(2);
  expect(text.startsWith('%PDF-1.4')).toBe(true);
  expect(text.match(/\/Type \/Page /g)).toHaveLength(2);
  expect(text.slice(Number(/startxref\n(\d+)/.exec(text)![1])).startsWith('xref')).toBe(true);
  for (const [i, line] of text.slice(text.indexOf('xref\n')).split('\n').slice(3).entries()) {
    if (!/ n $/.test(line)) break;
    expect(text.slice(Number(line.slice(0, 10))).startsWith(`${i + 1} 0 obj`)).toBe(true);
  }
  const pictures = [...text.matchAll(/\/Columns (\d+) >> \/Length (\d+) >>\nstream\n/g)];
  expect(pictures).toHaveLength(2);
  for (const [k, m] of pictures.entries()) {
    const start = m.index + m[0].length, rows = inflateSync(file.subarray(start, start + Number(m[2]))), line = 120 * 3 + 1;
    expect(rows.length).toBe(line * 150);
    for (let y = 1; y < 150; y++) for (let x = 1; x < line; x++) rows[y * line + x] = (rows[y * line + x]! + rows[(y - 1) * line + x]!) & 255;
    const seen = await engine.page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const ctx = new OffscreenCanvas(120, 150).getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      return [...ctx.getImageData(0, 0, 120, 150).data];
    }, pages[k]!.png);
    const same = Array.from({ length: 120 * 150 }, (_, i) => [0, 1, 2].every((c) => seen[i * 4 + c] === rows[Math.floor(i / 120) * line + 1 + (i % 120) * 3 + c])).every(Boolean);
    expect(same, `page ${k + 1}`).toBe(true);
  }
});

test('the code that draws needs nothing but a browser', () => {
  for (const f of readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((n) => n.endsWith('.ts'))) expect(readFileSync(join('src', f), 'utf8'), f).not.toMatch(/from 'node:|require\(|process\.|Buffer\./);
});

// A figure that moves in front of a place, with a hand that shades a desk, steam, a drawing that draws itself, confetti, and a camera that goes round.
const films: Record<string, SceneInput> = {
  coffee: { mascot: 'dev', pose: 'hold', props: [{ id: 'desk', position: [0, 0, 0.6] }, { id: 'mug', hand: 'R', options: { steam: true } }], backdrop: 'homeDesk', camera: { framing: 'waist', zoom: 0.8 }, size: [220, 220], motion: { duration: 4, moves: ['sip'] } },
  screen: { mascot: 'dev', props: [{ id: 'monitor', position: [0.6, 0.6, 0] }, { id: 'confetti' }], camera: { zoom: 0.8 }, size: [240, 240], motion: { duration: 3, moves: ['cheer'], props: { monitor: { drawn: [{ at: 0.2, to: 0 }, { at: 0.8, to: 1, take: 1.5 }] } } } },
  round: { mascot: 'placeholder', size: [160, 200], motion: { duration: 2, camera: { angle: [{ at: 0.5, to: 40 }, { at: 1.4, to: 0 }] } } },
};
for (const [name, scene] of Object.entries(films)) test(`a film that draws only what changed shows the same as drawing every picture anew: ${name}`, async () => {
  const worst = await engine.page.evaluate((s) => {
    const renderer = window.mascot.renderer(), film = window.mascot.open(s, { fps: 3 }, 'film'), inTurn: Uint8Array[] = [];
    for (let i = 0; i < film.count; i++) { film.draw(i); inTurn.push(renderer.readPixels()); }
    let most = 0, off = 0;
    for (let i = 0; i < film.count; i++) {
      film.move(i);
      renderer.render(film.stage, 'film');
      renderer.readPixels().forEach((v, k) => { const d = Math.abs(v - inTurn[i]![k]!); if (d) { off++; most = Math.max(most, d); } });
    }
    const pixels = film.count * film.width * film.height;
    film.close();
    return { most, off, share: off / pixels };
  }, scene);
  expect(worst).toEqual({ most: 0, off: 0, share: 0 });
});

test('a picture in which nothing changed is not drawn again', async () => {
  expect(await engine.page.evaluate(() => {
    const renderer = window.mascot.renderer(), film = window.mascot.open({ mascot: 'dev', size: [120, 120], motion: { duration: 2, life: 0 } }), drawn: boolean[] = [];
    for (const i of [0, 1, 2, 3]) { film.move(i); drawn.push(renderer.render(film.stage, 'normal', { film: true })); }
    film.close();
    return drawn;
  })).toEqual([true, false, false, false]);
});
