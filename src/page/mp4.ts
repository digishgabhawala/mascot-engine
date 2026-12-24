/** A small MP4 writer: one H.264 film without sound, its header first so that it can start before it is loaded. */

export interface Chunk {
  data: Uint8Array;
  /** Can be shown without the ones before. */
  key: boolean;
  /** Which picture this is, counted from 0. Encoders may hand them out in another order than they are shown. */
  shown: number;
}
export interface Track {
  width: number;
  height: number;
  fps: number;
  /** What a player must know to decode it: the `avcC` record from the encoder. */
  description: Uint8Array;
  /** In the order in which they must be decoded. */
  chunks: readonly Chunk[];
}

type Part = Uint8Array | readonly number[];
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const u16 = (...all: number[]) => all.flatMap((v) => [(v >>> 8) & 255, v & 255]);
const u32 = (...all: number[]) => all.flatMap((v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const none = (bytes: number) => new Array<number>(bytes).fill(0);

function join(parts: readonly Part[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const box = (type: string, ...parts: Part[]): Uint8Array => { const body = join(parts); return join([u32(body.length + 8), ascii(type), body]); };
/** A box that also carries a version (always 0 here) and flags. */
const full = (type: string, flags: number, ...parts: Part[]): Uint8Array => box(type, u32(flags), ...parts);
const UPRIGHT = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

export function mp4Of({ width, height, fps, description, chunks }: Track): Uint8Array {
  // 1000 ticks for each picture, so that any number of pictures a second comes out even.
  const TICKS = 1000, scale = Math.round(fps * TICKS), count = chunks.length, long = count * TICKS;
  // Where pictures are stored out of order, all are shown this much later than decoded, and the edit list takes it off again.
  const late = Math.max(0, ...chunks.map((c, i) => i - c.shown));
  const samples = box('stbl',
    full('stsd', 0, u32(1), box('avc1', none(6), u16(1), none(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), none(32), u16(24, 0xffff),
      box('avcC', description),
      box('colr', ascii('nclx'), u16(1, 1, 1), [0]))), // BT.709, 16 to 235
    full('stts', 0, u32(1, count, TICKS)),
    ...(late ? [full('ctts', 0, u32(count), u32(...chunks.flatMap((c, i) => [1, (c.shown + late - i) * TICKS])))] : []),
    full('stss', 0, u32(chunks.filter((c) => c.key).length), u32(...chunks.flatMap((c, i) => (c.key ? [i + 1] : [])))),
    full('stsc', 0, u32(1, 1, count, 1)),
    full('stsz', 0, u32(0, count), u32(...chunks.map((c) => c.data.length))));
  const header = (start: number) => box('moov',
    full('mvhd', 0, u32(0, 0, scale, long, 0x10000), u16(0x100), none(10), UPRIGHT, none(24), u32(2)),
    box('trak',
      full('tkhd', 3, u32(0, 0, 1, 0, long), none(16), UPRIGHT, u32(width * 0x10000, height * 0x10000)),
      box('edts', full('elst', 0, u32(1, long, late * TICKS, 0x10000))),
      box('mdia',
        full('mdhd', 0, u32(0, 0, scale, long), u16(0x55c4, 0)),
        full('hdlr', 0, u32(0), ascii('vide'), none(12), ascii('Film'), [0]),
        box('minf',
          full('vmhd', 1, none(8)),
          box('dinf', full('dref', 0, u32(1), full('url ', 1))),
          // The last table says where the film itself starts, so it is put in when the length of the header is known.
          (() => { const table = join([samples.subarray(8), full('stco', 0, u32(1, start))]); return box('stbl', table); })()))));
  const type = box('ftyp', ascii('isom'), u32(0x200), ascii('isomiso2avc1mp41'));
  const start = type.length + header(0).length + 8, film = chunks.reduce((sum, c) => sum + c.data.length, 0);
  return join([type, header(start), u32(film + 8), ascii('mdat'), ...chunks.map((c) => c.data)]);
}
