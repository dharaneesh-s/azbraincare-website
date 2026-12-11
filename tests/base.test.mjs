// Checks the preview build (`npm run test:base`): the whole site built with
// SITE_BASE=/azbraincare-website/ SITE_NOINDEX=1 into dist-base/. Under the
// default base "/" a hard-coded href="/contact/" looks fine; here it fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { attr, loadPages, tags } from './helpers.mjs';

const BASE = '/azbraincare-website/';
const ORIGIN = 'https://azbraincare.com';
const pages = loadPages(fileURLToPath(new URL('../dist-base/', import.meta.url)));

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

test('every root-relative URL on every page starts with the base path', () => {
  for (const { route, html } of pages) {
    const rootRelative = pageUrls(html).filter((url) => url.startsWith('/') && !url.startsWith('//'));
    assert.ok(rootRelative.length > 0, `${route} has no internal URLs to check`);
    for (const url of rootRelative) {
      assert.ok(url.startsWith(BASE), `${route}: "${url}" ignores the base path — build it with withBase()`);
    }
  }
});

test('nav links carry the base path on every page', () => {
  for (const { route, html } of pages) {
    const hrefs = tags(html, 'a').map((tag) => attr(tag, 'href'));
    for (const target of ['evaluations/', 'treatment/', 'forensic/', 'faa/', 'about/', 'contact/']) {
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

test('every preview page is noindex', () => {
  for (const { route, html } of pages) {
    const robots = tags(html, 'meta').find((tag) => attr(tag, 'name') === 'robots');
    assert.equal(robots && attr(robots, 'content'), 'noindex, nofollow', `${route} is missing the noindex meta`);
  }
});
