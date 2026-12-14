import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 4050,
    host: true,
  },
  preview: {
    port: 4050,
    host: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
