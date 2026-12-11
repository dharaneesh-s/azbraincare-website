// Browser checks against `astro preview`. Pages come from the built sitemap,
// so every page added later is covered without editing this file.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));

function sitemapRoutes() {
  if (!existsSync(DIST)) return [];
  return readdirSync(DIST)
    .filter((name) => /^sitemap-\d+\.xml$/.test(name))
    .flatMap((name) => [...readFileSync(`${DIST}${name}`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)])
    .map((match) => new URL(match[1]).pathname);
}

// The 404 page is not in the sitemap; it is checked with the routes.
const sitemap = sitemapRoutes();
const routes = sitemap.length ? [...sitemap, '/404.html'] : [];
const isMobile = (testInfo) => testInfo.project.name === 'mobile';

test('the sitemap lists pages to check', () => {
  expect(routes.length, 'dist/sitemap-*.xml is missing or empty — run `astro build`').toBeGreaterThan(0);
  expect(routes).toContain('/');
});

for (const route of routes) {
  test(`axe has no serious/critical violations: ${route}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(route);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const blocking = violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join('; ')})`);
    expect(blocking).toEqual([]);
  });

  test(`no horizontal overflow at 390px: ${route}`, async ({ page }, testInfo) => {
    test.skip(!isMobile(testInfo), 'mobile viewport only');
    await page.goto(route);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });

  // 320px is the WCAG 1.4.10 reflow width, and what 1280px shows at 400% zoom.
  test(`reflows at 320px with nothing cut off: ${route}`, async ({ page }, testInfo) => {
    test.skip(!isMobile(testInfo), 'mobile viewport only');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    // The wordmark is whole, and clear of the call button beside it.
    const brand = await page.locator('.brand-name').boundingBox();
    const call = await page.locator('.site-header .call').boundingBox();
    expect(brand.x + brand.width).toBeLessThanOrEqual(call.x);
    expect(await page.locator('.brand').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await page.locator('h1').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}

test('desktop header offers all four audience pages; small screens keep them in the menu', async ({ page }, testInfo) => {
  await page.goto('/about/');
  const row = page.locator('.utility nav');
  if (isMobile(testInfo)) {
    await expect(row).toBeHidden();
    await page.locator('[data-menu-toggle]').click();
    await expect(page.locator('[data-menu]').getByRole('link', { name: 'Physicians' })).toBeVisible();
  } else {
    await expect(row).toBeVisible();
    for (const name of ['Patients & Families', 'Physicians', 'Attorneys', 'Pilots & ATC']) {
      await expect(row.getByRole('link', { name })).toBeVisible();
    }
    await page.goto('/physicians/');
    await expect(row.getByRole('link', { name: 'Physicians' })).toHaveAttribute('aria-current', 'page');
  }
});

test('process steps are hidden until scrolled to, then shown (scripting on)', async ({ page }) => {
  await page.goto('/');
  const step = page.locator('[data-reveal="steps"] > li').first();
  await expect.poll(() => step.evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
  await step.scrollIntoViewIfNeeded();
  await expect.poll(() => step.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
});

test('long reference lists start closed on a phone and open on a desktop', async ({ page }, testInfo) => {
  await page.goto('/evaluations/');
  const folds = page.locator('details[data-fold-mobile]');
  await expect(folds).toHaveCount(2);
  for (const open of await folds.evaluateAll((els) => els.map((el) => el.open))) {
    expect(open).toBe(!isMobile(testInfo));
  }
  // A link straight to a folded section opens it.
  await page.goto('/evaluations/#school');
  await page.reload();
  await expect(page.locator('#school details')).toHaveAttribute('open', '');
});

test('mobile menu opens, toggles aria-expanded, closes on Escape', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.goto('/');
  const toggle = page.locator('[data-menu-toggle]');
  const menu = page.locator('[data-menu]');

  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Evaluations' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();
  await expect(toggle).toBeFocused();
});

test('mobile menu is keyboard operable', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.goto('/');
  const toggle = page.locator('[data-menu-toggle]');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-menu] a').first()).toBeFocused();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('content visible with JS disabled', async ({ page }) => {
    await page.goto('/');
    const first = page.locator('[data-reveal]').first();
    await expect(first).toHaveCount(1);
    expect(await first.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  });

  test('navigation links are reachable with JS disabled', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-menu]').getByRole('link', { name: 'Evaluations' })).toBeVisible();
  });
});
