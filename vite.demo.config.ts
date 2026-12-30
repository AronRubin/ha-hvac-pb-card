import { defineConfig } from 'vite';

// The demo page: the card inside our own stand-in for Home Assistant, playing invented scenarios.
export default defineConfig({
  root: 'demo',
  base: './',
  build: { outDir: '../demo-dist', emptyOutDir: true, target: 'es2022' },
});
