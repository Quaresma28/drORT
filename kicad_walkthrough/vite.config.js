import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { port: 5179 },
  build: { outDir: 'dist', assetsInlineLimit: 0 },
});
