import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

/**
 * Runs work that needs the engine but no picture, so no browser either. Vite reads the sources, because
 * props and characters are found by file name (`import.meta.glob`). Each run has a cache of its own: runs
 * side by side would otherwise tidy up each other's files.
 */
export async function withLibrary<T>(work: (load: <M>(path: string) => Promise<M>) => Promise<T>): Promise<T> {
  const cacheDir = await mkdtemp(join(tmpdir(), 'mascot-'));
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, cacheDir, logLevel: 'error', appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true, include: [] },
  });
  try { return await work((path) => server.ssrLoadModule(path) as Promise<never>); } finally {
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
}
