import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The built page works from any folder of any web server.
  base: './',
  worker: { format: 'es' },
  // Named up front so the first run does not stop halfway to prepare them.
  optimizeDeps: { include: ['three', 'three/addons/geometries/RoundedBoxGeometry.js', 'three/addons/utils/BufferGeometryUtils.js', 'zod'] },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 180_000, hookTimeout: 180_000 },
});
