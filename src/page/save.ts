import type { Quality, SceneInput } from '../engine/index.ts';
import type { SlideList } from './slides.ts';

/** What an app needs to turn a scene into a file, in the user's own browser. Nothing is sent anywhere. */

export type FileKind = 'png' | 'mp4' | 'pdf';
export interface MakeFileOptions {
  /** How much is done, from 0 to 1. */
  onProgress?: (share: number) => void;
  /** To cancel: `controller.abort()` stops the work at once, and the promise is rejected with the signal's reason. */
  signal?: AbortSignal;
  /** Default: `normal` for pictures, `film` for MP4. */
  quality?: Quality;
  /** MP4: pictures a second. Default 24. */
  fps?: number;
  /** MP4: 12 drawings a second, each shown twice. Half the work. */
  twos?: boolean;
  /** MP4: height in pixels, when it should differ from the scene's `size`. */
  size?: number;
}
const TYPES: Record<FileKind, string> = { png: 'image/png', mp4: 'video/mp4', pdf: 'application/pdf' };

/** What goes to the worker, and what comes back. */
export type Order = { kind: FileKind; input: unknown } & Omit<MakeFileOptions, 'onProgress' | 'signal'>;
export type Answer = { share: number } | { file: Uint8Array<ArrayBuffer> } | { error: string };

/**
 * Scene in, file out.
 *
 * - `png`: the scene at its time `t`.
 * - `mp4`: a scene with `motion`. Rejected with a message for the user when the browser has no H.264.
 * - `pdf`: a slide list, one page each. A single scene gives one page.
 *
 * Works in a worker of its own, so the page can be used meanwhile, and several calls can run side by
 * side. Mistakes in the scene reject the promise with the same messages as on the command line.
 */
export function makeFile(kind: FileKind, input: SceneInput | SlideList, { onProgress, signal, ...options }: MakeFileOptions = {}): Promise<Blob> {
  return new Promise((done, fail) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    // Ending the worker also gives back its graphics memory.
    const end = () => { worker.terminate(); signal?.removeEventListener('abort', stop); };
    const stop = () => { end(); fail(signal!.reason as Error); };
    signal?.addEventListener('abort', stop);
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('share' in data) { onProgress?.(data.share); return; }
      end();
      if ('file' in data) done(new Blob([data.file], { type: TYPES[kind] })); else fail(new Error(data.error));
    };
    worker.onerror = (e) => { end(); fail(new Error(`The drawing worker did not start: ${e.message || 'its file could not be loaded'}`)); };
    worker.postMessage({ kind, input, ...options } satisfies Order);
  });
}
