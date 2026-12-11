import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SITE_BASE is set only for preview builds served from a sub-path
// (e.g. SITE_BASE=/azbraincare-website/ on GitHub Pages). Production is "/".
// A preview build is never indexable (BaseLayout adds noindex whenever the
// base is not "/") and ships no sitemap: its URLs would name the production
// origin with the preview path, which exists nowhere.
const base = process.env.SITE_BASE || '/';
const isPreview = base !== '/';

export default defineConfig({
  site: 'https://azbraincare.com',
  base,
  trailingSlash: 'always',
  // No inline <style> or <script> in the built HTML, so the Content-Security-
  // Policy in public/_headers can be script-src 'self'; style-src 'self' with
  // no hashes to keep in step. tests/site.test.mjs and tests/csp.spec.mjs hold
  // this in place.
  build: { format: 'directory', inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: isPreview ? [] : [sitemap()],
  server: { port: 4321 },
});
