import { spawn } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Engine } from './browser.ts';

/** Another ffmpeg can be named in the environment variable FFMPEG. */
export const FFMPEG = process.env.FFMPEG ?? (process.platform === 'darwin' ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg');

export interface Encoding {
  fps: number;
  /** How often each picture is shown before the next. Default 1; 2 gives 24 a second from 12 drawings. */
  hold?: number;
  width: number;
  height: number;
  kind: 'mp4' | 'gif';
  file: string;
}

/** Everything a phone, a browser or LinkedIn needs to play it: H.264, 4:2:0, even sides, colours marked, header first. */
const MP4 = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p',
  '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.0', '-preset', 'slow', '-crf', '15', '-tune', 'animation', '-g', '48',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', '-an'];
/** One palette for the whole film and no dithering: flat colours stay flat and still parts stay still. */
const GIF = ['-filter_complex', 'split[a][b];[a]palettegen=max_colors=255:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', '-loop', '0'];

/**
 * Takes pictures over the local page server as raw pixels, one request each, and hands them to
 * ffmpeg. `send` must make the page post them to the address it is given.
 */
export async function encode<T>(engine: Engine, { fps, hold = 1, width, height, kind, file }: Encoding, send: (url: string) => Promise<T>): Promise<T> {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-framerate', String(fps / hold), '-i', '-', ...(hold > 1 ? ['-r', String(fps)] : []), ...(kind === 'mp4' ? MP4 : GIF), file];
  const tool = spawn(FFMPEG, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let said = '';
  tool.stderr.on('data', (d: Buffer) => { said += d.toString(); });
  tool.stdin.on('error', () => { /* told by the exit code */ });
  const done = new Promise<void>((ok, fail) => {
    tool.on('error', (e) => fail(new Error(`Could not start ffmpeg (${FFMPEG}): ${e.message}. Set FFMPEG to its place`)));
    tool.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg failed: ${said.trim() || `code ${code}`}`))));
  });
  done.catch(() => { /* reported below */ });
  const url = `/film-${kind}`;
  engine.receive(url, (request: IncomingMessage, response: ServerResponse) => {
    if (tool.exitCode !== null) { response.statusCode = 500; response.end(); return; }
    request.pipe(tool.stdin, { end: false });
    request.on('end', () => { response.end('ok'); });
  });
  try {
    const result = await send(url);
    tool.stdin.end();
    await done;
    return result;
  } catch (e) {
    tool.kill();
    if (said) throw new Error(`ffmpeg failed: ${said.trim()}`);
    throw e;
  }
}
