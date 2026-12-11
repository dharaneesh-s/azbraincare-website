// Checks the preview build (`npm run test:base`): the whole site built with
// SITE_BASE=/azbraincare-website/ into dist-base/. Under the default base "/"
// a hard-coded href="/contact/" looks fine; here it fails. SITE_NOINDEX is
// deliberately not set: a sub-path build has to be noindex by itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attr, loadPages, loadPagesAnd404, tags, walk } from './helpers.mjs';

const BASE = '/azbraincare-website/';
const ORIGIN = 'https://azbraincare.com';
const DIST = fileURLToPath(new URL('../dist-base/', import.meta.url));
// Routes only; the 404 page is checked with them where it applies.
const pages = loadPages(DIST);
const allPages = loadPagesAnd404(DIST);

const srcsetUrls = (value) => (value ?? '').split(',').map((part) => part.trim().split(/\s+/)[0]);

/** Every URL the page asks the browser to follow or fetch. */
function pageUrls(html) {
  return [
    ...tags(html, 'a').map((tag) => attr(tag, 'href')),
    ...tags(html, 'link').map((tag) => attr(tag, 'href')),
    ...['img', 'script', 'source', 'video'].flatMap((name) => tags(html, name).map((tag) => attr(tag, 'src'))),
    ...tags(html, 'video').map((tag) => attr(tag, 'poster')),
    ...['img', 'source'].flatMap((name) => tags(html, name).flatMap((tag) => srcsetUrls(attr(tag, 'srcset')))),
  ].filter(Boolean);
}

test('the preview build produced pages, including the homepage', () => {
  assert.ok(pages.some((page) => page.route === '/'), 'dist-base/index.html is missing — run `npm run test:base`');
});

test('the 404 page is part of the preview build', () => {
  assert.ok(allPages.some((page) => page.route === '/404.html'), 'dist-base/404.html is missing');
});

test('.nojekyll is published, so GitHub Pages serves the _astro directory', () => {
  assert.ok(existsSync(join(DIST, '.nojekyll')), 'dist-base/.nojekyll is missing: Jekyll would drop /_astro/');
  assert.ok(existsSync(join(DIST, '_astro')), 'dist-base/_astro is missing');
});

test('every root-relative URL on every page starts with the base path', () => {
  for (const { route, html } of allPages) {
    const rootRelative = pageUrls(html).filter((url) => url.startsWith('/') && !url.startsWith('//'));
    assert.ok(rootRelative.length > 0, `${route} has no internal URLs to check`);
    for (const url of rootRelative) {
      assert.ok(url.startsWith(BASE), `${route}: "${url}" ignores the base path — build it with withBase()`);
    }
  }
});

test('nav links carry the base path on every page', () => {
  for (const { route, html } of allPages) {
    const hrefs = tags(html, 'a').map((tag) => attr(tag, 'href'));
    for (const target of ['evaluations/', 'treatment/', 'forensic/', 'faa/', 'about/', 'contact/', 'patients/', 'physicians/']) {
      assert.ok(hrefs.includes(`${BASE}${target}`), `${route} has no nav link to ${BASE}${target}`);
    }
  }
});

test('canonical URLs still point at the production origin, without the base path', () => {
  for (const { route, html } of pages) {
    const canonical = tags(html, 'link').find((tag) => attr(tag, 'rel') === 'canonical');
    assert.equal(canonical && attr(canonical, 'href'), `${ORIGIN}${route}`, `${route} canonical is wrong`);
    assert.ok(!html.includes(`${ORIGIN}${BASE}`), `${route}: the base path leaked into a production URL`);
  }
});

test('the preview ships no sitemap, and no file names a production URL with the base path', () => {
  const files = walk(DIST);
  assert.deepEqual(files.filter((file) => /sitemap[^/]*\.xml$/.test(file)), [], 'a preview build should not ship a sitemap');
  for (const file of files.filter((name) => /\.(html|xml|txt|json)$/.test(name))) {
    assert.ok(!readFileSync(file, 'utf8').includes(`${ORIGIN}${BASE}`), `${file}: the base path leaked into a production URL`);
  }
  for (const { route, html } of allPages) {
    assert.ok(!tags(html, 'link').some((tag) => attr(tag, 'rel') === 'sitemap'), `${route} links to a sitemap that is not built`);
  }
});

test('every preview page is noindex, without SITE_NOINDEX being set', () => {
  for (const { route, html } of allPages) {
    const robots = tags(html, 'meta').find((tag) => attr(tag, 'name') === 'robots');
    assert.equal(robots && attr(robots, 'content'), 'noindex, nofollow', `${route} is missing the noindex meta`);
  }
});
