import type { Film } from './film.ts';
import { getRenderer } from './draw.ts';
import { mp4Of, type Chunk } from './mp4.ts';

/** Pictures between two that can be shown by themselves: 2 seconds, so that a player can jump. */
const KEY_EVERY = 48;
/** Bits per pixel. Generous, because the encoders of browsers squeeze flat colours less well than ffmpeg does. */
const BITS = 0.4;

const sorry = (why: string) => new Error(`This browser cannot make an MP4 here: ${why}. PNG and PDF still work; for MP4 use a current Chrome, Edge, Safari or Firefox`);

/** The best H.264 this browser can write at this size. */
async function findEncoder(width: number, height: number, fps: number): Promise<VideoEncoderConfig> {
  // Browsers offer it only to pages that nobody could have changed on the way.
  if (!globalThis.isSecureContext) throw sorry('the page must come over https, or from this computer');
  if (typeof VideoEncoder === 'undefined') throw sorry('it has no video encoder (WebCodecs)');
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const level = blocks <= 8192 ? '28' : blocks <= 22080 ? '32' : '33'; // 4.0, 5.0, 5.1
  for (const profile of ['6400', '4d00', '42e0']) { // High, Main, Baseline
    const config: VideoEncoderConfig = {
      codec: `avc1.${profile}${level}`, width, height, framerate: fps, bitrate: Math.round(width * height * fps * BITS), bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' },
    };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => undefined))?.supported) return config;
  }
  throw sorry(`it has no H.264 encoder for ${width} x ${height}`);
}

/**
 * Brightness for every pixel, colour for every 2 x 2, in BT.709 from 16 to 235: what H.264 players
 * expect. Done here because browsers do not agree on how they turn a canvas into video colours.
 */
export function videoColours(rgba: Uint8Array, w: number, h: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array((w * h * 3) / 2), half = w / 2, cbAt = w * h, crAt = cbAt + (cbAt >> 2);
  for (let i = 0, k = 0; k < cbAt; i += 4, k++) out[k] = 16.5 + 0.182586 * rgba[i]! + 0.614231 * rgba[i + 1]! + 0.062007 * rgba[i + 2]!;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < half; x++) {
    const a = (y * w + 2 * x) * 4, b = a + 4, c = a + w * 4, d = c + 4, at = (y >> 1) * half + x;
    const red = rgba[a]! + rgba[b]! + rgba[c]! + rgba[d]!, green = rgba[a + 1]! + rgba[b + 1]! + rgba[c + 1]! + rgba[d + 1]!, blue = rgba[a + 2]! + rgba[b + 2]! + rgba[c + 2]! + rgba[d + 2]!;
    out[cbAt + at] = 128.5 - 0.025161 * red - 0.084643 * green + 0.109804 * blue;
    out[crAt + at] = 128.5 + 0.109804 * red - 0.099736 * green - 0.010068 * blue;
  }
  return out;
}

/** Draws a film and encodes it on the way. `hold`: how often each picture is shown. */
export async function filmToMp4(film: Film, { fps, hold }: { fps: number; hold: number }, progress: (share: number) => void): Promise<Uint8Array> {
  const { width, height, count } = film, config = await findEncoder(width, height, fps), chunks: Chunk[] = [], tick = 1e6 / fps;
  let description: Uint8Array | undefined, failed: Error | undefined;
  const encoder = new VideoEncoder({
    output(chunk, about) {
      const data = new Uint8Array(chunk.byteLength), told = about?.decoderConfig?.description;
      chunk.copyTo(data);
      if (told) description ??= 'buffer' in told ? new Uint8Array(told.buffer, told.byteOffset, told.byteLength).slice() : new Uint8Array(told).slice();
      chunks.push({ data, key: chunk.type === 'key', shown: Math.round(chunk.timestamp / tick) });
    },
    error(e) { failed = e; },
  });
  try {
    encoder.configure(config);
    for (let i = 0; i < count; i++) {
      film.draw(i);
      const data = videoColours(getRenderer().readPixels(), width, height);
      for (let k = i * hold; k < (i + 1) * hold; k++) {
        const frame = new VideoFrame(data, {
          format: 'I420', codedWidth: width, codedHeight: height, timestamp: Math.round(k * tick), duration: Math.round(tick),
          colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
        });
        encoder.encode(frame, { keyFrame: k % KEY_EVERY === 0 });
        frame.close();
      }
      // Pictures that wait to be encoded take up memory, so the encoder may catch up.
      while (encoder.encodeQueueSize > 4 && !failed) await new Promise((ok) => setTimeout(ok, 2));
      if (failed) throw failed;
      progress((i + 1) / count);
    }
    await encoder.flush();
    if (failed) throw failed;
  } catch (e) { throw failed ? sorry(`its encoder stopped (${(failed as Error).message})`) : e; } finally { if (encoder.state !== 'closed') encoder.close(); }
  if (!description) throw sorry('its encoder does not say how to play the result');
  return mp4Of({ width, height, fps, description, chunks });
}
