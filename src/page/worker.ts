import type { SceneInput } from '../engine/index.ts';
import { drawPixels } from './draw.ts';
import { openFilm } from './film.ts';
import { drawSlides, isSlideList } from './slides.ts';
import { filmToMp4 } from './video.ts';
import type { Answer, Order } from './save.ts';

/** Does the work of `makeFile` away from the page, so that the page stays free. One file per worker. */
const answer = (a: Answer, give: Transferable[] = []) => { postMessage(a, { transfer: give }); };
const progress = (share: number) => { answer({ share }); };

async function make({ kind, input, quality, fps = 24, twos = false, size }: Order): Promise<Uint8Array | Blob> {
  if (kind === 'mp4') {
    const hold = twos ? 2 : 1, film = openFilm(input, { fps: fps / hold, size }, quality ?? 'film');
    try { return await filmToMp4(film, { fps, hold }, progress); } finally { film.close(); }
  }
  if (kind === 'png') {
    const { pixels } = drawPixels(input, quality), canvas = new OffscreenCanvas(pixels.width, pixels.height);
    canvas.getContext('2d')!.putImageData(new ImageData(pixels.data, pixels.width, pixels.height), 0, 0);
    return canvas.convertToBlob({ type: 'image/png' });
  }
  const list = isSlideList(input) ? input : { slides: [{ size: [1080, 1080] as [number, number], ...(input as SceneInput) }] };
  return (await drawSlides(list, quality, progress)).pdf;
}

addEventListener('message', ({ data }: MessageEvent<Order>) => {
  make(data).then(async (file) => {
    const bytes = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : file;
    answer({ file: bytes as Uint8Array<ArrayBuffer> }, [bytes.buffer as ArrayBuffer]);
  }, (e: Error) => { answer({ error: e.message }); });
});
