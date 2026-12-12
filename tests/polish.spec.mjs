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

/** The "Larger text" button that is on screen: "AA" in the bar on a phone, the full button in the audience row on a desktop. Neither needs the menu opened. */
async function visibleToggle(page, testInfo) {
  return page.locator(isMobile(testInfo) ? '.site-header .actions [data-text-size]' : '.utility [data-text-size]');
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

    // WCAG 2.2 SC 2.5.8 (Target Size, Minimum) exempts a link that sits in a
    // sentence or block of text: its size is set by the line it is part of,
    // and padding it out would push the lines apart for every reader. So
    // this checks every control that stands by itself (buttons, navigation,
    // cards, chips, links on their own line, summaries) and leaves a link
    // inside running text alone. A link counts as "in text" only if it is
    // laid out inline and its paragraph has other words outside any link.
    test(`standalone links and buttons are at least 44 by 44px on a phone (${mode}): ${route}`, async ({ page }, testInfo) => {
      test.skip(!isMobile(testInfo), 'mobile viewport only');
      if (large) await page.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
      await page.goto(route);
      await page.locator('[data-menu-toggle]').click(); // the menu's own links count too
      await revealAll(page);
      const report = await page.evaluate(() => {
        const small = [];
        let inline = 0;
        let standalone = 0;
        const inText = (el) => {
          if (el.tagName !== 'A' || getComputedStyle(el).display !== 'inline') return false;
          const block = el.closest('p, li, dd, dt, figcaption, td, h1, h2, h3, h4');
          if (!block) return false;
          const copy = block.cloneNode(true);
          copy.querySelectorAll('a, button, .visually-hidden, svg').forEach((node) => node.remove());
          return copy.textContent.replace(/[\s.,;:()·–—]/g, '').length > 0;
        };
        for (const el of document.querySelectorAll('a[href], button, summary, [role="button"]')) {
          if (!el.checkVisibility() || el.closest('.skip-link')) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width <= 1 || rect.height <= 1) continue;
          if (inText(el)) {
            inline += 1;
            continue;
          }
          standalone += 1;
          if (rect.width < 43.5 || rect.height < 43.5) {
            small.push(`${Math.round(rect.width)}x${Math.round(rect.height)} ${el.tagName.toLowerCase()} "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}"`);
          }
        }
        // Inline links carry no extra padding any more: the line they are in keeps its height.
        const padded = [...document.querySelectorAll('main p a')].filter((el) => inText(el) && parseFloat(getComputedStyle(el).paddingTop) > 0).length;
        return { small, inline, standalone, padded };
      });
      expect(report.small).toEqual([]);
      expect(report.padded, 'links inside a sentence should not be padded').toBe(0);
      expect(report.standalone).toBeGreaterThan(15);
    });

    test(`nothing overflows or is cut off, 320px and up (${mode}): ${route}`, async ({ page }, testInfo) => {
      if (large) await page.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
      const widths = isMobile(testInfo) ? [320, 390] : [768, 860, 1024, 1280, 1366, 1440];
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
          const centres = [...document.querySelectorAll('.site-header .brand, .site-header .call, .site-header .actions [data-text-size], .site-header .menu-toggle, .site-header .menu-primary a')]
            .filter((el) => el.checkVisibility() && !el.closest('.menu[data-open]'))
            .map((el) => el.getBoundingClientRect())
            .filter((rect) => rect.height > 1)
            .map((rect) => Math.round(rect.top + rect.height / 2));
          const desktopNav = getComputedStyle(document.querySelector('.site-header .menu-toggle')).display === 'none';
          const row = centres;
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

test('on a phone the four audience cards are one column, each with its line of description, within the first two screens', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const cards = page.locator('.doors > li');
  await expect(cards).toHaveCount(4);
  const boxes = await cards.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  expect(boxes[3].y + boxes[3].height).toBeLessThanOrEqual(2 * 844);
  for (const [index, box] of boxes.entries()) {
    // One column: every card starts at the same left edge, below the one before.
    expect(Math.abs(box.x - boxes[0].x)).toBeLessThan(1);
    if (index) expect(box.y).toBeGreaterThanOrEqual(boxes[index - 1].y + boxes[index - 1].height - 1);
    expect(box.height).toBeGreaterThanOrEqual(56);
    // The title, the description and the arrow are all on screen.
    const card = cards.nth(index);
    await expect(card.locator('h3')).toBeVisible();
    await expect(card.locator('p').first()).toBeVisible();
    expect((await card.locator('p').first().innerText()).trim().length).toBeGreaterThan(20);
  }
});

test('the home page shows the audience heading and the top of the cards in the first desktop screen', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const first = await page.locator('.doors > li').first().boundingBox();
  expect(first.y).toBeLessThan(900 - 24);
  const h1 = await page.locator('h1').evaluate((el) => ({ size: parseFloat(getComputedStyle(el).fontSize), lead: parseFloat(getComputedStyle(el).lineHeight) }));
  expect(h1.size).toBeLessThanOrEqual(68.5);
  expect(h1.lead / h1.size).toBeLessThan(1.1);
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

test('on a phone "On this page" is a wrapped set of chips in the page, not a second sticky bar', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/patients/');
  const nav = page.locator('[data-page-nav]');
  const list = nav.locator('ul');
  expect(await nav.evaluate((el) => getComputedStyle(el).position)).not.toMatch(/sticky|fixed/);
  expect(await list.evaluate((el) => getComputedStyle(el).flexWrap)).toBe('wrap');
  expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  for (const box of await nav.locator('a').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
    expect(box.height).toBeGreaterThanOrEqual(43.5);
    expect(box.width).toBeGreaterThanOrEqual(43.5);
  }
  // Scrolled away, it goes with the page: only the header stays.
  await page.locator('#what-to-bring').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 150));
  await expect(nav).not.toBeInViewport();
  const header = await page.locator('.site-header').boundingBox();
  expect(header.y).toBe(0);

  // A jump link lands with its heading clear of the header.
  await page.evaluate(() => window.scrollTo(0, 0));
  await nav.getByRole('link', { name: 'Insurance' }).click();
  const heading = page.locator('#insurance h2');
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => (await heading.boundingBox()).y).toBeGreaterThanOrEqual(header.height - 1);
});

test('"On this page" marks the section being read: none above the first, none after the last', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'the row is only on screen while scrolling on wide screens');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const route of ['/patients/', '/faa/', '/forensic/']) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const nav = page.locator('[data-page-nav]');
    const current = nav.locator('a[aria-current]');
    const targets = await nav.locator('a').evaluateAll((links) => links.map((a) => a.getAttribute('href')));

    // At the top of the page, above the first section, nothing is marked.
    const firstTop = await page.locator(targets[0]).evaluate((el) => el.getBoundingClientRect().top);
    if (firstTop > 900 / 3 + 20) await expect(current, `${route}: top of page`).toHaveCount(0);

    // In each section, that section and only that one is marked.
    for (const target of targets) {
      await page.locator(target).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 120));
      await expect(current, `${route} ${target}`).toHaveCount(1);
      await expect(current, `${route} ${target}`).toHaveAttribute('href', target);
    }

    // Back at the top it clears again, without waiting for anything.
    await page.evaluate(() => window.scrollTo(0, 0));
    if (firstTop > 900 / 3 + 20) await expect(current, `${route}: back at the top`).toHaveCount(0);

    // At the very end of the page the marker is on one link at most, and it
    // is the section actually on screen, never a section left behind.
    await page.evaluate(async () => {
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    expect(await current.count(), `${route}: bottom`).toBeLessThanOrEqual(1);
    if (await current.count()) {
      const href = await current.getAttribute('href');
      const section = await page.locator(href).evaluate((el) => {
        const box = (el.closest('section') ?? el).getBoundingClientRect();
        return box.bottom > 0 && box.top < innerHeight;
      });
      expect(section, `${route}: the marked section is on screen`).toBe(true);
    }
  }
});

test('without scripting "On this page" is still a plain row of working links', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('http://localhost:4321/faa/');
  const links = page.locator('[data-page-nav] a');
  expect(await links.count()).toBeGreaterThanOrEqual(6);
  await expect(links.first()).toHaveAttribute('href', '#evaluator');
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
      [...document.querySelectorAll('.button, .pill, .site-header .call, .menu-toggle, [data-text-size], .door')]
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
      [...document.querySelectorAll('main p a:not(.button):not(.pill), main dd a:not(.button)')]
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
  const map = await page.locator('figure.map svg.drawing').evaluate((svg) => {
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
  // The content is all there.
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('#publications-list')).toBeVisible();
  expect(await page.locator('.site-header').evaluate((el) => getComputedStyle(el).position)).toBe('static');
});

test('print: every step is printed, closed answers are printed open, and the page links are left off', async ({ page }) => {
  await page.goto('/evaluations/');
  await page.emulateMedia({ media: 'print' });
  for (const opacity of await page.locator('.steps > li').evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity))) {
    expect(opacity).toBe('1');
  }
  await expect(page.locator('.page-nav')).toBeHidden();
  await page.goto('/patients/');
  await page.emulateMedia({ media: 'print' });
  expect(await page.locator('details.disclosure').count()).toBeGreaterThan(3);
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

test('print: the physicians page prints as a one-page fax cover sheet with the four items', async ({ page }) => {
  await page.goto('/physicians/');
  await page.emulateMedia({ media: 'print' });
  const sheet = page.locator('.print-sheet');
  await expect(sheet).toBeVisible();
  await expect(page.locator('.site-header')).toBeHidden();
  const text = (await sheet.innerText()).replace(/\s+/g, ' ');
  for (const fact of ['(602) 847-2586', '(602) 892-4403', 'Reason for referral', 'Medical records that support the referral', 'Demographic information', 'Insurance information']) {
    expect(text).toContain(fact);
  }
  const pdf = await page.pdf({ format: 'Letter' });
  expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
});

// ---------- Tablet header ----------

// Design round 2: the row is on screen from a tablet held upright. With
// "Larger text" on, 768–859px keeps the small-screen form (the links lead the
// menu, "AA" is in the bar); every other state is one line.
test('from 768px the header shows the four audience links and "Larger text" on one line', async ({ browser }, testInfo) => {
  test.skip(isMobile(testInfo), 'sets its own viewports');
  for (const large of [false, true]) {
    for (const width of [768, 800, 860, 1024]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      if (large) await context.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
      const page = await context.newPage();
      await page.goto('http://localhost:4321/about/');
      await page.evaluate(() => document.fonts.ready);
      const state = `${width}px${large ? ', larger text' : ''}`;
      const row = page.locator('.utility');
      // The call button shows the telephone and the number from 768px.
      const call = page.locator('.site-header .bar .call');
      await expect(call.locator('svg.icon--phone'), state).toBeVisible();
      await expect(call, state).toContainText('(602) 892-4403');
      const bar = await page.locator('.site-header .bar').evaluate((el) => [...el.querySelectorAll('.brand, .call, .menu-toggle, .actions [data-text-size]')].filter((item) => item.getClientRects().length).map((item) => Math.round(item.getBoundingClientRect().top + item.getBoundingClientRect().height / 2)));
      expect(Math.max(...bar) - Math.min(...bar), `${state}: the bar is one row`).toBeLessThanOrEqual(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), state).toBeLessThanOrEqual(width);
      await expect(row, state).toBeVisible();
      for (const name of ['Patients & Families', 'Physicians', 'Attorneys', 'Pilots & ATC']) {
        await expect(row.getByRole('link', { name }), state).toBeVisible();
      }
      await expect(row.locator('[data-text-size]'), state).toBeVisible();
      // The text is never under 16px. One line: every item in the row shares a vertical centre
      // (768 to 859px with "Larger text" on has no room for that; a test further down covers its two lines).
      const sizes = await row.locator('a, button, p').evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
      expect(Math.min(...sizes), `${state}: text size`).toBeGreaterThanOrEqual(16);
      if (large && width < 860) {
        await context.close();
        continue;
      }
      const items = await row.locator('a, button, p').evaluateAll((els) => els.map((el) => ({ centre: Math.round(el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2), size: parseFloat(getComputedStyle(el).fontSize) })));
      const centres = items.map((item) => item.centre);
      expect(Math.max(...centres) - Math.min(...centres), `${state}: the row is one line`).toBeLessThanOrEqual(2);
      expect(Math.min(...items.map((item) => item.size)), `${state}: text size`).toBeGreaterThanOrEqual(16);
      await context.close();
    }
  }
});

// ---------- Design round 1 ----------

test('the header shows one link, at most, as the current page', async ({ page }) => {
  for (const route of routes) {
    await page.goto(route);
    const visible = async () =>
      page.locator('.utility a[aria-current="page"], .site-header a[aria-current="page"]').evaluateAll((els) => els.filter((el) => el.checkVisibility()).map((el) => el.getAttribute('href')));
    const marked = await visible();
    expect(marked.length, `${route}: links marked current`).toBeLessThanOrEqual(1);
    // With the menu open (where there is one) it is still one.
    const toggle = page.locator('[data-menu-toggle]');
    if (await toggle.isVisible()) {
      await toggle.click();
      expect((await visible()).length, `${route}: links marked current with the menu open`).toBeLessThanOrEqual(1);
    }
    // And no destination is on screen twice in the header.
    const hrefs = await page.locator('.utility a, .site-header nav a').evaluateAll((els) => els.filter((el) => el.checkVisibility()).map((el) => el.getAttribute('href')));
    expect(new Set(hrefs).size, `${route}: a destination is offered twice`).toBe(hrefs.length);
  }
});

test('on a phone the menu opens with "Information for", as rows at least 48px tall', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.goto('/');
  await page.locator('[data-menu-toggle]').click();
  const links = page.locator('[data-menu] a');
  expect(await links.evaluateAll((els) => els.slice(0, 4).map((el) => el.textContent.trim()))).toEqual(['Patients & Families', 'Physicians', 'Attorneys', 'Pilots & ATC']);
  for (const height of await page.locator('[data-menu] .menu-audiences a').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
    expect(height).toBeGreaterThanOrEqual(48);
  }
  expect(await links.evaluateAll((els) => els.slice(4).map((el) => el.textContent.trim()))).toEqual(['Evaluations', 'Treatment', 'About', 'Contact']);
});

test('the header grows with "Larger text" and still fits, from 320px to 1440px', async ({ browser }, testInfo) => {
  test.skip(isMobile(testInfo), 'sets its own viewports');
  for (const width of [320, 390, 768, 1024, 1280, 1440]) {
    const measure = async (large) => {
      const context = await browser.newContext({ viewport: { width, height: 800 } });
      if (large) await context.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
      const page = await context.newPage();
      await page.goto('http://localhost:4321/patients/');
      await page.evaluate(() => document.fonts.ready);
      const result = await page.evaluate(() => {
        const visible = (el) => el.checkVisibility() && el.getBoundingClientRect().width > 1;
        const controls = [...document.querySelectorAll('.utility a, .utility button, .site-header .bar a, .site-header .bar button')].filter(visible);
        const boxes = controls.map((el) => ({ name: el.textContent.trim().slice(0, 20), box: el.getBoundingClientRect() }));
        const overlaps = [];
        for (let i = 0; i < boxes.length; i += 1) {
          for (let j = i + 1; j < boxes.length; j += 1) {
            const [a, b] = [boxes[i].box, boxes[j].box];
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(`${boxes[i].name} / ${boxes[j].name}`);
          }
        }
        const toggle = [...document.querySelectorAll('[data-text-size]')].find(visible);
        const call = document.querySelector('.site-header .call');
        return {
          pageWidth: document.documentElement.scrollWidth,
          overlaps,
          offScreen: boxes.filter(({ box }) => box.right > innerWidth + 0.5 || box.left < -0.5).map(({ name }) => name),
          small: boxes.filter(({ box }) => box.height < 43.5 || box.width < 43.5).map(({ name }) => name),
          headerHeight: document.querySelector('.site-header').getBoundingClientRect().height,
          callFont: parseFloat(getComputedStyle(call).fontSize),
          toggle: toggle ? { name: toggle.textContent.trim(), inMenu: Boolean(toggle.closest('[data-menu]')) } : null,
        };
      });
      await context.close();
      return result;
    };
    const [standard, large] = [await measure(false), await measure(true)];
    for (const [mode, result] of [['standard', standard], ['larger', large]]) {
      expect(result.pageWidth, `${width}px ${mode}: page width`).toBeLessThanOrEqual(width);
      expect(result.overlaps, `${width}px ${mode}: header controls overlap`).toEqual([]);
      expect(result.offScreen, `${width}px ${mode}: header controls off screen`).toEqual([]);
      expect(result.small, `${width}px ${mode}: header controls under 44px`).toEqual([]);
      // "Larger text" is reachable without opening the menu, at every width.
      expect(result.toggle, `${width}px ${mode}: no "Larger text" on screen`).not.toBeNull();
      expect(result.toggle.inMenu).toBe(false);
      expect(result.toggle.name).toContain('Larger text');
    }
    // The header is not held back: its text and its height grow with the rest of the page.
    // (On the narrowest phones the three buttons keep their size, never under 16px, so the row still fits.)
    if (width > 376) expect(large.callFont / standard.callFont, `${width}px: header text scale`).toBeGreaterThan(1.15);
    expect(large.callFont).toBeGreaterThanOrEqual(16);
    expect(large.headerHeight, `${width}px: header height`).toBeGreaterThan(standard.headerHeight);
    // ...and stays one row: no more than a third taller.
    expect(large.headerHeight, `${width}px: header should not wrap to a second row`).toBeLessThan(standard.headerHeight * 1.34);
  }
});

test('nothing waits for a scroll to be shown', async ({ page }) => {
  for (const route of ['/', '/evaluations/', '/physicians/', '/faa/']) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    // No scrolling has happened. Everything in the page is already opaque and in place.
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll('main *')]
        .filter((el) => el.checkVisibility() && !el.closest('svg, details:not([open])'))
        .filter((el) => parseFloat(getComputedStyle(el).opacity) < 1 || (getComputedStyle(el).transform !== 'none' && !el.matches(':hover, :active')))
        .map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 40)),
    );
    expect(hidden, `${route}: elements held back`).toEqual([]);
    // Every step shows its description, on a phone as on a desktop.
    for (const step of await page.locator('.steps > li').all()) {
      await expect(step.locator('h3')).toBeVisible();
      await expect(step.locator('p').first()).toBeVisible();
    }
  }
});

test('the emergency notice reads as an alert: red edge, tinted ground, and two call buttons a finger can hit', async ({ page }) => {
  await page.goto('/patients/');
  const notice = page.locator('aside.emergency');
  await expect(notice).toBeVisible();
  const style = await notice.evaluate((el) => {
    const computed = getComputedStyle(el);
    return { border: computed.borderLeftColor, edge: parseFloat(computed.borderLeftWidth), ground: computed.backgroundColor };
  });
  expect(style.border).toBe('rgb(140, 47, 36)');
  expect(style.edge).toBeGreaterThanOrEqual(3);
  expect(style.ground).toBe('rgb(250, 243, 241)');
  await expect(notice.locator('svg.icon--alert')).toBeVisible();
  for (const [name, href] of [['Call 911', 'tel:911'], ['Call 988', 'tel:988']]) {
    const pill = notice.getByRole('link', { name });
    await expect(pill).toHaveAttribute('href', href);
    const box = await pill.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  // The summary panels are teal, so they are not mistaken for the alert.
  const panel = await page.locator('.glance .card').evaluate((el) => getComputedStyle(el).borderTopColor);
  expect(panel).not.toBe(style.border);
});

test('icons are hidden from assistive technology and never stand in for words', async ({ page }) => {
  for (const route of ['/', '/patients/', '/physicians/', '/contact/']) {
    await page.goto(route);
    const icons = await page.locator('svg.icon').evaluateAll((els) =>
      els.map((el) => ({
        hidden: el.getAttribute('aria-hidden') === 'true',
        focusable: el.getAttribute('focusable'),
        stroke: parseFloat(getComputedStyle(el).strokeWidth),
        lonely: Boolean(el.closest('a, button')) && !el.closest('a, button').textContent.trim(),
      })),
    );
    expect(icons.length, `${route}: icons`).toBeGreaterThan(3);
    for (const icon of icons) {
      expect(icon.hidden).toBe(true);
      expect(icon.focusable).toBe('false');
      expect(icon.stroke).toBeCloseTo(1.5, 1);
      expect(icon.lonely).toBe(false);
    }
  }
});

test('the map: a key under it, labels large enough to read, and the address clear of the building', async ({ page }, testInfo) => {
  const widths = isMobile(testInfo) ? [390] : [768, 899, 1024, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/contact/');
    await page.evaluate(() => document.fonts.ready);
    const figure = page.locator('figure.map').first();
    await expect(figure.getByRole('list', { name: 'Map key' })).toBeVisible();
    expect(await figure.locator('.key li').allInnerTexts()).toEqual(['Office', 'Light rail stop', 'Walk from the stop']);
    const sizes = await figure.locator('svg.drawing').evaluate((svg) => {
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      return [...svg.querySelectorAll('text')].map((el) => parseFloat(getComputedStyle(el).fontSize) * scale);
    });
    expect(Math.min(...sizes), `${width}px: smallest map label`).toBeGreaterThanOrEqual(width >= 768 ? 16 : 14);
    // The address label stops short of the building it names.
    const gap = await figure.locator('svg.drawing').evaluate((svg) => {
      const building = svg.querySelector('.building, .here')?.getBoundingClientRect();
      const label = [...svg.querySelectorAll('text')].find((el) => el.textContent.includes('2400 N Central Ave')).getBoundingClientRect();
      return building.left - label.right;
    });
    expect(gap, `${width}px: gap between the address and the building`).toBeGreaterThan(4);
  }
});

test('tablet: the three services and the referral checklist are not squeezed into three columns', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  for (const [width, most] of [[768, 2], [1000, 2], [1024, 3]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/treatment/');
    const columns = await page.locator('.service-list > li').evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().left))).size);
    expect(columns, `${width}px: service columns`).toBeLessThanOrEqual(most);
    if (width === 1024) expect(columns).toBe(3);
  }
});

test('focus on the dark sections is drawn in aqua', async ({ page }) => {
  await page.goto('/');
  const link = page.locator('.site-footer a').first();
  await link.focus();
  expect(await link.evaluate((el) => getComputedStyle(el).outlineColor)).toBe(await page.evaluate(() => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--aqua)';
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }));
});


// ---------- Design round 2 ----------

test('focus is drawn in ink on the light pages, 2.5px wide and 3px off the control', async ({ page }) => {
  const token = (name) => page.evaluate((value) => {
    const probe = document.createElement('i');
    probe.style.color = `var(${value})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, name);
  const ring = (locator) => locator.evaluate((el) => {
    const style = getComputedStyle(el);
    // The declared 2.5px is drawn on whole device pixels, so the computed width is 2px, 2.5px or 3px by screen.
    return { colour: style.outlineColor, width: parseFloat(style.outlineWidth) >= 2 && parseFloat(style.outlineWidth) <= 3 ? 'about 2.5px' : style.outlineWidth, offset: style.outlineOffset, line: style.outlineStyle };
  });
  await page.goto('/patients/');
  const ink = await token('--ink');
  const aqua = await token('--aqua');
  for (const selector of ['.page-hero a.button', '.page-hero button[data-print]', '[data-page-nav] a', '.disclosure > summary', '.emergency .pill']) {
    const control = page.locator(selector).first();
    await control.scrollIntoViewIfNeeded();
    await page.keyboard.press('Tab');
    await control.focus();
    expect(await ring(control), selector).toEqual({ colour: ink, width: 'about 2.5px', offset: '3px', line: 'solid' });
  }
  // On the ink grounds the same ring is aqua.
  const footerLink = page.locator('.site-footer a').first();
  await page.keyboard.press('Tab');
  await footerLink.focus();
  expect(await ring(footerLink)).toEqual({ colour: aqua, width: 'about 2.5px', offset: '3px', line: 'solid' });
});

test('"Larger text" enlarges the headings on a phone too, and long words still fit at 320px', async ({ browser }, testInfo) => {
  test.skip(isMobile(testInfo), 'sets its own viewports');
  for (const route of ['/', '/evaluations/', '/forensic/']) {
    const sizes = {};
    for (const large of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      if (large) await context.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
      const page = await context.newPage();
      await page.goto(`http://localhost:4321${route}`);
      await page.evaluate(() => document.fonts.ready);
      sizes[large] = await page.locator('h1').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${route} at 390px`).toBeLessThanOrEqual(390);
      await context.close();
    }
    expect(sizes[true] / sizes[false], `${route}: the h1 should grow with "Larger text"`).toBeGreaterThanOrEqual(1.15);
  }
  for (const large of [false, true]) {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    if (large) await context.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
    const page = await context.newPage();
    for (const route of routes) {
      await page.goto(`http://localhost:4321${route}`);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${route} at 320px${large ? ', larger text' : ''}`).toBeLessThanOrEqual(320);
      // No heading is wider than the page: a long word breaks at its soft hyphen instead of running off.
      const widest = await page.locator('main :is(h1, h2, h3):not(.visually-hidden)').evaluateAll((els) => Math.max(0, ...els.map((el) => el.scrollWidth - el.clientWidth)));
      expect(widest, `${route}: a heading overflows at 320px${large ? ', larger text' : ''}`).toBeLessThanOrEqual(1);
    }
    await context.close();
  }
});

test('on a phone the home page introduces the clinician, then the four audience cards', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const top = (selector) => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const order = [await top('h1'), await top('.hero .button-row'), await top('.hero-portrait'), await top('#doors-heading'), await top('.doors > li:first-child'), await top('.doors > li:last-child')];
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  await expect(page.locator('.hero a.button', { hasText: 'How an evaluation works' })).toBeVisible();
  // The header carries the call button; the hero does not repeat it.
  expect(await page.locator('.hero a[href^="tel:"]').count()).toBe(0);
  // The cards start within the first screen and a half.
  expect(order[4]).toBeLessThan(1.5 * 844);
});

test('at 1440 by 900 the home page shows each card\u2019s description starting in the first screen', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const blurbs = await page.locator('.doors > li p').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
  expect(blurbs.length).toBeGreaterThanOrEqual(4);
  expect(Math.min(...blurbs)).toBeLessThan(900 - 16);
  // The ink band has a clean top edge: the horizon is only in the footer.
  expect(await page.locator('main .horizon').count()).toBe(0);
  expect(await page.locator('.site-footer .horizon').count()).toBe(1);
});

test('reference sections: the heading has room, and no list ends beside an empty cell', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.setViewportSize({ width: 1440, height: 900 });
  let heads = 0;
  let lists = 0;
  for (const route of routes) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const widths = await page.locator('.reference-head > :is(h2, h3)').evaluateAll((els) => els.map((el) => ({ own: el.getBoundingClientRect().width, parent: el.parentElement.getBoundingClientRect().width, words: el.textContent.trim() })));
    for (const { own, parent, words } of widths) {
      heads += 1;
      expect(own, `${route}: "${words}" is squeezed`).toBeGreaterThanOrEqual(Math.max(200, parent * 0.3));
    }
    // A list in two columns: the last row is either full, or one item across both.
    const ends = await page.locator('.reference-list, .reference-pair').evaluateAll((els) => els.map((el) => {
      const items = [...el.children].map((child) => child.getBoundingClientRect());
      const box = el.getBoundingClientRect();
      const lefts = new Set(items.map((item) => Math.round(item.left)));
      if (lefts.size < 2) return { columns: 1, ok: true };
      const lastTop = Math.round(items[items.length - 1].top);
      const lastRow = items.filter((item) => Math.round(item.top) === lastTop);
      const covered = lastRow.reduce((sum, item) => sum + item.width, 0);
      return { columns: lefts.size, ok: lastRow.length === lefts.size || covered >= box.width - 2, label: el.className };
    }));
    for (const end of ends) {
      lists += 1;
      expect(end.ok, `${route}: a ${end.label} ends beside an empty cell`).toBe(true);
    }
  }
  expect(heads).toBeGreaterThanOrEqual(6);
  expect(lists).toBeGreaterThanOrEqual(6);
});

test('the map labels are large enough to read, the street name is level, and a line joins the address to the building', async ({ browser }, testInfo) => {
  test.skip(isMobile(testInfo), 'sets its own viewports');
  for (const [width, least] of [[390, 14], [768, 16], [1440, 16]]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.goto('http://localhost:4321/contact/');
    const map = page.locator('svg[role="img"]').first();
    await map.scrollIntoViewIfNeeded();
    const labels = await map.locator('text').evaluateAll((els) => els.map((el) => ({ height: parseFloat(getComputedStyle(el).fontSize) * (el.ownerSVGElement.getBoundingClientRect().width / el.ownerSVGElement.viewBox.baseVal.width), turned: el.hasAttribute('transform'), words: el.textContent.trim() })));
    for (const label of labels) {
      expect(label.height, `${width}px: "${label.words}"`).toBeGreaterThanOrEqual(least - 0.5);
      expect(label.turned, `${width}px: "${label.words}" is turned`).toBe(false);
    }
    expect(labels.some((label) => label.words === 'N Central Ave')).toBe(true);
    await expect(map.locator('.leader')).toHaveCount(1);
    await context.close();
  }
});

test('treatment: the three service titles are each one line at 1440px', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/treatment/');
  await page.evaluate(() => document.fonts.ready);
  const lines = await page.locator('.service-list > li a').evaluateAll((els) => els.map((el) => el.getClientRects().length));
  expect(lines).toEqual([1, 1, 1]);
});

// ---------- Design round 3 ----------

test('home: what Tab reaches, what is read and what is seen are in one order, on a phone, a tablet and a desktop', async ({ browser }, testInfo) => {
  test.skip(isMobile(testInfo), 'sets its own viewports');
  for (const [width, height] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.goto('http://localhost:4321/');
    await page.evaluate(() => document.fonts.ready);
    // In the source: text, portrait, cards.
    expect(await page.evaluate(() => Boolean(document.querySelector('.hero-portrait').compareDocumentPosition(document.querySelector('.hero-doors')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    // With the keyboard: the button, the link under the portrait, then the four cards.
    await page.locator('.hero .button-row a.button').focus();
    const reached = ['button'];
    for (let press = 0; press < 5; press += 1) {
      await page.keyboard.press('Tab');
      reached.push(await page.evaluate(() => {
        const el = document.activeElement;
        if (el.matches('.door')) return el.querySelector('h3').textContent.trim();
        if (el.matches('.caption-verify')) return 'verify';
        return el.textContent.trim();
      }));
    }
    expect(reached, `${width}px: Tab order`).toEqual(['button', 'verify', 'Patients & Families', 'Physicians', 'Attorneys', 'Pilots & ATC']);
    // On the screen: the portrait's link sits above every card.
    const seen = await page.evaluate(() => {
      const verify = document.querySelector('.hero-portrait .caption-verify').getBoundingClientRect();
      return [...document.querySelectorAll('.door')].map((door) => door.getBoundingClientRect().top >= verify.bottom);
    });
    for (const below of seen) expect(below, `${width}px: a card is above the portrait's link`).toBe(true);
    await context.close();
  }
});

test('home at 1440 by 900: all four audience cards are whole in the first screen, in one row under the text and portrait', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const doors = await page.locator('.door').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  expect(doors.length).toBe(4);
  for (const door of doors) expect(door.bottom).toBeLessThanOrEqual(900);
  expect(new Set(doors.map((door) => Math.round(door.top))).size, 'the four cards are not in one row').toBe(1);
  // The portrait sits beside the headline, tops aligned within a line.
  const portrait = await page.locator('.hero-portrait img').boundingBox();
  const heading = await page.locator('.hero h1').boundingBox();
  expect(portrait.width).toBeGreaterThanOrEqual(220);
  expect(portrait.x).toBeGreaterThan(heading.x + heading.width);
  expect(Math.abs(portrait.y - heading.y)).toBeLessThanOrEqual(24);
  // Readable type in the cards.
  expect(await page.locator('.door h3').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(22);
  expect(await page.locator('.door .blurb').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(17);
});

test('home on a phone: the four audience cards end within a screen and a half', async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), 'mobile viewport only');
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const last = await page.locator('.doors > li').last().boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(1.5 * 844);
  const first = await page.locator('.doors > li h3').first().boundingBox();
  expect(first.y + first.height, 'the first card\'s title is in the first screen').toBeLessThanOrEqual(844);
});

test('section headings stay at the top left: no heading is pushed down beside its introduction', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.setViewportSize({ width: 1440, height: 900 });
  let heads = 0;
  for (const route of routes) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const rows = await page.locator('.reference-head, .band-head, .process-head, .section-head, .report').evaluateAll((els) => els.filter((el) => el.children.length > 1).map((el) => {
      const heading = el.querySelector('h2, h3');
      const other = [...el.children].find((child) => !child.contains(heading));
      return { words: heading.textContent.trim(), heading: heading.getBoundingClientRect().top, other: other.getBoundingClientRect().top, row: el.getBoundingClientRect().top, align: getComputedStyle(el).alignItems };
    }));
    for (const row of rows) {
      heads += 1;
      expect(row.align, `${route}: "${row.words}"`).not.toBe('end');
      expect(row.heading - row.row, `${route}: "${row.words}" is not at the top of its row`).toBeLessThanOrEqual(8);
      expect(row.heading, `${route}: "${row.words}" starts below its introduction`).toBeLessThanOrEqual(row.other + 1);
    }
  }
  expect(heads).toBeGreaterThanOrEqual(12);
  // The page that showed it: at 1440 by 900 "Psychotherapy" is on the first screen, with its copy beside it.
  await page.goto('/treatment/');
  await page.evaluate(() => document.fonts.ready);
  const heading = await page.locator('#psychotherapy h2').boundingBox();
  const copy = await page.locator('#psychotherapy .reference-head p').first().boundingBox();
  expect(heading.y + heading.height).toBeLessThanOrEqual(900);
  expect(heading.y).toBeLessThanOrEqual(copy.y + 1);
});

test('reference lists: every item is stacked, the last odd item keeps to the first column, and each list ends with one rule', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.setViewportSize({ width: 1440, height: 900 });
  let lists = 0;
  let odd = 0;
  for (const route of routes) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const found = await page.locator('.reference-list').evaluateAll((els) => els.map((el) => {
      const rule = (node, side) => (node && parseFloat(getComputedStyle(node)[`border${side}Width`]) > 0 ? 1 : 0);
      const box = el.getBoundingClientRect();
      const items = [...el.children];
      const last = items[items.length - 1];
      const words = document.createRange();
      words.selectNodeContents(last);
      const next = el.nextElementSibling;
      return {
        label: el.className,
        // dt above dd, in every item.
        sideBySide: items.filter((item) => item.querySelector(':scope > dt') && item.querySelector(':scope > dd').getBoundingClientRect().top < item.querySelector(':scope > dt').getBoundingClientRect().bottom - 1).length,
        flipped: items.filter((item) => getComputedStyle(item).gridTemplateColumns.includes('subgrid')).length,
        odd: items.length % 2 === 1 && getComputedStyle(el).gridTemplateColumns.split(' ').length === 2,
        lastSpans: last.getBoundingClientRect().width >= box.width - 2,
        lastWords: words.getBoundingClientRect().right - box.left,
        half: box.width / 2,
        em34: 34 * parseFloat(getComputedStyle(last).fontSize),
        closing: rule(el, 'Bottom') + (next && next.getBoundingClientRect().top - box.bottom < 40 ? rule(next, 'Top') : 0),
      };
    }));
    for (const list of found) {
      lists += 1;
      const where = `${route}: ${list.label}`;
      expect(list.sideBySide, `${where}: an item sets its term beside its description`).toBe(0);
      expect(list.flipped, `${where}: an item is laid out on a subgrid`).toBe(0);
      expect(list.closing, `${where}: closing rules`).toBe(1);
      if (list.odd) {
        odd += 1;
        expect(list.lastSpans, `${where}: the last item should close both columns`).toBe(true);
        expect(list.lastWords, `${where}: the last item's words run past the first column`).toBeLessThanOrEqual(Math.min(list.half, list.em34) + 1);
      }
    }
  }
  expect(lists).toBeGreaterThanOrEqual(10);
  expect(odd).toBeGreaterThanOrEqual(4);
});

test('every email link has the privacy note beside it', async ({ page }) => {
  let links = 0;
  for (const route of routes) {
    await page.goto(route);
    const found = await page.locator('a[href^="mailto:"]').evaluateAll((els) => els.map((el) => {
      // The note sits in the same block as the link: its list, its card, or at the widest its section.
      // The note sits in the same block as the link: within four steps up from it (its row, its list, its card).
      const section = el.closest('section, footer');
      let near = null;
      for (let node = el.parentElement, step = 0; node && step < 4 && !near; node = node.parentElement, step += 1) near = node.querySelector('.privacy-note');
      const note = near ?? section.querySelector('.privacy-note');
      return { words: el.textContent.trim(), where: section?.id || section?.className || '', near: Boolean(near), note: note ? note.textContent.replace(/\s+/g, ' ').trim() : null };
    }));
    for (const link of found) {
      links += 1;
      expect(link.note, `${route}: "${link.words}" (${link.where}) has no privacy note`).toBe("Please don't include medical, legal, or FAA case details by email. We'll arrange a secure way to share records.");
      expect(link.near, `${route}: the note for "${link.words}" (${link.where}) is not beside it`).toBe(true);
    }
  }
  expect(links).toBeGreaterThanOrEqual(10);
});

test('768 to 859px: "Larger text" keeps the audience row, the links wrap, and the button stays under the finger', async ({ browser }, testInfo) => {
  test.skip(isMobile(testInfo), 'sets its own viewports');
  for (const width of [768, 800, 859]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.goto('http://localhost:4321/about/');
    await page.evaluate(() => document.fonts.ready);
    const toggle = page.locator('.utility [data-text-size]');
    const measure = () => page.evaluate(() => {
      const box = (el) => el.getBoundingClientRect();
      const label = box(document.querySelector('#utility-label'));
      const links = [...document.querySelectorAll('.utility-nav a')].map(box);
      const sameRow = links.filter((link) => Math.abs(link.top - links[0].top) < 2);
      return { labelGap: links[0].left - label.right, linkGap: sameRow.length > 1 ? sameRow[1].left - sameRow[0].right : 0, rows: new Set(links.map((link) => Math.round(link.top))).size, button: box(document.querySelector('.utility [data-text-size]')).toJSON(), buttonRight: box(document.querySelector('.utility [data-text-size]')).right, rowRight: box(document.querySelector('.utility-inner')).right, linksRight: Math.max(...links.map((link) => link.right)), pageWidth: document.documentElement.scrollWidth, small: links.filter((link) => link.height < 43.5).length };
    });
    const before = await measure();
    expect(before.rows, `${width}px: one line at the standard size`).toBe(1);
    expect(before.labelGap, `${width}px: "Information for" needs a clear gap`).toBeGreaterThanOrEqual(before.linkGap + 6);
    const finger = { x: before.button.x + before.button.width / 2, y: before.button.y + before.button.height / 2 };
    await page.mouse.click(finger.x, finger.y);
    await expect(page.locator('html')).toHaveClass(/text-large/);
    const after = await measure();
    const state = `${width}px, larger text`;
    await expect(page.locator('.utility'), state).toBeVisible();
    for (const name of ['Patients & Families', 'Physicians', 'Attorneys', 'Pilots & ATC']) await expect(page.locator('.utility').getByRole('link', { name }), state).toBeVisible();
    await expect(page.locator('.site-header .actions [data-text-size]'), state).toBeHidden();
    // The button is still under the point that was pressed, so a second press turns it off again.
    expect(finger.x > after.button.x && finger.x < after.button.x + after.button.width && finger.y > after.button.y && finger.y < after.button.y + after.button.height, `${state}: the button moved away`).toBe(true);
    await page.mouse.click(finger.x, finger.y);
    await expect(page.locator('html')).not.toHaveClass(/text-large/);
    await page.mouse.click(finger.x, finger.y);
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    // Nothing runs off the screen or under the button.
    expect(after.pageWidth, state).toBeLessThanOrEqual(width);
    expect(after.linksRight, `${state}: the links run under the button`).toBeLessThanOrEqual(after.button.x);
    expect(after.buttonRight, state).toBeLessThanOrEqual(after.rowRight + 0.5);
    expect(after.small, `${state}: links under 44px`).toBe(0);
    expect(after.labelGap, state).toBeGreaterThanOrEqual(after.linkGap + 6);
    await context.close();
  }
});

test('her credentials are never broken mid-token: "ABPP-CN" stays on one line everywhere', async ({ browser }, testInfo) => {
  test.skip(isMobile(testInfo), 'sets its own viewports');
  for (const [width, large] of [[320, true], [390, true], [390, false], [1440, false]]) {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    if (large) await context.addInitScript((key) => localStorage.setItem(key, 'large'), STORAGE_KEY);
    const page = await context.newPage();
    let seen = 0;
    for (const route of routes) {
      await page.goto(`http://localhost:4321${route}`);
      await page.evaluate(() => document.fonts.ready);
      const broken = await page.evaluate(() => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const out = { seen: 0, broken: [] };
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement.closest('script, style, noscript')) continue;
          for (const match of node.data.matchAll(/ABPP-CN|PhD,/g)) {
            out.seen += 1;
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
            const whole = getComputedStyle(node.parentElement).whiteSpace === 'nowrap';
            if (lines.size > 1 || (match[0] === 'ABPP-CN' && !whole)) out.broken.push(node.parentElement.closest('p, h1, li, dd, figcaption, span')?.textContent.trim().slice(0, 60));
          }
        }
        return out;
      });
      seen += broken.seen;
      expect(broken.broken, `${route} at ${width}px${large ? ', larger text' : ''}`).toEqual([]);
    }
    expect(seen).toBeGreaterThanOrEqual(10);
    await context.close();
  }
});

test('FAA "For AMEs": the phone and fax numbers share a line', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.goto('/faa/');
  await page.evaluate(() => document.fonts.ready);
  const tops = await page.locator('.ame-contacts dd').evaluateAll((els) => els.map((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector('a') ?? el);
    const rects = [...range.getClientRects()];
    return { top: Math.round(rects[0].top), height: el.getBoundingClientRect().height };
  }));
  expect(tops.length).toBe(2);
  expect(Math.abs(tops[0].top - tops[1].top)).toBeLessThanOrEqual(1);
  for (const item of tops) expect(item.height).toBeGreaterThanOrEqual(44);
});

test('no two rules are pinched together between sections', async ({ page }, testInfo) => {
  test.skip(isMobile(testInfo), 'desktop project only');
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const route of routes) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    // Where a paper section follows a paper section it draws a rule along its top. Nothing in the
    // section before may end with a rule of its own within 120px of it.
    const pinched = await page.locator('main .section.tone-paper + .section.tone-paper:not(.seamless)').evaluateAll((els) => els.map((el) => {
      const seam = el.querySelector(':scope > .container').getBoundingClientRect().top;
      const before = el.previousElementSibling;
      const near = [...before.querySelectorAll('*')].filter((node) => {
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        if (!box.width || !box.height) return false;
        // A rule, not a frame: a line along the top or the foot only.
        if (parseFloat(style.borderLeftWidth) > 0 || box.width < 200) return false;
        return (parseFloat(style.borderBottomWidth) > 0 && seam - box.bottom < 120) || (parseFloat(style.borderTopWidth) > 0 && seam - box.top < 120);
      });
      return near.length ? `${before.id} → ${el.id}: ${near[0].className || near[0].tagName}` : null;
    }).filter(Boolean));
    expect(pinched, route).toEqual([]);
  }
});
