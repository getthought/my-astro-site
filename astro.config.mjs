// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // The bare domain redirects here.
  site: 'https://www.getthought.com',
  // Cloudflare redirects /about to /about/, so link straight to the final address.
  trailingSlash: 'always',
  vite: {
    plugins: [tailwindcss()]
  }
});