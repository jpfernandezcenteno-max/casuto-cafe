// @ts-check
import { defineConfig, envField } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import vercel from '@astrojs/vercel';

// Secretos del servidor (se configuran en el hosting; en local, en .env). Todos opcionales:
// sin Supabase la carta sale de src/data/menu.ts y el admin queda en solo lectura.
const secret = () => envField.string({ context: 'server', access: 'secret', optional: true });

export default defineConfig({
  site: 'https://casutocafe.com',
  compressHTML: true,
  // Una sola página: el CSS va inline y se elimina una petición que bloquea el render
  build: { inlineStylesheets: 'always' },
  // La carta y el admin se arman en el servidor (prerender = false); el resto sigue estático
  adapter: vercel(),
  env: {
    schema: {
      SUPABASE_URL: secret(),
      SUPABASE_SERVICE_KEY: secret(),
      ADMIN_USER: secret(),
      ADMIN_PASSWORD_HASH: secret(),
      SESSION_SECRET: secret(),
    },
  },
  vite: { plugins: [tailwindcss()] },
});
