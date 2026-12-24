import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Named up front so the first run does not stop halfway to prepare them.
  optimizeDeps: { include: ['three', 'three/addons/geometries/RoundedBoxGeometry.js', 'zod'] },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000, hookTimeout: 60_000 },
});
