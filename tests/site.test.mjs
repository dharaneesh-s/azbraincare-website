// Static checks over the built site. Run after `astro build`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attr, loadPages, tags, walk } from './helpers.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const ORIGIN = 'https://azbraincare.com';

// Routes linked from the nav and audience doors that later tasks build.
// Each task removes the routes it ships; the final task asserts this is empty.
export const PENDING_ROUTES = [
  '/patients/',
  '/physicians/',
  '/forensic/',
  '/faa/',
  '/about/',
  '/contact/',
  '/privacy/',
];

const FORBIDDEN = [
  'world-class',
  'cutting-edge',
  'state-of-the-art',
  'our psychologists',
  'more than 10 years',
  'distinguished speaker',
  'specializing in epilepsy',
  'lorem',
  'TODO',
  'HIMS Neuropsychologist',
];

const pages = loadPages(DIST);

const title = (html) => html.match(/<title>([^<]*)<\/title>/i)?.[1].trim() ?? '';
const description = (html) => {
  const tag = tags(html, 'meta').find((t) => attr(t, 'name') === 'description');
  return tag ? (attr(tag, 'content') ?? '').trim() : '';
};

test('the build produced pages, including the homepage', () => {
  assert.ok(pages.length > 0, 'no dist/**/index.html found — run `astro build` first');
  assert.ok(pages.some((p) => p.route === '/'), 'dist/index.html is missing');
});

test('every page has exactly one <h1>', () => {
  for (const { route, html } of pages) {
    assert.equal(tags(html, 'h1').length, 1, `${route} should have exactly one <h1>`);
  }
});

test('titles and meta descriptions are unique and non-empty; description length 70–170', () => {
  const titles = new Map();
  const descriptions = new Map();
  for (const { route, html } of pages) {
    const t = title(html);
    const d = description(html);
    assert.ok(t, `${route} has an empty <title>`);
    assert.ok(d, `${route} has an empty meta description`);
    assert.ok(d.length >= 70 && d.length <= 170, `${route} description is ${d.length} chars (want 70–170)`);
    assert.ok(!titles.has(t), `${route} shares its title with ${titles.get(t)}`);
    assert.ok(!descriptions.has(d), `${route} shares its description with ${descriptions.get(d)}`);
    titles.set(t, route);
    descriptions.set(d, route);
  }
});

test('every page has canonical starting https://azbraincare.com/', () => {
  for (const { route, html } of pages) {
    const tag = tags(html, 'link').find((t) => attr(t, 'rel') === 'canonical');
    assert.ok(tag, `${route} has no canonical link`);
    assert.equal(attr(tag, 'href'), `${ORIGIN}${route}`, `${route} canonical is wrong`);
  }
});

test('every page has tel link', () => {
  for (const { route, html } of pages) {
    assert.ok(html.includes('href="tel:+16028924403"'), `${route} has no tel:+16028924403 link`);
  }
});

test('every mailto link sits with the privacy note on the page', () => {
  for (const { route, html } of pages) {
    if (!html.includes('href="mailto:')) continue;
    assert.ok(
      html.includes('include medical, legal, or FAA case details by email'),
      `${route} has a mailto link but no privacy note`,
    );
  }
});

test('no forbidden strings', () => {
  const files = walk(DIST).filter((file) => /\.(html|xml|txt|json|js|css)$/.test(file));
  for (const file of files) {
    const text = readFileSync(file, 'utf8').toLowerCase();
    for (const phrase of FORBIDDEN) {
      assert.ok(!text.includes(phrase.toLowerCase()), `${relative(DIST, file)} contains "${phrase}"`);
    }
  }
});

test('no <form>, no external <script src>, no <iframe>', () => {
  for (const { route, html } of pages) {
    assert.equal(tags(html, 'form').length, 0, `${route} contains a <form>`);
    assert.equal(tags(html, 'iframe').length, 0, `${route} contains an <iframe>`);
    for (const tag of tags(html, 'script')) {
      const src = attr(tag, 'src');
      if (src === undefined) continue;
      assert.ok(src.startsWith('/') && !src.startsWith('//'), `${route} loads an external script: ${src}`);
    }
  }
});

test('all internal links resolve', () => {
  for (const { route, html } of pages) {
    for (const tag of [...tags(html, 'a'), ...tags(html, 'link')]) {
      let href = attr(tag, 'href');
      if (!href || href.startsWith('#')) continue;
      if (href.startsWith(ORIGIN)) href = href.slice(ORIGIN.length) || '/';
      if (!href.startsWith('/') || href.startsWith('//')) continue; // tel:, mailto:, external
      const path = decodeURI(href.split('#')[0].split('?')[0]);
      if (PENDING_ROUTES.includes(path)) continue;
      const target = path.endsWith('/') ? join(DIST, path, 'index.html') : join(DIST, path);
      assert.ok(existsSync(target), `${route} links to ${href}, which is not in dist/`);
    }
  }
});

test('all <img> have alt attribute and width/height', () => {
  for (const { route, html } of pages) {
    for (const tag of tags(html, 'img')) {
      // A bare `alt` is how the build writes alt="" for decorative images.
      assert.match(tag, /\salt(?=[\s=>])/i, `${route} has an <img> without alt: ${tag}`);
      assert.ok(attr(tag, 'width') && attr(tag, 'height'), `${route} has an <img> without width/height: ${tag}`);
    }
  }
});

const page = (route) => pages.find((p) => p.route === route);

test('evaluations page covers four referral questions', () => {
  const evaluations = page('/evaluations/');
  assert.ok(evaluations, 'dist/evaluations/index.html is missing');
  for (const heading of [
    'Traumatic Brain Injury',
    'Memory and Aging',
    'Learning and Development',
    'Changes in Personality and Behavior',
  ]) {
    assert.ok(evaluations.html.includes(heading), `/evaluations/ does not mention "${heading}"`);
  }
});

test('treatment page has anchors #psychotherapy #neurorehabilitation #memory-clinic', () => {
  const treatment = page('/treatment/');
  assert.ok(treatment, 'dist/treatment/index.html is missing');
  for (const id of ['psychotherapy', 'neurorehabilitation', 'memory-clinic']) {
    assert.ok(treatment.html.includes(`id="${id}"`), `/treatment/ has no element with id="${id}"`);
    assert.ok(treatment.html.includes(`#${id}"`), `/treatment/ has no link to #${id}`);
  }
});
