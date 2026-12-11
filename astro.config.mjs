import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SITE_BASE is set only for preview builds served from a sub-path
// (e.g. SITE_BASE=/azbraincare-website/ on GitHub Pages). Production is "/".
export default defineConfig({
  site: 'https://azbraincare.com',
  base: process.env.SITE_BASE || '/',
  trailingSlash: 'always',
  // No inline <style> or <script> in the built HTML, so the Content-Security-
  // Policy in public/_headers can be script-src 'self'; style-src 'self' with
  // no hashes to keep in step. tests/site.test.mjs and tests/csp.spec.mjs hold
  // this in place.
  build: { format: 'directory', inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [sitemap()],
  server: { port: 4321 },
});
