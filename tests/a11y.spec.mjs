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

const routes = sitemapRoutes();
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
}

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
