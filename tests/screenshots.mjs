// Design review helper (not part of `npm test`): start `npm run preview`,
// then `node tests/screenshots.mjs [route ...]`. Writes to test-results/.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const routes = process.argv.slice(2).length ? process.argv.slice(2) : ['/'];
const viewports = [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
];

mkdirSync('test-results', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
for (const route of routes) {
  const slug = route === '/' ? 'home' : route.replaceAll('/', '');
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`http://localhost:4321${route}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `test-results/${slug}-${viewport.name}-fold.png` });
    await page.screenshot({ path: `test-results/${slug}-${viewport.name}-full.png`, fullPage: true });
    await context.close();
  }
}
await browser.close();
