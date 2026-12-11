// Serves every response with the headers from dist/_headers (the host applies
// them in production; `astro preview` does not) and checks that the site
// still works and that the browser reports no Content-Security-Policy
// violation. A policy that is too tight fails here, not after deploy.
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HEADERS_FILE = fileURLToPath(new URL('../dist/_headers', import.meta.url));

/** Headers listed under the `/*` rule. */
function globalHeaders() {
  if (!existsSync(HEADERS_FILE)) return {};
  const headers = {};
  let inGlobal = false;
  for (const line of readFileSync(HEADERS_FILE, 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      inGlobal = line.trim() === '/*';
      continue;
    }
    if (!inGlobal) continue;
    const [name, ...rest] = line.trim().split(':');
    headers[name.toLowerCase()] = rest.join(':').trim();
  }
  return headers;
}

const hostHeaders = globalHeaders();
// Every page in the built sitemap, plus the 404 page, which is not in it.
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const sitemapRoutes = existsSync(DIST)
  ? readdirSync(DIST)
      .filter((name) => /^sitemap-\d+\.xml$/.test(name))
      .flatMap((name) => [...readFileSync(`${DIST}${name}`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)])
      .map((match) => new URL(match[1]).pathname)
  : [];
const ROUTES = [...sitemapRoutes, '/404.html'];

test('the CSP check covers every page in the sitemap', () => {
  expect(sitemapRoutes.length).toBeGreaterThanOrEqual(10);
});

async function withHostHeaders(page) {
  const violations = [];
  page.on('console', (message) => {
    if (/content security policy|refused to/i.test(message.text())) violations.push(message.text());
  });
  page.on('pageerror', (error) => violations.push(String(error)));
  await page.route('**/*', async (route) => {
    // A request still in flight when a test ends is aborted with the page;
    // that is not a failure. A resource that really fails to load is caught
    // by the assertions in each test.
    try {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), ...hostHeaders } });
    } catch {}
  });
  return violations;
}

test('dist/_headers supplies a Content-Security-Policy', () => {
  expect(hostHeaders['content-security-policy']).toBeTruthy();
});

for (const route of ROUTES) {
  test(`renders under the production headers with no CSP violation: ${route}`, async ({ page }) => {
    const violations = await withHostHeaders(page);
    const response = await page.goto(route, { waitUntil: 'networkidle' });
    expect(response.headers()['content-security-policy']).toBe(hostHeaders['content-security-policy']);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.evaluate(() => document.fonts.ready);

    // Stylesheet, fonts, script and images all loaded under the policy.
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 244, 238)');
    expect(await page.evaluate(() => document.fonts.check('1em "Newsreader Variable"'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.classList.contains('js'))).toBe(true);
    const broken = await page.evaluate(() =>
      [...document.images].filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.currentSrc || img.src),
    );
    expect(broken).toEqual([]);
    expect(violations).toEqual([]);
  });
}

test('the policy is enforced: an injected inline script does not run', async ({ page }) => {
  const violations = await withHostHeaders(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.__inlineRan = true';
    document.head.append(script);
  });
  expect(await page.evaluate(() => window.__inlineRan)).toBeUndefined();
  expect(violations.length).toBeGreaterThan(0);
});

test('mobile menu works under the production headers', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'mobile viewport only');
  const violations = await withHostHeaders(page);
  await page.goto('/contact/');
  const toggle = page.locator('[data-menu-toggle]');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('[data-menu]').getByRole('link', { name: 'About' })).toBeVisible();
  expect(violations).toEqual([]);
});

test('directions video loads and plays under the production headers', async ({ page }) => {
  const violations = await withHostHeaders(page);
  await page.goto('/contact/');
  const video = page.locator('video');
  // The video is an optional extra inside a closed disclosure.
  await expect(video).toBeHidden();
  await page.locator('details.approach-fold > summary').click();
  await video.scrollIntoViewIfNeeded();
  expect(await video.evaluate((el) => el.paused)).toBe(true);
  await video.evaluate((el) => el.play());
  await expect.poll(() => video.evaluate((el) => el.currentTime)).toBeGreaterThan(0);
  expect(violations).toEqual([]);
});

test.describe('without JavaScript, under the production headers', () => {
  test.use({ javaScriptEnabled: false });

  test('the no-script stylesheet still shows the menu', async ({ page }) => {
    await withHostHeaders(page);
    await page.goto('/about/', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-menu]').getByRole('link', { name: 'Evaluations' })).toBeVisible();
  });
});
