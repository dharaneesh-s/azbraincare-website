// Design review helper (not part of `npm test`): start `npm run preview`,
// then `node tests/screenshots.mjs [--out dir] [--widths 390,768,1440] [route ...]`.
// Writes full-page and above-the-fold captures; defaults to every page at
// 390, 768 and 1440 into test-results/after/.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args.splice(index, 2)[1];
};
const out = option('--out', 'test-results/after');
const widths = option('--widths', '390,768,1440').split(',').map(Number);
const all = ['/', '/evaluations/', '/treatment/', '/patients/', '/physicians/', '/forensic/', '/faa/', '/about/', '/contact/', '/privacy/', '/404.html'];
const routes = args.length ? args : all;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
for (const route of routes) {
  const slug = route === '/' ? 'home' : route.replaceAll('/', '').replace('.html', '');
  for (const width of widths) {
    const viewport = { width, height: width < 600 ? 844 : width < 1000 ? 1024 : 900 };
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`http://localhost:4321${route}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 0) console.log(`OVERFLOW ${route} at ${width}: ${overflow}px`);
    await page.screenshot({ path: `${out}/${slug}-${width}-fold.png` });
    // Walk the page once so lazy images are in the full-page capture.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((done) => setTimeout(done, 40));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `${out}/${slug}-${width}-full.png`, fullPage: true });
    await context.close();
  }
}
await browser.close();
