// Browser checks for the things older visitors, and people reading on a
// phone, depend on: text that can be made larger and is never small, targets
// a finger can hit, a page that survives high-contrast mode, and a printed
// sheet that is one clean page. Run against `astro preview` with the rest of
// the Playwright suite.
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const sitemap = existsSync(DIST)
  ? readdirSync(DIST)
      .filter((name) => /^sitemap-\d+\.xml$/.test(name))
      .flatMap((name) => [...readFileSync(`${DIST}${name}`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)])
      .map((match) => new URL(match[1]).pathname)
  : [];
const routes = sitemap.length ? [...sitemap, '/404.html'] : [];
const isMobile = (testInfo) => testInfo.project.name === 'mobile';
const STORAGE_KEY = 'azbc-text-size';

/** The "Larger text" button that is on screen: in the menu on a phone, in the audience row on a desktop. */
async function visibleToggle(page, testInfo) {
  if (isMobile(testInfo)) {
    const menuToggle = page.locator('[data-menu-toggle]');
    if ((await menuToggle.getAttribute('aria-expanded')) !== 'true') await menuToggle.click();
    return page.locator('[data-menu] [data-text-size]');
  }
  return page.locator('.utility [data-text-size]');
}

/** Open every disclosure and scroll the page through once, so everything a visitor can reach is laid out. */
async function revealAll(page) {
  await page.evaluate(async () => {
    document.querySelectorAll('details').forEach((item) => (item.open = true));
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((done) => requestAnimationFrame(done));
    }
    window.scrollTo(0, 0);
    await document.fonts.ready;
  });
}

test('the polish checks cover every page', () => {
  expect(routes.length).toBeGreaterThanOrEqual(11);
});

// ---------- Larger text ----------

test('"Larger text" is a real button that toggles the class and aria-pressed, and survives a reload', async ({ page }, testInfo) => {
  await page.goto('/patients/');
  const html = page.locator('html');
  let toggle = await visibleToggle(page, testInfo);
  await expect(toggle).toBeVisible();
  expect(await toggle.evaluate((el) => el.tagName)).toBe('BUTTON');
  await expect(toggle).toHaveAccessibleName('Larger text');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(html).not.toHaveClass(/text-large/);
  const before = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(html).toHaveClass(/text-large/);
  const after = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  expect(after / before).toBeGreaterThan(1.15);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('large');
  // Every copy of the button agrees.
  for (const pressed of await page.locator('[data-text-size]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-pressed')))) {
    expect(pressed).toBe('true');
  }

  // The choice is applied on the next page, and on a reload, before the script at the end of the body runs.
  await page.goto('/contact/');
  await expect(html).toHaveClass(/text-large/);
  await page.reload();
  await expect(html).toHaveClass(/text-large/);
  toggle = await visibleToggle(page, testInfo);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  // And it switches off again.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(html).not.toHaveClass(/text-large/);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
  await page.reload();
  await expect(html).not.toHaveClass(/text-large/);
});

test('"Larger text" works with the keyboard and shows where the focus is', async ({ page }, testInfo) => {
  await page.goto('/');
  const toggle = await visibleToggle(page, testInfo);
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(toggle).toBeFocused();
  const outline = await toggle.evaluate((el) => getComputedStyle(el).outlineStyle + ' ' + parseFloat(getComputedStyle(el).outlineWidth));
  expect(outline).toMatch(/^solid [2-9]/);
});

test('"Larger text" still works when the browser refuses storage', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/');
  const toggle = await visibleToggle(page, testInfo);
  await toggle.click();
  await expect(page.locator('html')).toHaveClass(/text-large/);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('a remembered "Larger text" choice is applied before first paint and causes no layout shift', async ({ page }) => {
  await page.addInitScript((key) => {
    try {
      localStorage.setItem(key, 'large');
    } catch {}
    window.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
    // The class must already be there when the body starts to be parsed.
    new MutationObserver((_, observer) => {
      if (!document.body) return;
      window.__largeAtBody = document.documentElement.classList.contains('text-large');
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  }, STORAGE_KEY);
  for (const route of ['/', '/patients/']) {
    await page.goto(route, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => window.__largeAtBody), `${route}: class set before <body>`).toBe(true);
    expect(await page.evaluate(() => window.__cls), `${route}: layout shift`).toBeLessThan(0.02);
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('controls that need scripting are not offered', async ({ page }) => {
    await page.goto('/patients/');
    for (const control of await page.locator('[data-text-size], [data-print]').all()) {
      await expect(control).toBeHidden();
    }
  });
});

// ---------- Per page: size of text, size of targets, no overflow at either text size ----------

for (const route of routes) {
  for (const large of [false, true]) {
    const mode = large ? 'larger text' : 'standard text';

    test(`no visible text is smaller than 16px (${mode}): ${route}`, async ({ page }) => {
      if (large) await page.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
      await page.goto(route);
      await revealAll(page);
      const small = await page.evaluate(() => {
        const found = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent.trim()) continue;
          const el = node.parentElement;
          if (el.closest('script, style, noscript, title, desc')) continue;
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if (style.visibility === 'hidden' || rect.width <= 1 || rect.height <= 1) continue; // not shown, or visually hidden
          if (!el.checkVisibility()) continue;
          let size = parseFloat(style.fontSize);
          // Text in a drawing is scaled with the drawing.
          const svg = el.closest('svg');
          if (svg && svg.viewBox.baseVal.width) size *= svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
          if (size < 15.95) found.push(`${size.toFixed(1)}px "${node.textContent.trim().slice(0, 40)}"`);
        }
        return found;
      });
      expect(small).toEqual([]);
    });

    test(`links and buttons are at least 44 by 44px on a phone (${mode}): ${route}`, async ({ page }, testInfo) => {
      test.skip(!isMobile(testInfo), 'mobile viewport only');
      if (large) await page.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
      await page.goto(route);
      await page.locator('[data-menu-toggle]').click(); // the menu's own links count too
      await revealAll(page);
      const small = await page.evaluate(() => {
        const found = [];
        for (const el of document.querySelectorAll('a[href], button, summary, [role="button"]')) {
          if (!el.checkVisibility() || el.closest('.skip-link')) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width <= 1 || rect.height <= 1) continue;
          if (rect.width < 43.5 || rect.height < 43.5) {
            found.push(`${Math.round(rect.width)}x${Math.round(rect.height)} ${el.tagName.toLowerCase()} "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}"`);
          }
        }
        return found;
      });
      expect(small).toEqual([]);
    });

    test(`nothing overflows or is cut off, 320px and up (${mode}): ${route}`, async ({ page }, testInfo) => {
      if (large) await page.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
      const widths = isMobile(testInfo) ? [320, 390] : [768, 860, 1024, 1366, 1440];
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(route);
        await page.evaluate(() => document.fonts.ready);
        const report = await page.evaluate(() => {
          const problems = [];
          if (document.documentElement.scrollWidth > window.innerWidth) problems.push(`page is ${document.documentElement.scrollWidth}px wide`);
          // Headings and buttons hold their words without clipping them.
          for (const el of document.querySelectorAll('h1, h2, h3, .button, .site-header .bar > *, .utility-inner *')) {
            if (!el.checkVisibility() || el.getBoundingClientRect().width <= 1) continue; // not shown, or visually hidden
            if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') {
              problems.push(`${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}" is clipped`);
            }
            const rect = el.getBoundingClientRect();
            if (rect.right > window.innerWidth + 0.5 || rect.left < -0.5) {
              problems.push(`${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}" leaves the screen`);
            }
          }
          // The header bar is one row: everything in it shares a centre line.
          const centres = [...document.querySelectorAll('.site-header .brand, .site-header .call, .site-header .menu-toggle, .site-header .menu-primary a')]
            .filter((el) => el.checkVisibility() && !el.closest('.menu[data-open]'))
            .map((el) => el.getBoundingClientRect())
            .filter((rect) => rect.height > 1)
            .map((rect) => Math.round(rect.top + rect.height / 2));
          const desktopNav = getComputedStyle(document.querySelector('.site-header .menu-toggle')).display === 'none';
          const row = desktopNav ? centres : centres.slice(0, 3);
          if (Math.max(...row) - Math.min(...row) > 3) problems.push(`the header wraps (centres ${row.join(', ')})`);
          return problems;
        });
        expect(report, `${route} at ${width}px`).toEqual([]);
      }
    });
  }
}

// ---------- Home: the four audience cards ----------

test('each audience card is one link, and the whole card answers a click', async ({ page }) => {
  const expected = [
    ['Patients & Families', '/patients/'],
    ['Physicians', '/physicians/'],
    ['Attorneys', '/forensic/'],
    ['Pilots & ATC', '/faa/'],
  ];
  for (const [index, [name, href]] of expected.entries()) {
    await page.goto('/');
    const card = page.locator('.doors > li').nth(index);
    const link = card.getByRole('link', { name });
    await expect(link).toHaveAttribute('href', href);
    const cardBox = await card.boundingBox();
    const linkBox = await link.boundingBox();
    // The link fills the card...
    expect(Math.abs(linkBox.width - cardBox.width)).toBeLessThan(2);
    expect(Math.abs(linkBox.height - cardBox.height)).toBeLessThan(2);
    expect(linkBox.height).toBeGreaterThanOrEqual(44);
    // ...so a click in a corner, well away from the words, still goes there.
    await card.click({ position: { x: cardBox.width - 6, y: cardBox.height - 6 } });
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  }
});

test('on a phone all four audience cards are within the first two screens', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const cards = page.locator('.doors > li');
  await expect(cards).toHaveCount(4);
  const last = await cards.last().boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(2 * 844);
  // Two by two: the second card sits beside the first.
  const [first, second] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
  expect(Math.abs(first.y - second.y)).toBeLessThan(2);
  expect(second.x).toBeGreaterThan(first.x + first.width - 1);
});

test('audience cards can be reached and opened with the keyboard, with a visible focus ring', async ({ page }) => {
  await page.goto('/');
  const link = page.locator('.doors a').first();
  await link.focus();
  await expect(link).toBeFocused();
  expect(await link.evaluate((el) => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle)).toBe('solid');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/patients\/$/);
});

// ---------- The call button stays in reach ----------

test('the header, with its call button, stays on screen while the page scrolls', async ({ page }, testInfo) => {
  for (const route of ['/', '/patients/', '/faa/']) {
    await page.goto(route);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.6));
    const call = page.locator('.site-header .call');
    await expect(call).toBeInViewport({ ratio: 1 });
    await expect(call).toHaveAttribute('href', 'tel:+16028924403');
    if (isMobile(testInfo)) expect((await call.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
});

// ---------- On this page ----------

test('on a phone "On this page" is one row under the header that marks the current section', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/patients/');
  const nav = page.locator('[data-page-nav]');
  const list = nav.locator('ul');
  // One row, wider than the screen, scrolled sideways.
  expect(await list.evaluate((el) => getComputedStyle(el).flexWrap)).toBe('nowrap');
  expect(await list.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.locator('#what-to-bring').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 150));
  const current = nav.locator('a[aria-current]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveText('What to bring');
  // The row is stuck directly under the header, and the header is above it.
  const header = await page.locator('.site-header').boundingBox();
  const row = await nav.boundingBox();
  expect(Math.abs(row.y - (header.y + header.height))).toBeLessThanOrEqual(2);
  expect(header.y).toBe(0);

  // A jump link lands with its heading clear of both.
  await nav.getByRole('link', { name: 'Insurance' }).click();
  const heading = page.locator('#insurance h2');
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => (await heading.boundingBox()).y).toBeGreaterThanOrEqual(row.y + row.height - 1);
});

test('without scripting "On this page" is still a plain row of working links', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('http://localhost:4321/faa/');
  const links = page.locator('[data-page-nav] a');
  expect(await links.count()).toBeGreaterThanOrEqual(6);
  await expect(links.first()).toHaveAttribute('href', '#accept');
  await context.close();
});

// ---------- High-contrast mode ----------

test('forced colours: controls keep an edge, drawings keep their lines, nothing overflows', async ({ page }, testInfo) => {
  await page.emulateMedia({ forcedColors: 'active' });
  for (const route of ['/', '/patients/', '/contact/']) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

    // Every button-like control has a solid border: its fill is gone, its outline is not.
    const borderless = await page.evaluate(() =>
      [...document.querySelectorAll('.button, .site-header .call, .menu-toggle, [data-text-size], .door')]
        .filter((el) => el.checkVisibility())
        .filter((el) => {
          const style = getComputedStyle(el);
          return style.borderTopStyle !== 'solid' || parseFloat(style.borderTopWidth) < 1;
        })
        .map((el) => el.textContent.trim().slice(0, 30)),
    );
    expect(borderless, `${route}: controls without a border`).toEqual([]);

    // Links are underlined, so they do not rest on colour.
    const plainLinks = await page.evaluate(() =>
      [...document.querySelectorAll('main p a:not(.button), main dd a:not(.button)')]
        .filter((el) => el.checkVisibility() && !getComputedStyle(el).textDecorationLine.includes('underline'))
        .map((el) => el.textContent.trim().slice(0, 30)),
    );
    expect(plainLinks, `${route}: links without an underline`).toEqual([]);

    // Focus is a solid, thick outline.
    const call = page.locator('.site-header .call');
    await call.focus();
    expect(await call.evaluate((el) => `${getComputedStyle(el).outlineStyle} ${parseFloat(getComputedStyle(el).outlineWidth) >= 2}`)).toBe('solid true');
  }

  // The map: labels and lines are drawn in the same system colours, on the system background.
  await page.goto('/contact/');
  const map = await page.locator('figure.map svg').evaluate((svg) => {
    const colour = (el, property) => getComputedStyle(el)[property];
    return {
      background: colour(svg, 'backgroundColor'),
      label: colour(svg.querySelector('.names text'), 'fill'),
      street: colour(svg.querySelector('.streets line'), 'stroke'),
      here: colour(svg.querySelector('.here'), 'fill'),
    };
  });
  expect(map.label).not.toBe(map.background);
  expect(map.street).toBe(map.label);
  expect(map.here).not.toBe(map.background);

  // The menu button's two bars are still drawn.
  if (isMobile(testInfo)) {
    const bar = await page.locator('.menu-icon').evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
    expect(bar).not.toBe('rgba(0, 0, 0, 0)');
  }
  // The horizon line in the footer is still drawn.
  const ridge = await page.locator('.site-footer .horizon .far').evaluate((el) => `${getComputedStyle(el).stroke} ${getComputedStyle(el).opacity}`);
  expect(ridge).not.toMatch(/^none| 0$/);
});

// ---------- Print ----------

test('print: navigation and controls are left off the paper', async ({ page }) => {
  await page.goto('/about/');
  await page.emulateMedia({ media: 'print' });
  for (const selector of ['.skip-link', '.utility', '.site-header .menu', '.site-header .menu-toggle', '.site-header .call', '.site-footer nav', '[data-text-size]']) {
    for (const element of await page.locator(selector).all()) await expect(element, selector).toBeHidden();
  }
  // The content is all there, whatever the scroll-reveal state.
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('#publications-list')).toBeVisible();
  expect(await page.locator('.site-header').evaluate((el) => getComputedStyle(el).position)).toBe('static');
});

test('print: content does not wait for scroll-reveal, and closed answers are printed open', async ({ page }) => {
  await page.goto('/evaluations/');
  await page.emulateMedia({ media: 'print' });
  for (const opacity of await page.locator('[data-reveal="steps"] > li').evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity))) {
    expect(opacity).toBe('1');
  }
  await expect(page.locator('.page-nav')).toBeHidden();
});

test('print: the patients page prints as one visit sheet with the address, phone, hours, parking, what to bring and the map', async ({ page }) => {
  await page.goto('/patients/');
  const sheet = page.locator('.print-sheet');
  await expect(sheet).toBeHidden(); // on screen it is not shown at all

  // The button opens the print dialog.
  await page.evaluate(() => {
    window.__printed = 0;
    window.print = () => (window.__printed += 1);
  });
  await page.locator('[data-print]').first().click();
  expect(await page.evaluate(() => window.__printed)).toBe(1);

  await page.emulateMedia({ media: 'print' });
  await expect(sheet).toBeVisible();
  for (const selector of ['.site-header', '.site-footer', '.page-hero', '.page-nav', '.cta', '#questions', '[data-print]']) {
    for (const element of await page.locator(selector).all()) await expect(element, selector).toBeHidden();
  }
  const text = (await sheet.innerText()).replace(/\s+/g, ' ');
  for (const fact of [
    'AZ BrainCare',
    '2400 N Central Ave, Suite 204',
    'Phoenix, AZ 85004',
    '(602) 892-4403',
    'Monday – Friday, 9:00 AM – 5:00 PM',
    '“1-hour visitor”',
    '15–20 minutes early',
    'Photo ID',
    'Insurance card',
    'A list of your medications',
    'Glasses and hearing aids',
  ]) {
    expect(text, `the sheet should give "${fact}"`).toContain(fact);
  }
  await expect(sheet.locator('svg[role="img"]')).toBeVisible();

  // One page of US Letter, and of A4.
  for (const format of ['Letter', 'A4']) {
    const pdf = await page.pdf({ format });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages, `${format}: pages in the printed sheet`).toBe(1);
  }
});

test('print: the physicians page prints as a one-page fax cover sheet with the six items', async ({ page }) => {
  await page.goto('/physicians/');
  await page.emulateMedia({ media: 'print' });
  const sheet = page.locator('.print-sheet');
  await expect(sheet).toBeVisible();
  await expect(page.locator('.site-header')).toBeHidden();
  const text = (await sheet.innerText()).replace(/\s+/g, ' ');
  for (const fact of ['(602) 847-2586', '(602) 892-4403', 'Patient name', 'Date of birth', 'Contact number', 'Reason for referral', 'Relevant records', 'Insurance information']) {
    expect(text).toContain(fact);
  }
  const pdf = await page.pdf({ format: 'Letter' });
  expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
});

// ---------- Tablet header ----------

test('from 860px the header shows the four audience links and "Larger text" on one line', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  for (const [width, shown] of [[768, false], [860, true], [900, true], [1024, true]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/about/');
    const row = page.locator('.utility');
    if (!shown) {
      await expect(row).toBeHidden();
      continue;
    }
    await expect(row).toBeVisible();
    for (const name of ['Patients & Families', 'Physicians', 'Attorneys', 'Pilots & ATC']) {
      await expect(row.getByRole('link', { name })).toBeVisible();
    }
    await expect(row.locator('[data-text-size]')).toBeVisible();
    // One line: every item in the row shares a vertical centre.
    const centres = await row.locator('a, button, p').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2)));
    expect(Math.max(...centres) - Math.min(...centres)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
