// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  compressHTML: true,
  // Una sola página: el CSS va inline y se elimina una petición que bloquea el render
  build: { inlineStylesheets: 'always' },
  vite: { plugins: [tailwindcss()] },
});
