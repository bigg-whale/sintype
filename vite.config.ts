import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths so the build works under GitHub Pages (/<repo>/) and locally.
  base: './',
  // The lazily loaded real-sentence chunk is ~1 MB raw (~370 KB gzip) by design.
  build: { chunkSizeWarningLimit: 1200 },
  server: { port: 5173, strictPort: false },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
