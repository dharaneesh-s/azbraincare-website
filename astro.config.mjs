import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SITE_BASE is set only for preview builds served from a sub-path
// (e.g. SITE_BASE=/azbraincare-website/ on GitHub Pages). Production is "/".
export default defineConfig({
  site: 'https://azbraincare.com',
  base: process.env.SITE_BASE || '/',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [sitemap()],
  server: { port: 4321 },
});
