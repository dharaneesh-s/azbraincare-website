// Draws public/og-image.png (1200×630), the image shown when a page is shared.
// It is a committed static file; run `node scripts/og-image.mjs` only when the
// logo, the practice name or the palette changes.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const dataUrl = (path, type) => `data:${type};base64,${readFileSync(new URL(path, root)).toString('base64')}`;

const serif = dataUrl('node_modules/@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2', 'font/woff2');
const sans = dataUrl('node_modules/@fontsource-variable/source-sans-3/files/source-sans-3-latin-wght-normal.woff2', 'font/woff2');
const logo = dataUrl('src/assets/logo-icon.png', 'image/png');

const html = `<!doctype html>
<style>
  @font-face { font-family: Newsreader; src: url(${serif}); font-weight: 200 800; }
  @font-face { font-family: 'Source Sans 3'; src: url(${sans}); font-weight: 200 900; }
  * { margin: 0; box-sizing: border-box; }
  body {
    width: 1200px; height: 630px; padding: 76px 88px 72px;
    display: flex; flex-direction: column; justify-content: space-between;
    background: #f6f4ee; color: #12302f;
  }
  .brand { display: flex; align-items: center; gap: 22px; }
  .brand img { width: 84px; height: 84px; }
  .brand span { font: 400 44px/1 Newsreader, serif; letter-spacing: -0.01em; }
  h1 { font: 400 84px/1.04 Newsreader, serif; letter-spacing: -0.022em; max-width: 15ch; font-optical-sizing: auto; }
  p {
    padding-top: 26px; border-top: 1px solid #12302f;
    font: 400 28px/1.3 'Source Sans 3', sans-serif; color: #4f5f5c;
    display: flex; justify-content: space-between;
  }
</style>
<div class="brand"><img src="${logo}" alt=""><span>AZ BrainCare</span></div>
<h1>Board-certified clinical neuropsychology</h1>
<p><span>Kavitha Perumparaichallai, PhD, ABPP-CN</span><span>Phoenix, Arizona</span></p>`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: fileURLToPath(new URL('public/og-image.png', root)) });
await browser.close();
