import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';
import { createServer, type Connect } from 'vite';

export interface Engine {
  page: Page;
  /** Graphics driver that really does the drawing. */
  driver: string;
  /** Lets the page send data to `path` on its own server. */
  receive(path: string, handler: Connect.SimpleHandleFunction): void;
  close(): Promise<void>;
}

const FLAGS = {
  gpu: [`--use-angle=${process.platform === 'darwin' ? 'metal' : 'gl'}`, '--enable-gpu', '--ignore-gpu-blocklist'],
  cpu: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu'],
};

/** Opens the engine in a hidden browser. `cpu` draws in software and needs no graphics card. `flags` are more switches for the browser. */
export async function openEngine(mode: 'gpu' | 'cpu', flags: string[] = []): Promise<Engine> {
  const receivers = new Map<string, Connect.SimpleHandleFunction>();
  const root = fileURLToPath(new URL('..', import.meta.url));
  const server = await createServer({
    root, logLevel: 'error', clearScreen: false,
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    plugins: [{ name: 'receive', configureServer: ({ middlewares }) => { middlewares.use((q, r, next) => { const take = receivers.get(q.url ?? ''); if (take) take(q, r); else next(); }); } }],
  });
  await server.listen();
  const address = server.httpServer!.address();
  if (!address || typeof address === 'string') throw new Error('The local page server did not start');
  const browser = await chromium.launch({ args: [...FLAGS[mode], ...flags] });
  const close = async () => { await browser.close(); await server.close(); };
  try {
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GPU stall')) console.error(`[page] ${m.text()}`); });
    await page.goto(`http://127.0.0.1:${address.port}/headless.html`);
    await page.waitForFunction(() => 'mascot' in window, undefined, { timeout: 30_000 }).catch((e: Error) => {
      throw new Error(problems.length ? problems.join('\n') : `The page did not load: ${e.message}`);
    });
    const driver = await page.evaluate(() => window.mascot.driver());
    const software = /swiftshader|llvmpipe|software/i.test(driver);
    if (mode === 'gpu' && software) throw new Error(`No GPU here (driver: ${driver}). Use --cpu`);
    if (mode === 'cpu' && !software) throw new Error(`Expected software drawing but got ${driver}`);
    return { page, driver, close, receive: (path, handler) => { receivers.set(path, handler); } };
  } catch (e) { await close(); throw e; }
}
