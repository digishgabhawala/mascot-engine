import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { SceneInput } from '../src/engine/scene.ts';
import { openEngine, type Engine } from '../tools/browser.ts';
import { FFMPEG } from '../tools/encode.ts';

// Files made by the browser itself. `mascot.test` is this computer under a name that browsers do not trust.
let engine: Engine, site: Server;
const folder = mkdtempSync(join(tmpdir(), 'mascot-save-')), asked: string[] = [];
beforeAll(async () => {
  site = createServer((q, r) => {
    asked.push(`${q.method} ${q.url}`);
    try { const path = q.url === '/' ? '/index.html' : q.url!, data = readFileSync(join(folder, 'site', path)); r.setHeader('content-type', extname(path) === '.js' ? 'text/javascript' : 'text/html'); r.end(data); } catch { r.statusCode = 404; r.end(); }
  }).listen(0, '127.0.0.1');
  [engine] = await Promise.all([openEngine('cpu', ['--host-resolver-rules=MAP mascot.test 127.0.0.1']), build({ logLevel: 'error', build: { outDir: join(folder, 'site'), emptyOutDir: true } })]);
});
afterAll(async () => { site?.close(); await engine?.close(); rmSync(folder, { recursive: true }); });

const probe = FFMPEG.replace(/ffmpeg(?=(\.exe)?$)/, 'ffprobe');
const hasFfmpeg = (() => { try { execFileSync(probe, ['-version']); return true; } catch { return false; } })();
const waving: SceneInput = { mascot: 'placeholder', size: [161, 160], camera: { framing: 'waist' }, motion: { duration: 3, moves: ['wave'] } };

test('a tab makes an MP4 by itself, says how far it is, and leaves the page free', async () => {
  const { bytes, type, shares, longest } = await engine.page.evaluate(async (scene) => {
    const shares: number[] = [];
    let last = performance.now(), longest = 0;
    const beat = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 5);
    const file = await window.mascot.makeFile('mp4', scene, { twos: true, onProgress: (s) => { shares.push(s); } });
    clearInterval(beat);
    return { bytes: [...new Uint8Array(await file.arrayBuffer())], type: file.type, shares, longest };
  }, waving);
  expect(type).toBe('video/mp4');
  expect(shares).toHaveLength(36);
  expect(shares).toEqual([...shares].sort((a, b) => a - b));
  expect(shares.at(-1)).toBe(1);
  expect(longest, 'longest pause of the page, in ms').toBeLessThan(200);
  if (!hasFfmpeg) return;
  const file = join(folder, 'tab.mp4');
  writeFileSync(file, Uint8Array.from(bytes));
  const told = JSON.parse(execFileSync(probe, ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file]).toString()) as { streams: Record<string, string>[]; format: { duration: string } };
  expect(told.streams[0]).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 160, height: 160, r_frame_rate: '24/1', nb_read_frames: '72', color_space: 'bt709', color_range: 'tv' });
  expect(Number(told.format.duration)).toBeCloseTo(3, 2);
  // Its first picture has the colours of the scene: the figure's orange and the white behind it.
  const rgb = execFileSync(FFMPEG, ['-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709:in_range=tv,format=rgb24', '-f', 'rawvideo', '-']);
  const near = (hex: number[]) => { let n = 0; for (let i = 0; i < rgb.length; i += 3) if (hex.every((v, c) => Math.abs(rgb[i + c]! - v) <= 4)) n++; return n; };
  expect(near([0xe0, 0x91, 0x3a])).toBeGreaterThan(500);
  expect(near([255, 255, 255])).toBeGreaterThan(500);
});

test('PNG and PDF from a tab are what the command line makes', async () => {
  const still: SceneInput = { mascot: 'placeholder', size: [160, 120], t: 0 };
  const same = await engine.page.evaluate(async (scene) => {
    const pixels = async (image: ImageBitmapSource) => { const b = await createImageBitmap(image), ctx = new OffscreenCanvas(b.width, b.height).getContext('2d')!; ctx.drawImage(b, 0, 0); return [...ctx.getImageData(0, 0, b.width, b.height).data].join(); };
    const { png } = await window.mascot.render(scene, {}), theirs = await (await fetch(`data:image/png;base64,${png}`)).blob();
    return await pixels(await window.mascot.makeFile('png', scene)) === await pixels(theirs);
  }, still);
  expect(same).toBe(true);
  const [tab, line] = await engine.page.evaluate(async (list) => {
    const text = (b: Uint8Array) => btoa(Array.from(b, (v) => String.fromCharCode(v)).join(''));
    return [text(new Uint8Array(await (await window.mascot.makeFile('pdf', list)).arrayBuffer())), (await window.mascot.slides(list)).pdf];
  }, { shared: still, slides: [{}, { pose: 'walk' }] });
  expect(tab === line).toBe(true);
});

test('cancelling ends the work at once, and mistakes come back as readable messages', async () => {
  const { reason, after, wrong, still } = await engine.page.evaluate(async (scene) => {
    const control = new AbortController();
    let at = 0;
    const said = (p: Promise<Blob>) => p.then(() => 'made a file', (e: Error) => `${e.name}: ${e.message}`);
    const reason = await said(window.mascot.makeFile('mp4', scene, { signal: control.signal, onProgress: () => { at ||= performance.now(); control.abort(); } }));
    const after = performance.now() - at;
    return { reason, after, wrong: await said(window.mascot.makeFile('png', { mascot: 'nobody' })), still: await said(window.mascot.makeFile('mp4', { mascot: 'placeholder' })) };
  }, waving);
  expect(reason).toMatch(/^AbortError/);
  expect(after).toBeLessThan(200);
  expect(wrong).toMatch(/Available: .*placeholder/);
  expect(still).toMatch(/does not move/);
});

test('the built page saves pictures without a server, and says so where a browser gives no MP4', async () => {
  const page = await engine.page.context().browser()!.newPage({ acceptDownloads: true }), { port } = site.address() as AddressInfo;
  try {
    await page.goto(`http://mascot.test:${port}/#loop-wave`);
    await page.waitForFunction(() => document.getElementById('note')!.textContent!.includes('drawn in'));
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#png')]);
    expect(download.suggestedFilename()).toBe('loop-wave.png');
    expect(readFileSync((await download.path())!).subarray(1, 4).toString()).toBe('PNG');
    await page.click('#mp4');
    await page.waitForFunction(() => document.getElementById('error')!.textContent);
    expect(await page.textContent('#error')).toMatch(/cannot make an MP4 here: the page must come over https/);
    expect(await page.isEnabled('#png')).toBe(true);
  } finally { await page.close(); }
  expect(asked.every((a) => /^GET \/(assets\/[\w-]+\.js)?$/.test(a)), asked.join()).toBe(true);
});
