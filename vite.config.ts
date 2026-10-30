import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export const alias = {
  '@': resolve(__dirname, 'src/dashboard'),
  '@shared': resolve(__dirname, 'src/shared'),
};

// The dashboard is a static app the hub serves from dist/dashboard.
// Relative base so it works from any mount path.
export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias },
  build: {
    outDir: 'dist/dashboard',
    emptyOutDir: true,
    rollupOptions: { input: { index: resolve(__dirname, 'index.html') } },
  },
});
