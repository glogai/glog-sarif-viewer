import { defineConfig } from 'vitest/config';
import path from 'path';

// Standalone vitest config (does not load the app's vite plugins) for fast, pure unit tests.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
