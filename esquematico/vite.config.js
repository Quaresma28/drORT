// O esquematico 3D reaproveita o drone, os modelos e o visual da cena 1 (pasta ../cena1).
import { defineConfig } from 'vite';
import path from 'node:path';
export default defineConfig({
  base: './',
  publicDir: path.resolve(__dirname, '../cena1/public'),
  resolve: { dedupe: ['three', 'postprocessing', 'n8ao'] },
  server: { port: 5178, fs: { allow: [path.resolve(__dirname, '..')] } },
  build: { outDir: 'dist', assetsInlineLimit: 0 },
});
