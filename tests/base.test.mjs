// Checks the preview build (`npm run test:base`): the site built with
// SITE_BASE=/azbraincare-website/ SITE_NOINDEX=1 into dist-base/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = '/azbraincare-website/';
const file = fileURLToPath(new URL('../dist-base/index.html', import.meta.url));
const html = existsSync(file) ? readFileSync(file, 'utf8') : '';
const urls = (name, attribute) =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*\\s${attribute}="([^"]*)"`, 'gi'))].map((m) => m[1]);

test('the preview build exists', () => {
  assert.ok(html, 'dist-base/index.html is missing — run `npm run test:base`');
});

test('every root-relative URL starts with the base path', () => {
  const found = [
    ...urls('a', 'href'),
    ...urls('link', 'href'),
    ...urls('img', 'src'),
    ...urls('script', 'src'),
    ...urls('source', 'srcset').flatMap((set) => set.split(',').map((part) => part.trim().split(' ')[0])),
  ].filter((url) => url.startsWith('/'));
  assert.ok(found.length > 10, 'expected the homepage to contain internal URLs');
  for (const url of found) {
    assert.ok(url.startsWith(BASE), `"${url}" ignores the base path`);
  }
});

test('nav links carry the base path', () => {
  for (const route of ['evaluations/', 'treatment/', 'forensic/', 'faa/', 'about/', 'contact/']) {
    assert.ok(urls('a', 'href').includes(`${BASE}${route}`), `no nav link to ${BASE}${route}`);
  }
});

test('canonical and JSON-LD still point at the production origin', () => {
  assert.ok(html.includes('<link rel="canonical" href="https://azbraincare.com/">'));
  assert.ok(html.includes('"url":"https://azbraincare.com/"'));
  assert.ok(!html.includes('azbraincare.com/azbraincare-website'), 'base path leaked into a production URL');
});

test('preview builds are noindex', () => {
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
});
