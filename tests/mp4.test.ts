import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { mp4Of, type Chunk } from '../src/page/mp4.ts';
import { FFMPEG } from '../tools/encode.ts';

const folder = mkdtempSync(join(tmpdir(), 'mascot-mp4-')), probe = FFMPEG.replace(/ffmpeg(?=(\.exe)?$)/, 'ffprobe');
afterAll(() => rmSync(folder, { recursive: true }));
const hasFfmpeg = (() => { try { execFileSync(FFMPEG, ['-version']); execFileSync(probe, ['-version']); return true; } catch { return false; } })();
interface Packet { pts_time: string; pos: string; size: string; flags: string }
const packets = (file: string) => (JSON.parse(execFileSync(probe, ['-v', 'error', '-show_packets', '-of', 'json', file]).toString()) as { packets: Packet[] }).packets;
const pictures = (file: string) => execFileSync(FFMPEG, ['-v', 'error', '-i', file, '-f', 'framemd5', '-']).toString().split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',').at(-1)!.trim());

// ffmpeg makes a film; its pictures are put into our own file, which must play the same.
for (const [name, between] of [['in order', 0], ['stored in another order than shown', 3]] as const) test.skipIf(!hasFfmpeg)(`a film whose pictures are ${name} plays as it was made`, () => {
  const theirs = join(folder, `theirs-${between}.mp4`), ours = join(folder, `ours-${between}.mp4`), fps = 24;
  execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', `testsrc=size=128x96:rate=${fps}:duration=2`, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-bf', String(between), '-g', '12', theirs]);
  const bytes = readFileSync(theirs), at = bytes.indexOf('avcC'), found = packets(theirs);
  const chunks: Chunk[] = found.map((p) => ({ data: bytes.subarray(Number(p.pos), Number(p.pos) + Number(p.size)), key: p.flags.startsWith('K'), shown: Math.round(Number(p.pts_time) * fps) }));
  expect(chunks.some((c, i) => c.shown !== i)).toBe(between > 0);
  writeFileSync(ours, mp4Of({ width: 128, height: 96, fps, description: bytes.subarray(at + 4, at - 4 + bytes.readUInt32BE(at - 4)), chunks }));
  expect(pictures(ours)).toEqual(pictures(theirs));
  const told = JSON.parse(execFileSync(probe, ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', ours]).toString()) as { streams: Record<string, string>[]; format: { duration: string } };
  expect(told.streams[0]).toMatchObject({ codec_name: 'h264', width: 128, height: 96, r_frame_rate: '24/1', nb_read_frames: '48', color_space: 'bt709', color_primaries: 'bt709', color_transfer: 'bt709', color_range: 'tv', start_time: '0.000000' });
  expect(Number(told.format.duration)).toBeCloseTo(2, 3);
  expect(packets(ours).map((p) => Number(p.pts_time).toFixed(3))).toEqual(found.map((p) => Number(p.pts_time).toFixed(3)));
  const file = readFileSync(ours);
  expect(file.indexOf('moov')).toBeLessThan(file.indexOf('mdat'));
});
