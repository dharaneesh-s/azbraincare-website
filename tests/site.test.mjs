// Static checks over the built site. Run after `astro build`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attr, loadPages, loadPagesAnd404, tags, walk } from './helpers.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const ORIGIN = 'https://azbraincare.com';

// The owner-confirmation checklist is kept out of the public repo (it is
// gitignored) and lives only on the maintainer's machine. Checks that read it
// run where it exists and are skipped in a clean clone.
const CHECKLIST = fileURLToPath(new URL('../docs/content-confirmation.md', import.meta.url));
const NO_CHECKLIST = existsSync(CHECKLIST) ? false : 'docs/content-confirmation.md is private and not in this checkout';

// Routes linked from the nav and audience doors that are not built yet.
// Every route has shipped; a test below keeps this empty.
export const PENDING_ROUTES = [];

const FORBIDDEN = [
  'world-class',
  'cutting-edge',
  'state-of-the-art',
  'our psychologists',
  'distinguished speaker',
  'specializing in epilepsy',
  'lorem',
  'TODO',
  'HIMS Neuropsychologist',
];

const pages = loadPages(DIST);

// Facts the pages must render from src/data/site.ts, read from its source
// (it imports an image, so node cannot import it directly).
const SITE_TS = readFileSync(fileURLToPath(new URL('../src/data/site.ts', import.meta.url)), 'utf8');
const block = (name) => SITE_TS.match(new RegExp(`${name}[^=]*=\\s*[\\[{]([\\s\\S]*?)\\n[\\]}]`))?.[1] ?? '';
const strings = (source) => [...source.matchAll(/'([^']*)'/g)].map((m) => m[1]);
const SCHEDULING = block('export const scheduling');
const WAIT = SCHEDULING.match(/wait:\s*'([^']+)'/)?.[1];
const REVIEW = SCHEDULING.match(/review:\s*'([^']+)'/)?.[1];
const REFERRAL_CONTENTS = strings(SCHEDULING.match(/referralContents:\s*\[([\s\S]*?)\]/)?.[1] ?? '').map((item) => item.toLowerCase());
const PLANS = [...block('export const insurancePlans').matchAll(/name:\s*'([^']+)'/g)].map((m) => m[1]);
const TEAM = block('export const team');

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
  const files = walk(DIST).filter((file) => /\.(html|xml|txt|json|js|css|svg|webmanifest)$/.test(file));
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

test('PENDING_ROUTES is empty', () => {
  assert.deepEqual(PENDING_ROUTES, []);
});

// The doctor's overview (December 2026): the practice does not do academic or
// learning disability evaluations, so the learning question is gone.
test('evaluations page covers three referral questions', () => {
  const evaluations = page('/evaluations/');
  assert.ok(evaluations, 'dist/evaluations/index.html is missing');
  for (const heading of [
    'Traumatic brain injury',
    'Memory and aging',
    'Changes in personality and behavior',
  ]) {
    assert.ok(evaluations.html.includes(heading), `/evaluations/ does not mention "${heading}"`);
    // One wording, from src/data/questions.ts, on both pages.
    assert.ok(page('/').html.includes(heading), `the homepage does not use the same heading "${heading}"`);
  }
  assert.ok(text(evaluations.html).includes('Usually three to six hours'), '/evaluations/ glance should say "Usually three to six hours"');
  for (const route of ['/', '/evaluations/']) {
    assert.ok(!page(route).html.includes('Learning and development'), `${route} still asks the learning question`);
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

// Visible text of a page: tags stripped, entities for the characters we use decoded.
const text = (html) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;|\u00a0/g, ' ')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;|&#38;/g, '&')
    .replace(/\s+/g, ' ');

test('patients page states arrival 15–20 minutes and photo ID', () => {
  const patients = page('/patients/');
  assert.ok(patients, 'dist/patients/index.html is missing');
  const body = text(patients.html);
  assert.ok(body.includes('15–20 minutes'), '/patients/ does not state arrival 15–20 minutes early');
  assert.match(body, /photo ID/i, '/patients/ does not mention photo ID');
  assert.ok(body.includes('AZ BrainCare accepts the eight plans listed here.'), '/patients/ does not introduce the insurance list');
  assert.ok(body.includes('“1-hour visitor”'), '/patients/ does not give the parking instruction');
  const questions = tags(patients.html, 'summary').length;
  assert.equal(tags(patients.html, 'details').length, questions, '/patients/ FAQ needs one <summary> per <details>');
  assert.ok(questions >= 5 && questions <= 7, `/patients/ FAQ has ${questions} questions (want 5–7)`);
  assert.ok(body.includes('911') && body.includes('988'), '/patients/ has no emergency notice (911 / 988)');
  assert.ok(patients.html.includes('/evaluations/#limits"'), '/patients/ does not link to what testing can show');
});

test('physicians page shows fax (602) 847-2586 and referral contents list', () => {
  const physicians = page('/physicians/');
  assert.ok(physicians, 'dist/physicians/index.html is missing');
  const body = text(physicians.html);
  assert.ok(body.includes('(602) 847-2586'), '/physicians/ does not show the fax number');
  const list = physicians.html.match(/<ul[^>]*id="referral-contents"[\s\S]*?<\/ul>/)?.[0];
  assert.ok(list, '/physicians/ has no <ul id="referral-contents">');
  const items = [...list.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => text(m[1]).trim().toLowerCase());
  assert.deepEqual(items, REFERRAL_CONTENTS);
  assert.doesNotMatch(body, /within \d+ (business )?(days|weeks)/i, '/physicians/ states a turnaround');
  assert.match(physicians.html, /data-mode="referral"/, '/physicians/ should end with the referral CtaBand');
});

test('faa page states in-person and self-pay and CogScreen-AE', () => {
  const faa = page('/faa/');
  assert.ok(faa, 'dist/faa/index.html is missing');
  const body = text(faa.html);
  assert.match(body, /in person/i, '/faa/ does not state the in-person requirement');
  assert.match(body, /self-pay/i, '/faa/ does not state that FAA evaluations are self-pay');
  assert.ok(
    body.includes('FAA evaluations are generally not covered by health insurance'),
    '/faa/ does not carry the neutral insurance wording',
  );
  assert.ok(body.includes('CogScreen-AE'), '/faa/ does not mention CogScreen-AE');
  assert.match(body, /antidepressant \(formerly SSRI\) protocol/i, '/faa/ does not use the current protocol name');
  assert.ok(
    body.includes('does not serve as the treating provider for airmen she evaluates for the FAA'),
    '/faa/ does not carry the evaluator independence statement',
  );
  assert.ok(
    body.includes('Evaluation results are shared only as authorized by you and as the FAA process requires.'),
    '/faa/ does not carry the confidentiality statement',
  );
  assert.match(body, /HIMS AME/, '/faa/ does not mention coordination with the AME / HIMS AME');
  assert.match(body, /authorization or request letter/i, '/faa/ does not ask for the FAA letter');
  assert.match(faa.html, /data-mode="faa"/, '/faa/ should end with the FAA CtaBand');
  const external = tags(faa.html, 'a').filter((t) => (attr(t, 'href') ?? '').startsWith('https://www.faa.gov/'));
  assert.ok(external.length >= 2, '/faa/ should link to the FAA AME Guide pages');
  for (const tag of external) {
    assert.equal(attr(tag, 'rel'), 'noopener noreferrer', `/faa/ external link without rel: ${tag}`);
  }
});

test('faa page does not claim FAAR listing', () => {
  const faa = page('/faa/');
  assert.ok(faa, 'dist/faa/index.html is missing');
  const body = text(faa.html);
  for (const claim of [
    /we are FAA[- ]Recognized/i,
    /FAAR[- ]listed/i,
    /FAAR Neuropsychologist/i,
    /FAA[- ]Recognized/i,
    /FAA[- ](approved|certified|designated)/i,
    /HIMS[- ](trained|neuropsychologist|psychologist)/i,
  ]) {
    assert.doesNotMatch(body, claim, `/faa/ makes or implies an FAA recognition claim (${claim})`);
  }
  // No fees and no turnaround promises.
  assert.doesNotMatch(body, /\$\s?\d/, '/faa/ states a price');
  assert.doesNotMatch(body, /within \d+ (business )?(days|weeks)/i, '/faa/ states a turnaround');
});

test('forensic page mentions independence and records review', () => {
  const forensic = page('/forensic/');
  assert.ok(forensic, 'dist/forensic/index.html is missing');
  const body = text(forensic.html);
  assert.match(body, /independen(t|ce)/i, '/forensic/ does not address independence');
  assert.match(body, /objectiv/i, '/forensic/ does not address objectivity');
  assert.match(body, /records review|review of records|records typically reviewed/i, '/forensic/ does not mention records review');
  assert.match(body, /deposition/i, '/forensic/ does not mention deposition');
  assert.match(body, /available on request/i, '/forensic/ should word testimony and CV as available on request');
  assert.match(body, /raw test data/i, '/forensic/ does not address raw test data');
  assert.match(body, /conflict check/i, '/forensic/ does not mention the conflict check');
  assert.match(forensic.html, /data-mode="legal"/, '/forensic/ should end with the legal CtaBand');
  assert.doesNotMatch(body, /\$\s?\d/, '/forensic/ states a price');
  assert.doesNotMatch(body, /within \d+ (business )?(days|weeks)/i, '/forensic/ states a turnaround');
});

test('content-confirmation.md exists and lists ≥ 8 items', { skip: NO_CHECKLIST }, () => {
  const file = CHECKLIST;
  assert.ok(existsSync(file), 'docs/content-confirmation.md is missing');
  const doc = readFileSync(file, 'utf8');
  assert.ok(doc.includes('| # | Where | Current website wording | Question for Dr. Perumparaichallai |'), 'table header is missing');
  const rows = doc.split('\n').filter((line) => /^\|\s*\d+\s*\|/.test(line));
  assert.ok(rows.length >= 8, `checklist has ${rows.length} numbered items (want at least 8)`);
  for (const row of rows) {
    const cells = row.split('|').slice(1, -1).map((cell) => cell.trim());
    assert.equal(cells.length, 4, `row does not have four cells: ${row}`);
    assert.ok(cells.every(Boolean), `row has an empty cell: ${row}`);
  }
  const numbers = rows.map((row) => Number(row.match(/^\|\s*(\d+)/)[1]));
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1), 'items should be numbered 1..n without gaps');
  for (const topic of ['FAAR', 'Harley', '15 years', 'Barrow', 'NPI', 'Notice of Privacy Practices', 'testimony', 'treating provider']) {
    assert.ok(doc.includes(topic), `checklist does not cover "${topic}"`);
  }
});

// ---------- About, Contact, Privacy, 404, SEO and hosting config ----------

const distFile = (name) => join(DIST, name);
const read = (name) => (existsSync(distFile(name)) ? readFileSync(distFile(name), 'utf8') : null);

/** Every JSON-LD block on a page, parsed. Throws if one is not valid JSON. */
const jsonLd = (html) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const types = (block) => [block['@type']].flat();

test('_redirects maps /services, /clinical-neuropsychology, /contact-us with 301', () => {
  const file = read('_redirects');
  assert.ok(file, 'dist/_redirects is missing');
  const rules = file
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split(/\s+/));
  const rule = (from) => rules.find((r) => r[0] === from);
  for (const [from, to] of [
    ['/services', '/evaluations/'],
    ['/clinical-neuropsychology', '/evaluations/'],
    ['/contact-us', '/contact/'],
  ]) {
    assert.deepEqual(rule(from), [from, to, '301'], `_redirects should map ${from} to ${to} with 301`);
    assert.ok(page(to), `_redirects sends ${from} to ${to}, which is not built`);
  }
});

const PUBLICATIONS = [
  ['Relationship of neuropsychological variables to driving status following holistic neurorehabilitation', 'Frontiers in Neurology', '2014'],
  ['Community reintegration following holistic milieu-oriented neurorehabilitation up to 30 years post-discharge', 'NeuroRehabilitation', '2020'],
  ['Does self-awareness influence caregiver burden?', 'NeuroRehabilitation', '2020'],
  ['Long-term neurorehabilitation outcomes of pediatric vs. adult onset acquired brain injury', 'Frontiers in Neurology', '2022'],
  ['Components of self-awareness affecting caregiver burden', 'Brain Injury', '2024'],
];

/** The security headers that apply to every path, from dist/_headers. */
function globalHeaders() {
  const file = read('_headers');
  assert.ok(file, 'dist/_headers is missing');
  const headers = {};
  let inGlobal = false;
  for (const line of file.split('\n')) {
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

test("_headers sets Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options nosniff, Referrer-Policy, Permissions-Policy, frame-ancestors 'none'", () => {
  const headers = globalHeaders();
  const csp = headers['content-security-policy'];
  assert.ok(csp, '_headers has no Content-Security-Policy for /*');
  const directives = Object.fromEntries(
    csp.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([name, ...values]) => [name, values]),
  );
  assert.deepEqual(directives['frame-ancestors'], ["'none'"]);
  assert.deepEqual(directives['default-src'], ["'none'"]);
  assert.deepEqual(directives['script-src'], ["'self'"], "script-src should be 'self' only");
  assert.deepEqual(directives['style-src'], ["'self'"], "style-src should be 'self' only");
  assert.deepEqual(directives['object-src'] ?? directives['default-src'], ["'none'"]);
  assert.deepEqual(directives['base-uri'], ["'self'"]);
  assert.deepEqual(directives['form-action'], ["'none'"]);
  assert.ok(!csp.includes('unsafe-inline') && !csp.includes('unsafe-eval'), 'CSP must not allow unsafe-inline or unsafe-eval');
  assert.ok(!/https?:|\*/.test(csp), 'CSP should not allow any third-party origin');

  assert.match(headers['strict-transport-security'] ?? '', /max-age=(\d+)/);
  assert.ok(Number(headers['strict-transport-security'].match(/max-age=(\d+)/)[1]) >= 15552000, 'HSTS max-age under 180 days');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.ok(
    ['no-referrer', 'same-origin', 'strict-origin', 'strict-origin-when-cross-origin'].includes(headers['referrer-policy']),
    `Referrer-Policy is "${headers['referrer-policy']}"`,
  );
  const permissions = headers['permissions-policy'] ?? '';
  for (const feature of ['camera', 'microphone', 'geolocation']) {
    assert.ok(permissions.includes(`${feature}=()`), `Permissions-Policy does not switch off ${feature}`);
  }
});

test('pages carry no inline script or inline style, so the CSP needs no hashes', () => {
  const builtPages = [...pages, { route: '/404.html', html: read('404.html') ?? '' }];
  for (const { route, html } of builtPages) {
    for (const tag of tags(html, 'script')) {
      if (attr(tag, 'type') === 'application/ld+json') continue; // data block, not executed
      assert.ok(attr(tag, 'src'), `${route} has an inline script: ${tag}`);
    }
    assert.equal(tags(html, 'style').length, 0, `${route} has an inline <style>`);
    assert.doesNotMatch(html, /<[a-z][^>]*\sstyle=/i, `${route} has an inline style attribute`);
    assert.doesNotMatch(html, /<[a-z][^>]*\son[a-z]+=/i, `${route} has an inline event handler`);
  }
});

test('about lists five publications', () => {
  const about = page('/about/');
  assert.ok(about, 'dist/about/index.html is missing');
  const list = about.html.match(/<ol[^>]*id="publications-list"[\s\S]*?<\/ol>/)?.[0];
  assert.ok(list, '/about/ has no <ol id="publications-list">');
  const items = [...list.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  assert.equal(items.length, 5, `/about/ lists ${items.length} publications (want 5)`);
  for (const [title, journal, year] of PUBLICATIONS) {
    const item = items.find((html) => text(html).toLowerCase().includes(title.toLowerCase()));
    assert.ok(item, `/about/ does not list "${title}"`);
    const body = text(item);
    assert.ok(body.includes(journal), `"${title}" should name ${journal}`);
    assert.ok(body.includes(year), `"${title}" should give the year ${year}`);
    const link = tags(item, 'a')[0];
    assert.ok(link, `"${title}" has no link`);
    assert.match(attr(link, 'href'), /^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+\/|\?term=)/, `"${title}" should link to PubMed`);
    assert.equal(attr(link, 'rel'), 'noopener noreferrer');
  }
});

test('about publishes the verified credentials and nothing unverified', () => {
  const about = page('/about/');
  assert.ok(about, 'dist/about/index.html is missing');
  const body = text(about.html);
  for (const fact of [
    'American Board of Professional Psychology',
    'Arizona license #4203',
    '1851689376',
    'Barrow Neurological Institute',
    'Center for Transitional Neuro-Rehabilitation',
    'since 2011',
    'International Neuropsychological Society',
    'American Academy of Clinical Neuropsychology',
    'American Psychological Association',
    'national and international conferences',
  ]) {
    assert.ok(body.includes(fact), `/about/ does not state "${fact}"`);
  }
  const verify = tags(about.html, 'a').find((t) => attr(t, 'href') === 'https://abpp.org/directory/entry/244001');
  assert.ok(verify, '/about/ does not link to the ABPP directory entry');
  assert.equal(attr(verify, 'rel'), 'noopener noreferrer');
  // The doctorate's institution is unconfirmed, and co-authors were not checked.
  assert.doesNotMatch(body, /NIMHANS|Bengaluru|Bangalore/i, '/about/ publishes the unverified doctorate');
  assert.doesNotMatch(body, /et al\.|Klonoff|Rubin|Johnson|Cheng/i, '/about/ names co-authors');
  assert.ok(tags(about.html, 'img').some((t) => /Perumparaichallai/.test(attr(t, 'alt') ?? '')), '/about/ has no portrait');
});

test('about JSON-LD is a Person with verified fields only', () => {
  const about = page('/about/');
  assert.ok(about, 'dist/about/index.html is missing');
  const person = jsonLd(about.html).find((block) => types(block).includes('Person'));
  assert.ok(person, '/about/ has no Person JSON-LD');
  assert.equal(person.name, 'Kavitha Perumparaichallai');
  assert.equal(person.honorificSuffix, 'PhD, ABPP-CN');
  assert.equal(person.jobTitle, 'Clinical Neuropsychologist');
  assert.equal(person.worksFor?.name, 'AZ BrainCare');
  assert.equal(person.identifier?.value, '1851689376');
  assert.deepEqual(person.memberOf.map((org) => org.name).sort(), [
    'American Academy of Clinical Neuropsychology',
    'American Psychological Association',
    'International Neuropsychological Society',
  ]);
  for (const unverified of ['alumniOf', 'award', 'birthDate', 'aggregateRating', 'review']) {
    assert.ok(!(unverified in person), `Person JSON-LD should not carry ${unverified}`);
  }
});

test('contact page has no iframe and links to Google Maps directions', () => {
  const contact = page('/contact/');
  assert.ok(contact, 'dist/contact/index.html is missing');
  assert.equal(tags(contact.html, 'iframe').length, 0, '/contact/ embeds an iframe');
  const directions = tags(contact.html, 'a').find((t) =>
    (attr(t, 'href') ?? '').startsWith('https://www.google.com/maps/dir/?api=1&amp;destination='),
  );
  assert.ok(directions, '/contact/ has no Google Maps directions link');
  assert.equal(attr(directions, 'rel'), 'noopener noreferrer');
  assert.doesNotMatch(contact.html, /maps\.googleapis\.com|staticmap|[?&]key=/, '/contact/ uses a maps API');

  const body = text(contact.html);
  for (const fact of [
    '(602) 892-4403',
    '(602) 847-2586',
    'admin@azbraincare.com',
    '2400 N Central Ave',
    'Suite 204',
    'Phoenix, AZ 85004',
    'Monday – Friday, 9:00 AM – 5:00 PM',
    '“1-hour visitor”',
    '15–20 minutes',
  ]) {
    assert.ok(body.includes(fact), `/contact/ does not show "${fact}"`);
  }
  assert.ok(body.includes('include medical, legal, or FAA case details by email'), '/contact/ has no privacy note');
  assert.ok(contact.html.includes('href="tel:911"') && contact.html.includes('href="tel:988"'), '/contact/ has no emergency notice');
  const clinic = jsonLd(contact.html).find((block) => types(block).includes('MedicalClinic'));
  assert.ok(clinic, '/contact/ has no MedicalClinic JSON-LD');
});

test('directions video is compressed, has a poster, and never plays by itself', () => {
  const contact = page('/contact/');
  assert.ok(contact, 'dist/contact/index.html is missing');
  const [video] = tags(contact.html, 'video');
  assert.ok(video, '/contact/ has no <video>');
  for (const flag of ['muted', 'playsinline', 'controls']) {
    assert.match(video, new RegExp(`\\s${flag}(?=[\\s=>])`), `<video> is missing ${flag}`);
  }
  assert.doesNotMatch(video, /\s(autoplay|loop)(?=[\s=>])/, '<video> must not autoplay or loop');
  assert.equal(attr(video, 'preload'), 'none');
  assert.ok(attr(video, 'width') && attr(video, 'height'), '<video> needs width and height');
  assert.ok(attr(video, 'aria-label') || attr(video, 'aria-labelledby') || attr(video, 'aria-describedby'), '<video> needs an accessible name or description');
  const poster = attr(video, 'poster');
  assert.ok(poster && existsSync(distFile(poster)), `<video> poster ${poster} is not in dist/`);
  const src = attr(video, 'src') ?? attr(tags(contact.html, 'source').find((t) => attr(t, 'type') === 'video/mp4') ?? '', 'src');
  assert.ok(src && existsSync(distFile(src)), `<video> source ${src} is not in dist/`);
  const size = readFileSync(distFile(src)).length;
  assert.ok(size <= 600 * 1024, `directions video is ${Math.round(size / 1024)}KB (want 600KB or less)`);
  assert.match(contact.html, /<figcaption[\s\S]*?no sound[\s\S]*?<\/figcaption>/i, 'the video caption should say it has no sound');
});

test('home JSON-LD parses and @type includes MedicalClinic', () => {
  const home = page('/');
  const clinic = jsonLd(home.html).find((block) => types(block).includes('MedicalClinic'));
  assert.ok(clinic, 'the homepage has no MedicalClinic JSON-LD');
  assert.equal(clinic.name, 'AZ BrainCare');
  assert.equal(clinic.url, `${ORIGIN}/`);
  assert.equal(clinic.telephone, '+16028924403');
  assert.equal(clinic.faxNumber, '+16028472586');
  assert.equal(clinic.email, 'admin@azbraincare.com');
  assert.equal(clinic.address.streetAddress, '2400 N Central Ave, Suite 204');
  assert.equal(clinic.address.postalCode, '85004');
  const hours = [clinic.openingHoursSpecification].flat()[0];
  assert.deepEqual(hours.dayOfWeek, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
  assert.equal(hours.opens, '09:00');
  assert.equal(hours.closes, '17:00');
  assert.ok(!('medicalSpecialty' in clinic), 'a neuropsychology practice is not schema.org Neurologic');
  for (const key of ['image', 'logo']) {
    const url = clinic[key];
    assert.ok(url?.startsWith(`${ORIGIN}/`), `MedicalClinic ${key} should be an absolute URL`);
    assert.ok(existsSync(distFile(url.slice(ORIGIN.length))), `MedicalClinic ${key} ${url} is not in dist/`);
  }
  for (const unverified of ['aggregateRating', 'review', 'priceRange', 'paymentAccepted']) {
    assert.ok(!(unverified in clinic), `MedicalClinic JSON-LD should not carry ${unverified}`);
  }
});

test('privacy page links Notice of Privacy Practices placeholder and is listed in content-confirmation', () => {
  const privacy = page('/privacy/');
  assert.ok(privacy, 'dist/privacy/index.html is missing');
  assert.ok(privacy.html.includes('id="notice-of-privacy-practices"'), '/privacy/ has no #notice-of-privacy-practices section');
  assert.ok(
    tags(privacy.html, 'a').some((t) => attr(t, 'href') === '#notice-of-privacy-practices'),
    '/privacy/ does not link to its Notice of Privacy Practices section',
  );
  const body = text(privacy.html);
  const notice = body.slice(body.lastIndexOf('Notice of Privacy Practices', body.indexOf('on request')));
  assert.match(notice, /available from the office on request/i, 'the notice section should say a copy is available on request');
  assert.match(notice, /will be posted (here|on this page)/i, 'the notice section should say the notice will be posted here');
  for (const statement of [/does not set cookies/i, /no analytics/i, /no forms/i, /server logs/i, /email is not a secure/i, /their own privacy policies/i]) {
    assert.match(body, statement, `/privacy/ does not state ${statement}`);
  }
  assert.doesNotMatch(body, /placeholder|coming soon|to be (added|supplied|provided)|\[[^\]]*\]|TBD/i, '/privacy/ shows a placeholder marker');
  for (const { route, html } of pages) {
    assert.ok(html.includes('/privacy/#notice-of-privacy-practices"'), `${route} footer does not link to the notice`);
  }

  if (NO_CHECKLIST) return;
  const doc = readFileSync(CHECKLIST, 'utf8');
  const rows = doc.split('\n').filter((line) => /^\|\s*\d+\s*\|/.test(line));
  assert.ok(
    rows.some((row) => row.includes('/privacy/') && row.includes('Notice of Privacy Practices') && row.includes('needed from the clinic')),
    'content-confirmation.md has no row asking the clinic for the Notice of Privacy Practices on /privacy/',
  );
  for (const topic of ['Privacy page (`/privacy/`)', 'About page (`/about/`)', 'Contact page (`/contact/`)', 'doctorate', 'server logs', 'directions video']) {
    assert.ok(doc.includes(topic), `content-confirmation.md does not cover "${topic}"`);
  }
  assert.doesNotMatch(doc, /NIMHANS/, 'the checklist should ask about the doctorate without asserting the unverified institution');
});

test('every page has an og:image that exists and is 1200×630', () => {
  for (const { route, html } of pages) {
    const meta = (property) => attr(tags(html, 'meta').find((t) => attr(t, 'property') === property) ?? '', 'content');
    const image = meta('og:image');
    assert.ok(image?.startsWith(`${ORIGIN}/`), `${route} has no absolute og:image`);
    assert.ok(existsSync(distFile(image.slice(ORIGIN.length))), `${route} og:image ${image} is not in dist/`);
    assert.equal(meta('og:image:width'), '1200');
    assert.equal(meta('og:image:height'), '630');
    assert.ok(meta('og:image:alt'), `${route} has no og:image:alt`);
  }
  // PNG: width and height are big-endian integers at bytes 16 and 20.
  const png = readFileSync(distFile('og-image.png'));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length <= 300 * 1024, `og-image.png is ${Math.round(png.length / 1024)}KB (want 300KB or less)`);
});

test('404 page is noindex and links to the audience pages', () => {
  const html = read('404.html');
  assert.ok(html, 'dist/404.html is missing');
  assert.equal(tags(html, 'h1').length, 1);
  const robots = tags(html, 'meta').find((t) => attr(t, 'name') === 'robots');
  assert.match(attr(robots ?? '', 'content') ?? '', /noindex/, '404 page should be noindex');
  const main = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? '';
  const hrefs = tags(main, 'a').map((t) => attr(t, 'href'));
  for (const route of ['/', '/patients/', '/physicians/', '/forensic/', '/faa/', '/contact/']) {
    assert.ok(hrefs.includes(route), `404 page does not link to ${route}`);
  }
  assert.ok(html.includes('href="tel:+16028924403"'), '404 page has no phone link');
  const sitemap = walk(DIST).filter((file) => /sitemap-\d+\.xml$/.test(file)).map((file) => readFileSync(file, 'utf8')).join('');
  assert.ok(!sitemap.includes('404'), 'the 404 page is in the sitemap');
});

test('robots.txt allows crawling and names the sitemap', () => {
  const robots = read('robots.txt');
  assert.ok(robots, 'dist/robots.txt is missing');
  assert.match(robots, /^User-agent: \*$/m);
  assert.doesNotMatch(robots, /^Disallow: \/\s*$/m, 'robots.txt blocks the whole site');
  assert.match(robots, /^Sitemap: https:\/\/azbraincare\.com\/sitemap-index\.xml$/m);
  assert.ok(existsSync(distFile('sitemap-index.xml')));
});

// ---------- Final fix wave: preview safety, navigation, wording, verification ----------

const everyPage = loadPagesAnd404(DIST);

test('.nojekyll is in the build output', () => {
  assert.ok(existsSync(distFile('.nojekyll')), 'dist/.nojekyll is missing');
});

test('the production build is indexable and has canonicals; only the 404 is noindex', () => {
  for (const { route, html } of pages) {
    const robots = tags(html, 'meta').find((t) => attr(t, 'name') === 'robots');
    assert.equal(robots, undefined, `${route} is noindex in the production build`);
  }
  const notFound = read('404.html');
  assert.ok(!tags(notFound, 'link').some((t) => attr(t, 'rel') === 'canonical'), 'the 404 page should have no canonical');
});

test('every page offers all four audience pages in the header, with the current one marked', () => {
  const audienceRoutes = ['/patients/', '/physicians/', '/forensic/', '/faa/'];
  for (const { route, html } of everyPage) {
    const row = html.match(/<div class="utility[\s\S]*?<\/div>/)?.[0];
    assert.ok(row, `${route} has no audience row above the header`);
    assert.deepEqual(tags(row, 'a').map((t) => attr(t, 'href')), audienceRoutes, `${route} audience row links are wrong`);
    const current = tags(row, 'a').filter((t) => attr(t, 'aria-current') === 'page').map((t) => attr(t, 'href'));
    assert.deepEqual(current, audienceRoutes.includes(route) ? [route] : [], `${route} audience row marks the wrong page as current`);
    // The same four links are in the menu panel for small screens.
    const menu = html.match(/<nav id="site-menu"[\s\S]*?<\/nav>/)?.[0] ?? '';
    for (const href of audienceRoutes) {
      assert.ok(tags(menu, 'a').some((t) => attr(t, 'href') === href), `${route} menu has no link to ${href}`);
    }
  }
});

test('the header call link names the number at every width', () => {
  for (const { route, html } of everyPage) {
    const call = html.match(/<a class="call"[\s\S]*?<\/a>/)?.[0] ?? '';
    assert.ok(text(call).includes('Call') && text(call).includes('(602) 892-4403'), `${route} header call link has no number`);
  }
});

test('the footer has no email link, so no email link is without the full privacy note', () => {
  for (const { route, html } of everyPage) {
    const footer = html.match(/<footer[\s\S]*<\/footer>/)?.[0] ?? '';
    assert.ok(!footer.includes('mailto:'), `${route} footer has an email link`);
    assert.ok(footer.includes('911') && footer.includes('988'), `${route} footer has no emergency line`);
    assert.equal(tags(footer, 'h2').length, 0, `${route} footer column titles should not be headings`);
  }
});

test('forensic wording: psycholegal scope, and raw data only with authorization or court order', () => {
  const body = text(page('/forensic/').html);
  assert.ok(
    body.includes('addresses questions about a person’s cognitive or psychological functioning that arise in a legal matter'),
    '/forensic/ scope sentence is not the agreed wording',
  );
  assert.doesNotMatch(body, /answers a legal question/i, '/forensic/ says the expert answers a legal question');
  assert.ok(
    body.includes('raw test data can be sent directly to that psychologist, with appropriate authorization or a court order'),
    '/forensic/ raw-data sentence is not conditioned on authorization or a court order',
  );
  assert.ok(
    body.includes('released only to qualified professionals, with appropriate authorization'),
    '/forensic/ release policy does not mention authorization',
  );
  assert.ok(body.includes('Fees and availability are confirmed when you call.'), '/forensic/ fee wording changed');
  assert.equal((body.match(/Curriculum vitae/g) ?? []).length, 1, '/forensic/ should mention the CV once');
});

test('credentials are verifiable wherever the evaluator is introduced', () => {
  const links = {
    abpp: 'https://abpp.org/directory/entry/244001',
    board: 'https://psychboard.az.gov',
    npi: 'https://npiregistry.cms.hhs.gov/provider-view/1851689376',
    // The patients and physicians pages carry the short form of the block: a
    // signature in words (design round 2: no second portrait), with the ABPP
    // record and the About page, where every credential has its public record.
    about: '/about/',
  };
  const expected = {
    '/about/': ['abpp', 'board', 'npi'],
    '/forensic/': ['abpp', 'board'],
    '/physicians/': ['abpp', 'about'],
    '/faa/': ['abpp', 'board', 'npi'],
    '/patients/': ['abpp', 'about'],
    '/': ['abpp', 'board'],
  };
  for (const [route, wanted] of Object.entries(expected)) {
    const anchors = tags(page(route).html, 'a');
    for (const key of wanted) {
      const link = anchors.find((t) => attr(t, 'href') === links[key]);
      assert.ok(link, `${route} has no ${key} verification link`);
      if (key !== 'about') assert.equal(attr(link, 'rel'), 'noopener noreferrer', `${route} ${key} link needs rel`);
    }
  }
  for (const route of ['/patients/', '/physicians/']) {
    const block = page(route).html.match(/<div class="evaluator compact[\s\S]*?<\/div>/)?.[0] ?? '';
    const words = text(block);
    assert.ok(words.includes('Kavitha Perumparaichallai, PhD, ABPP-CN'), `${route} short evaluator block should give her name and credentials`);
    assert.ok(words.includes('Board certified in clinical neuropsychology (ABPP)'), `${route} short evaluator block should give the board certification`);
    assert.ok(words.includes('Arizona license #4203'), `${route} short evaluator block should give the license`);
    assert.deepEqual(tags(block, 'a').map((t) => attr(t, 'href')), [links.abpp, '/about/'], `${route} short evaluator block: the ABPP record, then the About page`);
  }
  assert.ok(text(page('/physicians/').html).includes('NPI 1851689376'), '/physicians/ should still give the NPI number');
  // The board's website has no address for one licensee, so the number to search for is beside the link.
  for (const route of ['/', '/about/', '/forensic/', '/faa/']) {
    assert.match(text(page(route).html), /search for license 4203/, `${route} does not say which license number to search for`);
  }
  for (const route of ['/forensic/', '/physicians/', '/faa/', '/patients/', '/']) {
    const body = text(page(route).html);
    assert.doesNotMatch(body, /NIMHANS|Bengaluru|Bangalore/i, `${route} publishes the unverified doctorate`);
  }
  // Design round 2: the portrait is shown once per page, and only where it
  // introduces her: Home, About and the forensic hero card. The evaluator
  // blocks lower down are a signature in words.
  const portraits = (html) => tags(html, 'img').filter((t) => /Perumparaichallai/.test(attr(t, 'alt') ?? '')).length;
  for (const route of ['/', '/about/', '/forensic/']) {
    assert.equal(portraits(page(route).html), 1, `${route} should show the portrait once`);
  }
  for (const route of ['/physicians/', '/faa/', '/patients/']) {
    assert.equal(portraits(page(route).html), 0, `${route} should not repeat the portrait`);
  }
  for (const route of ['/physicians/', '/faa/', '/forensic/', '/patients/']) {
    const blocks = page(route).html.match(/<div class="evaluator[\s"][\s\S]*?<\/section>/g) ?? [];
    assert.equal(blocks.length, 1, `${route} should have one evaluator block`);
    assert.equal(tags(blocks[0], 'img').length, 0, `${route}: the evaluator block should carry no photograph`);
    assert.ok(text(blocks[0]).includes('Arizona license #4203'), `${route}: the evaluator block should give the license`);
    assert.ok(tags(blocks[0], 'a').some((t) => attr(t, 'href') === links.abpp), `${route}: the evaluator block should link to the ABPP record`);
    assert.ok(tags(blocks[0], 'a').some((t) => attr(t, 'href') === '/about/'), `${route}: the evaluator block should link to the About page`);
  }
  assert.ok(text(page('/faa/').html).includes('she acts as an independent evaluator'), '/faa/ lost the independence wording');
  assert.ok(text(page('/forensic/').html).includes('independent evaluator, not a treating provider'), '/forensic/ lost the independence wording');
  assert.ok(page('/forensic/').html.includes('/about/#publications"'), '/forensic/ does not point to the publications');
});

test('faa page introduces the evaluator and keeps the letter-requirement line without an acceptability claim', () => {
  const body = text(page('/faa/').html);
  assert.ok(body.includes('Who conducts the evaluation'), '/faa/ has no evaluator section');
  assert.ok(body.includes('Read that part of the letter to us when you call'), '/faa/ lost the letter-requirement line');
  assert.ok(body.includes('confirm before scheduling'), '/faa/ should say the office confirms before scheduling');
  assert.doesNotMatch(body, /to hand\b/, '/faa/ still says "to hand"');
  assert.doesNotMatch(body, /(is|are) (accepted|acceptable|recognized|approved) by the FAA/i, '/faa/ claims FAA acceptance');
  assert.ok(body.includes('Independent evaluator, not your treating provider'), '/faa/ facts row wording');
  assert.ok(body.includes('With your AME or HIMS AME, with your authorization'), '/faa/ coordination should mention authorization');
});

test('home hero: portrait, benefit line, and a second button that points patients to their page', () => {
  const home = page('/').html;
  const hero = home.match(/<section class="hero[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(tags(hero, 'img').some((t) => /Perumparaichallai/.test(attr(t, 'alt') ?? '')), 'the hero has no portrait');
  assert.ok(tags(hero, 'a').some((t) => attr(t, 'href') === '/patients/'), 'the hero has no link to /patients/');
  assert.doesNotMatch(text(hero), /Make a referral/, 'the hero still says "Make a referral"');
  assert.equal((text(home).match(/American Board of Professional Psychology/g) ?? []).length, 1, 'the homepage should name ABPP in full once');
});

test('an original, self-hosted map is on the home and contact pages; the video is optional', () => {
  for (const route of ['/', '/contact/']) {
    const html = page(route).html;
    const svg = html.match(/<svg[^>]*role="img"[\s\S]*?<\/svg>/)?.[0];
    assert.ok(svg, `${route} has no map`);
    assert.match(svg, /<title[^>]*>[^<]+<\/title>/, `${route} map has no title`);
    assert.match(svg, /<desc[^>]*>[\s\S]+?<\/desc>/, `${route} map has no description`);
    assert.ok(text(svg).includes('2400 N Central Ave'), `${route} map does not mark the address`);
    assert.doesNotMatch(svg, /<image|href=|url\(/, `${route} map loads something`);
    assert.match(text(html), /not to scale/i, `${route} map should say it is not to scale`);
  }
  const contact = page('/contact/').html;
  const fold = contact.match(/<details class="[^"]*approach-fold[\s\S]*?<\/details>/)?.[0] ?? '';
  assert.match(text(fold.match(/<summary[\s\S]*?<\/summary>/)?.[0] ?? ''), /video/, 'the directions video should sit inside a <details> whose summary names it');
  assert.match(fold, /<video/, 'the directions video should sit inside the disclosure');
  assert.doesNotMatch(contact.match(/<details class="[^"]*approach-fold[^>]*>/)?.[0] ?? ' open', /\sopen/, 'the video disclosure should start closed');
  assert.doesNotMatch(text(contact), /The office is in Suite 204\./, '/contact/ still has the filler Suite row');
});

test('patients page speaks to the person arranging care, and uses the shared emergency notice', () => {
  const html = page('/patients/').html;
  const body = text(html);
  assert.ok(body.includes('If you are arranging this for a family member'), '/patients/ has no section for family arranging care');
  assert.ok(html.includes('id="family"'), '/patients/ lost the #family anchor');
  assert.equal((html.match(/id="emergency-heading"/g) ?? []).length, 1, '/patients/ should render the emergency notice once');
  assert.doesNotMatch(body, /call the office on \(|Afterwards|Five things/, '/patients/ still has copy the review flagged');
});

test('long pages have an on-this-page row whose links all resolve', () => {
  for (const route of ['/evaluations/', '/faa/', '/forensic/', '/patients/', '/privacy/']) {
    const html = page(route).html;
    const nav = html.match(/<nav[^>]*aria-label="On this page"[\s\S]*?<\/nav>/)?.[0];
    assert.ok(nav, `${route} has no "On this page" row`);
    for (const tag of tags(nav, 'a')) {
      const id = attr(tag, 'href').slice(1);
      assert.ok(html.includes(`id="${id}"`), `${route} links to #${id}, which is not on the page`);
    }
  }
});

test('titles fit a search result (65 characters or fewer)', () => {
  for (const { route, html } of pages) {
    assert.ok(title(html).length <= 65, `${route} title is ${title(html).length} characters: ${title(html)}`);
  }
});

test('JSON-LD cannot close its own script element', () => {
  for (const { route, html } of pages) {
    for (const block of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      assert.ok(!block[1].includes('<'), `${route} JSON-LD contains a raw "<"`);
    }
  }
});

test('fonts are preloaded and the fallback faces are metric-matched', () => {
  for (const { route, html } of everyPage) {
    const preloads = tags(html, 'link').filter((t) => attr(t, 'rel') === 'preload' && attr(t, 'as') === 'font');
    assert.equal(preloads.length, 2, `${route} should preload the two latin font files`);
    for (const tag of preloads) {
      assert.ok(existsSync(distFile(attr(tag, 'href'))), `${route} preloads a font that is not in dist/`);
      assert.match(tag, /\scrossorigin/, `${route} font preload needs crossorigin`);
    }
  }
  const css = walk(DIST).filter((file) => file.endsWith('.css')).map((file) => readFileSync(file, 'utf8')).join('');
  assert.match(css, /Newsreader Fallback/, 'no metric-matched serif fallback');
  assert.match(css, /Source Sans Fallback/, 'no metric-matched sans fallback');
  assert.match(css, /size-adjust/, 'fallback faces should set size-adjust');
});

test('checklist covers the wording added in the final fix wave', { skip: NO_CHECKLIST }, () => {
  const doc = readFileSync(CHECKLIST, 'utf8');
  for (const topic of ['court order', 'photograph', 'arranging this for a family member', 'map', 'logo', 'psychboard.az.gov', 'npiregistry']) {
    assert.ok(doc.includes(topic), `content-confirmation.md does not cover "${topic}"`);
  }
});

// Owner's decision (December 2026): the site shows no ratings or reviews of
// the practice, in its text or its structured data, and its map links open a
// plain address pin, not the business listing with its rating.
test('no page shows a rating, a review or a testimonial', () => {
  for (const { route, html } of pages) {
    assert.ok(!/aggregateRating|ratingValue|reviewCount|"@type":\s*"Review"/i.test(html), `${route} has rating data in its markup`);
    const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
    assert.ok(!/\b(testimonials?|star rating|\d(\.\d)? stars?|google reviews?|patient reviews?|leave (us )?a review)\b/i.test(text), `${route} mentions ratings or reviews`);
  }
});

test('map links open the address, not the business listing', () => {
  for (const { route, html } of pages) {
    for (const href of tags(html, 'a').map((tag) => attr(tag, 'href')).filter((h) => h && h.includes('google.com/maps'))) {
      const decoded = decodeURIComponent(href.replace(/&amp;/g, '&'));
      assert.ok(decoded.includes('2400 N Central Ave'), `${route}: map link has no street address: ${href}`);
      assert.ok(!/BrainCare/i.test(decoded), `${route}: map link names the practice, which opens the rated listing: ${href}`);
    }
  }
});

// ---------- Polish round: older visitors, phones, print ----------

test('every page loads the text-size script from <head>, and offers "Larger text" as a real button', () => {
  for (const { route, html } of everyPage) {
    const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? '';
    const early = tags(head, 'script').filter((t) => attr(t, 'src') === '/text-size.js');
    assert.equal(early.length, 1, `${route} should load /text-size.js once, in <head>`);
    assert.doesNotMatch(early[0], /\s(defer|async|type="module")/, `${route}: the text-size script must run before first paint`);
    const buttons = tags(html, 'button').filter((t) => /\sdata-text-size/.test(t));
    assert.equal(buttons.length, 3, `${route} should offer "Larger text" in the audience row, as "AA" in the bar for small screens, and spelled out in the phone menu`);
    const menu = html.match(/<nav id="site-menu"[\s\S]*?<\/nav>/)?.[0] ?? '';
    assert.match(menu, /data-text-size[\s\S]*?>Larger text</, `${route}: the phone menu does not spell out "Larger text"`);
    // The small one shows "AA" only; its name is still "Larger text".
    const compact = html.match(/<button[^>]*class="[^"]*\bcompact\b[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '';
    assert.match(compact, /\sdata-text-size/, `${route}: the bar has no compact "Larger text" button`);
    assert.match(compact, /<span class="[^"]*visually-hidden[^"]*"[^>]*>Larger text<\/span>/, `${route}: the "AA" button is not named "Larger text"`);
    const bar = html.match(/<div class="actions"[\s\S]*?<nav id="site-menu"/)?.[0] ?? '';
    assert.ok(bar.includes('data-text-size'), `${route}: "Larger text" should be in the bar, outside the menu`);
    for (const button of buttons) {
      assert.equal(attr(button, 'type'), 'button');
      assert.equal(attr(button, 'aria-pressed'), 'false', `${route}: "Larger text" should start unpressed`);
    }
  }
  const script = read('text-size.js');
  assert.ok(script, 'dist/text-size.js is missing');
  assert.match(script, /try\s*\{[\s\S]*localStorage[\s\S]*\}\s*catch/, 'reading the stored preference must be inside try/catch');
  // The one key is the only thing the site stores, and nothing sets a cookie.
  const scripts = walk(DIST).filter((file) => file.endsWith('.js')).map((file) => readFileSync(file, 'utf8')).join('\n');
  assert.doesNotMatch(scripts, /document\.cookie|sessionStorage|indexedDB/, 'the site should store nothing but the text-size preference');
  assert.deepEqual([...new Set([...scripts.matchAll(/["'`](azbc-[a-z-]+)["'`]/g)].map((m) => m[1]))], ['azbc-text-size']);
  assert.match(read('noscript.css') ?? '', /\[data-text-size\]/, 'without scripting the control should be removed');
});

test('the smallest type token is 16px, and the stylesheet handles forced colours and print', () => {
  const css = walk(DIST).filter((file) => file.endsWith('.css')).map((file) => readFileSync(file, 'utf8')).join('');
  assert.match(css, /--step--1:\s*1rem/, '--step--1 should be 1rem (16px)');
  assert.match(css, /@media\s*\(forced-colors:\s*active\)/, 'no forced-colors styles');
  assert.match(css, /@media print/, 'no print styles');
  assert.match(css, /html\.text-large\{[^}]*font-size:\s*120%/, 'no .text-large rule on the root');
});

// Design round 1: the "In short" box and the row of facts under it said the
// same things twice. They are one "At a glance" panel now.
test('patients and evaluations open with one "At a glance" panel, and no second row of facts', () => {
  const expected = {
    '/patients/': [
      ['How long', 'Usually three to six hours'],
      ['Who', 'Age 13 and older'],
      ['Referral', 'Needed, from your doctor'],
      ['Arrive', '15–20 minutes early'],
    ],
    '/evaluations/': null,
  };
  for (const route of ['/patients/', '/evaluations/']) {
    const html = page(route).html;
    const panels = html.match(/<section class="glance[\s\S]*?<\/section>/g) ?? [];
    assert.equal(panels.length, 1, `${route} should have one "At a glance" panel`);
    const box = panels[0];
    assert.match(box, /<h2[^>]*>At a glance<\/h2>/, `${route}: the panel should be headed "At a glance"`);
    assert.ok(html.indexOf('class="glance') < html.indexOf('aria-label="On this page"'), `${route}: "At a glance" should come before the page links`);
    assert.doesNotMatch(html, /class="in-short|In short/, `${route} still has the "In short" box`);
    assert.doesNotMatch(html.replace(/<section class="print-sheet[\s\S]*?<\/section>/g, ''), /<dl class="fact-row/, `${route} repeats the facts in a second row`);
    const facts = [...box.matchAll(/<dt[^>]*>([^<]*)<\/dt>\s*<dd[^>]*>([^<]*)<\/dd>/g)].map((m) => [m[1].trim(), m[2].trim()]);
    assert.equal(facts.length, 4, `${route} "At a glance" should give four facts`);
    if (expected[route]) assert.deepEqual(facts, expected[route]);
    const body = text(box);
    assert.ok(body.includes('three to six hours'), `${route} "At a glance" should give the length`);
    assert.match(body, /15–20 minutes early/, `${route} "At a glance" should say when to arrive`);
    assert.match(body, /list of your medications/, `${route} "At a glance" should say what to bring`);
    // No insurance plan, fee or turnaround is stated anywhere near the top.
    assert.doesNotMatch(body, /Medicare|Medicaid|AHCCCS|\$\s?\d|within \d+ (business )?(days|weeks)/i);
  }
  // Design round 2: each page has its primary actions in the hero, where the
  // other audience pages have them, and the panel does not repeat the call.
  const evaluations = page('/evaluations/').html.match(/<section class="glance[\s\S]*?<\/section>/)[0];
  assert.ok(!tags(evaluations, 'a').some((t) => attr(t, 'href') === 'tel:+16028924403'), '/evaluations/ "At a glance" repeats the call button');
  const evaluationsHero = page('/evaluations/').html.match(/<section class="page-hero[\s\S]*?<\/section>/)?.[0] ?? '';
  const heroButtons = (evaluationsHero.match(/<a[^>]*class="[^"]*\bbutton\b[^>]*>[\s\S]*?<\/a>/g) ?? []).map((a) => [attr(tags(a, 'a')[0], 'href'), text(a).trim()]);
  assert.deepEqual(heroButtons, [['tel:+16028924403', 'Call (602) 892-4403'], ['/patients/', 'What to expect at a visit']], 'the /evaluations/ hero should offer the call and "What to expect at a visit"');
  const hero = page('/patients/').html.match(/<section class="page-hero[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(tags(hero, 'a').some((t) => attr(t, 'href') === 'tel:+16028924403'), 'the /patients/ hero has no call button');
  assert.match(hero.match(/<button[^>]*data-print[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '', /Print your visit sheet/, 'the /patients/ hero should offer "Print your visit sheet"');
});

test('forensic page has four confirmed facts and the evaluator in its hero, and adds no owner facts', () => {
  const html = page('/forensic/').html;
  const strip = html.match(/<dl class="fact-row[\s\S]*?<\/dl>/)?.[0] ?? '';
  const facts = [...strip.matchAll(/<dt[^>]*>([^<]*)<\/dt>\s*<dd[^>]*>([^<]*)<\/dd>/g)].map((m) => [m[1].trim(), m[2].trim()]);
  assert.deepEqual(facts, [
    ['Role', 'Independent evaluator'],
    ['Examination', 'In person in Phoenix'],
    ['Records', 'Reviewed before the examination'],
    ['Testimony', 'Deposition and trial, on request'],
  ]);
  const hero = html.match(/<section class="page-hero[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(tags(hero, 'img').some((t) => /Perumparaichallai/.test(attr(t, 'alt') ?? '')), 'the forensic hero has no portrait');
  assert.ok(text(hero).includes('Arizona license #4203'), 'the forensic hero should give the license');
  assert.ok(tags(hero, 'a').some((t) => attr(t, 'href') === 'https://abpp.org/directory/entry/244001'), 'the forensic hero should link to the ABPP entry');
  assert.doesNotMatch(text(html), /plaintiff|defen[cs]e counsel|criminal|fee schedule|retainer/i, '/forensic/ states something only the owner can confirm');
});

// Design round 1: the answer to the first question a pilot has is in the
// hero itself, with the one action that settles it.
test('faa page answers the acceptance question first, in its hero, with a call button', () => {
  const html = page('/faa/').html;
  const nav = html.match(/<nav[^>]*aria-label="On this page"[\s\S]*?<\/nav>/)?.[0] ?? '';
  // Design round 2: the callout is in the hero, so it is not a jump target.
  assert.ok(!tags(nav, 'a').some((t) => attr(t, 'href') === '#accept'), '"On this page" should not list the callout in the hero');
  assert.equal(attr(tags(nav, 'a')[0], 'href'), '#evaluator');
  const hero = html.match(/<section class="page-hero[\s\S]*?<\/section>/)?.[0] ?? '';
  const callout = hero.match(/<aside class="accept[\s\S]*?<\/aside>/)?.[0];
  assert.ok(callout, 'the /faa/ hero has no acceptance callout');
  assert.match(callout, /\sid="accept"/);
  assert.match(callout, /<h2[^>]*>Will the FAA accept an evaluation from this office\?<\/h2>/, 'the acceptance question should be an h2');
  const button = callout.match(/<a[^>]*class="[^"]*\bbutton\b[^>]*>[\s\S]*?<\/a>/)?.[0] ?? '';
  assert.match(button, /href="tel:\+16028924403"/, 'the callout button should call the office');
  assert.equal(text(button).trim(), 'Call with your FAA letter');
  assert.ok(text(callout).includes('(602) 892-4403'), 'the callout should show the number');
  assert.ok(html.indexOf('class="accept') < html.indexOf('class="fact-row'), 'the callout should come before the facts row');
  assert.ok(html.indexOf('class="accept') < html.indexOf('id="evaluator"'), 'the callout should come before the evaluator section');
  assert.equal((text(html).match(/Will the FAA accept an evaluation from this office\?/g) ?? []).length, 1, 'the question should appear once');
});

test('contact page: directions come before "Who to contact", with one map button', () => {
  const html = page('/contact/').html;
  assert.ok(html.indexOf('id="directions"') < html.indexOf('id="routes"'), '"Finding the office" should come before "Who to contact, and how"');
  const section = html.match(/<section id="directions"[\s\S]*?<\/section>/)?.[0] ?? '';
  const mapLinks = tags(section, 'a').filter((t) => (attr(t, 'href') ?? '').includes('google.com/maps'));
  assert.equal(mapLinks.length, 2);
  assert.equal(mapLinks.filter((t) => /class="[^"]*\bbutton\b/.test(t)).length, 1, 'one map link should be the button');
  assert.match(mapLinks.find((t) => /\bbutton\b/.test(attr(t, 'class')))?.toString() ?? '', /maps\/dir\//, 'the button should plan a route');
  // The poster still is only ever the video's poster, inside the closed disclosure.
  assert.equal((html.match(/directions-poster\.jpg/g) ?? []).length, 1, 'the directions poster should not be shown outside the video');
});

test('patients and physicians carry a print sheet built from existing facts', () => {
  const patients = page('/patients/').html.match(/<section class="print-sheet[\s\S]*?<\/section>/)?.[0];
  assert.ok(patients, '/patients/ has no print sheet');
  const visit = text(patients);
  for (const fact of ['AZ BrainCare', '2400 N Central Ave, Suite 204', '(602) 892-4403', 'Monday – Friday, 9:00 AM – 5:00 PM', '“1-hour visitor”', '15–20 minutes early', 'Photo ID', 'Insurance card']) {
    assert.ok(visit.includes(fact), `the visit sheet does not give "${fact}"`);
  }
  assert.match(patients, /<svg[^>]*role="img"/, 'the visit sheet has no map');
  assert.equal(tags(page('/patients/').html, 'button').filter((t) => /\sdata-print/.test(t)).length, 1, '/patients/ should have one print button, in the hero');

  const physicians = page('/physicians/').html.match(/<section class="print-sheet[\s\S]*?<\/section>/)?.[0];
  assert.ok(physicians, '/physicians/ has no fax cover sheet');
  const fields = [...physicians.matchAll(/<dt[^>]*>([^<]*)<\/dt>\s*<dd[^>]*><\/dd>/g)].map((m) => m[1].trim().toLowerCase());
  assert.deepEqual(fields, REFERRAL_CONTENTS);
  assert.ok(text(physicians).includes('(602) 847-2586') && text(physicians).includes('(602) 892-4403'), 'the cover sheet needs the fax and phone numbers');
});

test('home: the clinician section is not headed with her name a third time, and the cards are links', () => {
  const html = page('/').html;
  const headings = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1]).trim());
  assert.ok(headings.includes('About the clinician'), 'the clinician section should be headed "About the clinician"');
  assert.ok(!headings.some((h) => /Perumparaichallai/.test(h)), 'no h2 on the homepage should repeat her full name');
  const doors = html.match(/<ul class="doors[\s\S]*?<\/ul>/)?.[0] ?? '';
  assert.deepEqual(tags(doors, 'a').map((t) => attr(t, 'href')), ['/patients/', '/physicians/', '/forensic/', '/faa/']);
  assert.equal((doors.match(/<li/g) ?? []).length, 4);
  assert.equal((doors.match(/<h3/g) ?? []).length, 4, 'each card should keep its heading');
});

test('checklist covers the wording changed in the polish round', { skip: NO_CHECKLIST }, () => {
  const doc = readFileSync(CHECKLIST, 'utf8');
  for (const topic of ['At a glance', 'Larger text', 'Print your visit sheet', 'fax cover sheet', 'search for license 4203', 'About the clinician']) {
    assert.ok(doc.includes(topic), `content-confirmation.md does not cover "${topic}"`);
  }
});

// ---------- Design round 1 ----------

const headerOf = (html) => (html.match(/<div class="utility[\s\S]*?<\/header>/)?.[0] ?? '');
const hrefs = (fragment) => tags(fragment, 'a').map((t) => attr(t, 'href'));

test('header: no destination is offered twice, and the menu leads with "Information for"', () => {
  const audiences = ['/patients/', '/physicians/', '/forensic/', '/faa/'];
  const practice = ['/evaluations/', '/treatment/', '/about/', '/contact/'];
  for (const { route, html } of everyPage) {
    const header = headerOf(html);
    assert.ok(header, `${route} has no header`);
    const row = header.match(/<nav class="utility-nav[\s\S]*?<\/nav>/)?.[0] ?? '';
    const menu = header.match(/<nav id="site-menu"[\s\S]*?<\/nav>/)?.[0] ?? '';
    const menuAudiences = menu.match(/<div class="menu-audiences[\s\S]*?<\/div>/)?.[0] ?? '';
    const menuPractice = menu.match(/<div class="menu-practice[\s\S]*?<\/div>/)?.[0] ?? '';
    assert.deepEqual(hrefs(row), audiences, `${route} audience row`);
    assert.deepEqual(hrefs(menuPractice), practice, `${route} main nav should be Evaluations, Treatment, About, Contact`);
    assert.deepEqual(text(menuPractice).replace(/^\s*Practice/, '').trim().split(/\s+/), ['Evaluations', 'Treatment', 'About', 'Contact']);
    // What a wide screen shows: the audience row and the main nav. Nothing twice.
    const wide = [...hrefs(row), ...hrefs(menuPractice)];
    assert.equal(new Set(wide).size, wide.length, `${route} header offers a destination twice`);
    // What a small screen shows: the menu. Audiences first, then the practice links. Nothing twice.
    assert.deepEqual(hrefs(menu), [...audiences, ...practice], `${route} menu should list "Information for" first`);
    assert.ok(menu.indexOf('menu-audiences') < menu.indexOf('menu-practice'));
    assert.deepEqual(hrefs(menuAudiences), audiences);
  }
});

test('header: exactly one link is marked as the current page, or none', () => {
  const inHeader = ['/patients/', '/physicians/', '/forensic/', '/faa/', '/evaluations/', '/treatment/', '/about/', '/contact/'];
  for (const { route, html } of everyPage) {
    const header = headerOf(html);
    const row = header.match(/<nav class="utility-nav[\s\S]*?<\/nav>/)?.[0] ?? '';
    const menu = header.match(/<nav id="site-menu"[\s\S]*?<\/nav>/)?.[0] ?? '';
    const menuPractice = menu.match(/<div class="menu-practice[\s\S]*?<\/div>/)?.[0] ?? '';
    const current = (fragment) => tags(fragment, 'a').filter((t) => attr(t, 'aria-current') === 'page').map((t) => attr(t, 'href'));
    const want = inHeader.includes(route) ? [route] : [];
    // Wide screens: the row and the main nav together. Small screens: the menu.
    assert.deepEqual([...current(row), ...current(menuPractice)], want, `${route}: wide header marks the wrong link`);
    assert.deepEqual(current(menu), want, `${route}: menu marks the wrong link`);
  }
});

test('the footer still lists every practice page, and names the Notice link plainly', () => {
  for (const { route, html } of everyPage) {
    const footer = html.match(/<footer class="site-footer[\s\S]*?<\/footer>/)?.[0] ?? '';
    for (const href of ['/evaluations/', '/treatment/', '/forensic/', '/faa/', '/about/', '/contact/', '/patients/', '/physicians/']) {
      assert.ok(hrefs(footer).includes(href), `${route} footer has no link to ${href}`);
    }
    assert.ok(tags(footer, 'a').length && text(footer).includes('Notice of Privacy Practices: how to request a copy'), `${route} footer Notice link is not relabelled`);
  }
});

test('the emergency notice is a red alert card with 911 and 988 as call buttons', () => {
  const css = walk(DIST).filter((file) => file.endsWith('.css')).map((file) => readFileSync(file, 'utf8')).join('');
  assert.match(css, /--alert:\s*#8c2f24/i, 'no alert red token');
  assert.match(css, /--alert-tint:\s*#faf3f1/i, 'no alert tint token');
  assert.match(css, /\.emergency\[[^\]]*\]\{[^}]*border[^}]*var\(--alert\)/, 'the notice has no red border');
  assert.match(css, /\.emergency\[[^\]]*\]\{[^}]*background:\s*var\(--alert-tint\)/, 'the notice has no tint');
  for (const route of ['/patients/', '/contact/']) {
    const notice = page(route).html.match(/<aside class="emergency[\s\S]*?<\/aside>/)?.[0];
    assert.ok(notice, `${route} has no emergency notice`);
    assert.match(notice, /<svg class="icon icon--alert"[^>]*aria-hidden="true"/, `${route}: the notice has no alert icon`);
    const pills = tags(notice, 'a').filter((t) => /\bpill\b/.test(attr(t, 'class') ?? ''));
    assert.deepEqual(pills.map((t) => attr(t, 'href')), ['tel:911', 'tel:988'], `${route}: 911 and 988 should be call buttons`);
    assert.match(text(notice), /Call 911/);
    assert.match(text(notice), /Call 988/);
  }
});

test('icons are decoration: hidden from assistive technology, and always beside words', () => {
  let count = 0;
  for (const { route, html } of everyPage) {
    for (const svg of html.match(/<svg class="icon[^>]*>/g) ?? []) {
      count += 1;
      assert.match(svg, /aria-hidden="true"/, `${route}: an icon is not aria-hidden`);
      assert.match(svg, /focusable="false"/, `${route}: an icon is focusable`);
      assert.doesNotMatch(svg, /role=|aria-label/, `${route}: an icon should not carry a role or a name`);
    }
    // No link or button is an icon alone.
    for (const control of html.match(/<(a|button)\b[^>]*>[\s\S]*?<\/\1>/g) ?? []) {
      if (!control.includes('class="icon')) continue;
      assert.ok(text(control).trim().length > 0, `${route}: a control has an icon and no words`);
    }
  }
  assert.ok(count > 20, 'the icon set is not in use');
});

test('nothing is hidden for a scroll reveal, and nothing is folded away on phones', () => {
  const css = walk(DIST).filter((file) => file.endsWith('.css')).map((file) => readFileSync(file, 'utf8')).join('');
  const js = walk(DIST).filter((file) => file.endsWith('.js')).map((file) => readFileSync(file, 'utf8')).join('');
  assert.doesNotMatch(css, /data-reveal|data-fold/, 'the stylesheet still has reveal or fold rules');
  assert.doesNotMatch(js, /data-reveal|dataset\.reveal|data-fold|IntersectionObserver/, 'the scripts still reveal or fold content');
  for (const { route, html } of everyPage) {
    assert.doesNotMatch(html, /data-reveal/, `${route} still marks content for reveal`);
    assert.doesNotMatch(html, /data-fold-mobile/, `${route} still folds content on phones`);
  }
  // The three sections the old site folded on phones are plain content now.
  assert.doesNotMatch(page('/').html.match(/<section id="clinician"[\s\S]*?<\/section>/)?.[0] ?? '<details', /<details/, 'home credentials are folded');
  assert.equal((page('/evaluations/').html.match(/<details/g) ?? []).length, 0, '/evaluations/ still folds content');
  // Every step in a process list shows its description, on every screen.
  for (const route of ['/', '/evaluations/', '/physicians/', '/forensic/', '/faa/']) {
    const list = page(route).html.match(/<ol class="steps[\s\S]*?<\/ol>/)?.[0];
    assert.ok(list, `${route} has no process steps`);
    for (const item of list.match(/<li[\s\S]*?<\/li>/g) ?? []) {
      assert.match(item, /<h3[^>]*>[^<]+<\/h3>[\s\S]*<p[^>]*>[^<]+/, `${route}: a step has no description`);
    }
  }
});

test('long lists sit in full-width reference sections, not beside a sticky heading', () => {
  for (const route of ['/patients/', '/evaluations/', '/physicians/', '/forensic/', '/faa/', '/about/']) {
    const html = page(route).html;
    const sections = html.match(/<div class="reference[\s"][\s\S]*?<\/section>/g) ?? [];
    assert.ok(sections.length >= 1, `${route} has no reference section`);
    for (const section of sections) {
      assert.match(section, /class="reference-head/, `${route}: a reference section has no heading block`);
      assert.match(section, /class="[^"]*reference-(body|list|pair)/, `${route}: a reference section has no body`);
    }
  }
  const css = walk(DIST).filter((file) => file.endsWith('.css')).map((file) => readFileSync(file, 'utf8')).join('');
  assert.match(css, /@media\s*\((?:min-width:\s*64rem|width>=64rem)\)\{[^@]*\.reference-list,\.reference-pair\{grid-template-columns:\s*1fr 1fr/, 'reference lists should be two columns from 1024px');
  assert.match(css, /--section-y:\s*clamp\(2\.5rem,\s*1\.5rem \+ 3\.2vw,\s*5rem\)/, 'section spacing is not the round-1 value');
});

test('audience pages put the task first', () => {
  const physicians = page('/physicians/').html;
  const hero = physicians.match(/<section class="page-hero[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(text(hero).includes('(602) 847-2586'), 'the physicians hero should give the fax number');
  assert.match(hero.match(/<button[^>]*data-print[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '', /Print fax cover sheet/, 'the physicians hero should offer the cover sheet');
  assert.ok(tags(hero, 'a').some((t) => attr(t, 'href') === 'tel:+16028924403'), 'the physicians hero should offer the office number');
  assert.ok(text(hero).includes('Monday – Friday, 9:00 AM – 5:00 PM'), 'the physicians hero should give the hours');
  assert.ok(physicians.indexOf('id="referral-contents"') < physicians.indexOf('id="process"'), 'the checklist should come before the process');
  const steps = physicians.match(/<section id="process"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.equal((steps.match(/<ol class="steps[\s\S]*?<\/ol>/)?.[0].match(/<li/g) ?? []).length, 4, 'the physicians process should have four steps');

  const forensic = page('/forensic/').html;
  // Design round 2: the three steps are given once, as the first section.
  assert.doesNotMatch(forensic, /retain-strip/, 'the forensic page still has the summary strip');
  const retain = forensic.match(/<section id="retain"[\s\S]*?<\/section>/)?.[0] ?? '';
  for (const step of ['Contact the office', 'Conflict check', 'Engagement terms']) {
    assert.ok(text(retain).includes(step), `the forensic "How to retain" section has no "${step}"`);
    assert.equal(text(forensic.replace(/<section class="print-sheet[\s\S]*?<\/section>/g, '')).split(step).length - 1, 1, `"${step}" should appear once`);
  }
  assert.equal(forensic.match(/<section id="([^"]+)"/)?.[1], 'retain', '"How to retain" should be the first section after the facts');
  assert.ok(forensic.indexOf('class="fact-row') < forensic.indexOf('id="retain"'), 'the facts should come before "How to retain"');
  assert.match(forensic.match(/<section class="page-hero[\s\S]*?<\/section>/)?.[0] ?? '', /class="[^"]*\bsummary\b[^"]*\bcard\b|class="[^"]*\bcard\b[^"]*\bsummary\b/, 'the evaluator summary should be a framed card');

  // About: the portrait comes first in the hero, so a phone shows the face with the name.
  const about = page('/about/').html.match(/<section class="profile[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(about.indexOf('<img') > -1 && about.indexOf('<img') < about.indexOf('<h1'), 'the About portrait should come before the name');
});

test('contact: one "Plan a route" button with a pin, and a plain second link marked as external', () => {
  const section = page('/contact/').html.match(/<section id="directions"[\s\S]*?<\/section>/)?.[0] ?? '';
  const button = section.match(/<a[^>]*class="[^"]*\bbutton\b[^>]*>[\s\S]*?<\/a>/)?.[0] ?? '';
  assert.match(button, /icon--pin/, 'the directions button has no pin');
  assert.equal(text(button).trim(), 'Plan a route in Google Maps');
  const second = (section.match(/<a[^>]*class="[^"]*\blink-line\b[^>]*>[\s\S]*?<\/a>/g) ?? []).find((a) => a.includes('google.com/maps'));
  assert.ok(second, 'no second map link');
  assert.match(second, /icon--external/, 'the second map link is not marked as leaving the site');
  assert.equal(text(second).replace('(external site)', '').trim(), 'View the address in Google Maps');
  assert.match(page('/contact/').html, /<ul class="key[^"]*"[^>]*aria-label="Map key"/, 'the map has no key');
});


// ---------- Design round 2 ----------

test('directions are offered the same way everywhere: one button, one named link, one notice', () => {
  for (const route of ['/', '/patients/', '/contact/']) {
    const html = page(route).html.replace(/<section class="print-sheet[\s\S]*?<\/section>/g, '');
    const blocks = html.match(/<div class="directions"[\s\S]*?<\/div>/g) ?? [];
    assert.equal(blocks.length, 1, `${route} should have one directions block`);
    const [block] = blocks;
    const links = (block.match(/<a\b[\s\S]*?<\/a>/g) ?? []).map((a) => [text(a).replace('(external site)', '').trim(), attr(tags(a, 'a')[0], 'href')]);
    assert.deepEqual(links.map(([label]) => label), ['Plan a route in Google Maps', 'View the address in Google Maps'], `${route}: directions labels`);
    assert.match(links[0][1], /^https:\/\/www\.google\.com\/maps\/dir\//, `${route}: the button should open directions`);
    assert.match(links[1][1], /^https:\/\/www\.google\.com\/maps\/search\//, `${route}: the link should open the address`);
    assert.match(block, /<a[^>]*class="[^"]*\bbutton\b[^>]*>\s*<svg class="icon icon--pin/, `${route}: the button should carry the pin`);
    assert.match(block, /icon--external/, `${route}: the second link should be marked as leaving the site`);
    assert.ok(text(block).includes('Both links open Google Maps, which is run by Google under its own privacy policy.'), `${route}: the notice should sit with the links`);
    // No other link on the page goes to Google Maps.
    assert.equal(tags(html, 'a').filter((t) => (attr(t, 'href') ?? '').includes('google.com/maps')).length, 2, `${route} has a map link outside the block`);
    assert.doesNotMatch(text(html), /Open in Google Maps/, `${route} still uses the old link wording`);
  }
});

test('the four audience pages share one order: hero, summary, "On this page", sections', () => {
  const summary = { '/patients/': 'class="glance', '/evaluations/': 'class="glance', '/faa/': 'class="fact-row', '/forensic/': 'class="fact-row' };
  for (const [route, marker] of Object.entries(summary)) {
    const html = page(route).html.replace(/<section class="print-sheet[\s\S]*?<\/section>/g, '');
    const main = html.slice(html.indexOf('<main'));
    const order = [main.indexOf('class="page-hero'), main.indexOf(marker), main.indexOf('aria-label="On this page"'), main.search(/<section id="/)];
    assert.ok(order.every((at) => at > -1), `${route} is missing one of: hero, summary, "On this page", a section`);
    assert.deepEqual([...order].sort((a, b) => a - b), order, `${route}: hero, summary, "On this page", then the sections`);
    // Every "On this page" link lands on a section below the links, in page order.
    const nav = main.match(/<nav[^>]*aria-label="On this page"[\s\S]*?<\/nav>/)?.[0] ?? '';
    const targets = tags(nav, 'a').map((t) => attr(t, 'href').slice(1));
    const places = targets.map((id) => main.indexOf(`id="${id}"`));
    assert.ok(places.every((at) => at > order[2]), `${route}: an "On this page" link points above the links`);
    assert.deepEqual([...places].sort((a, b) => a - b), places, `${route}: "On this page" is not in page order`);
  }
  const forensicNav = page('/forensic/').html.match(/<nav[^>]*aria-label="On this page"[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.equal(attr(tags(forensicNav, 'a')[0], 'href'), '#retain', 'the forensic links should start with "How to retain"');
});

test('the horizon is drawn once on a page, in the footer', () => {
  for (const { route, html } of everyPage) {
    const horizons = html.match(/<svg[^>]*class="[^"]*\bhorizon\b/g) ?? [];
    assert.equal(horizons.length, 1, `${route} should draw the horizon once`);
    const footer = html.match(/<footer class="site-footer[\s\S]*?<\/footer>/)?.[0] ?? '';
    assert.match(footer, /class="[^"]*\bhorizon\b/, `${route}: the horizon should be in the footer`);
  }
});

test('privacy: how to request the notice comes first, with a call button, and the page uses the shared page links', () => {
  const html = page('/privacy/').html;
  const notice = html.match(/<section[^>]*id="notice-of-privacy-practices"[\s\S]*?<\/section>/)?.[0] ?? '';
  const request = notice.indexOf('A copy of the notice is available from the office on request');
  assert.ok(request > -1, 'the request instruction is missing');
  assert.ok(request < notice.indexOf('The Notice of Privacy Practices is a separate document'), 'the request instruction should come before the explanation');
  const button = notice.match(/<a[^>]*class="[^"]*\bbutton\b[^>]*>[\s\S]*?<\/a>/)?.[0] ?? '';
  assert.match(button, /href="tel:\+16028924403"/, 'the notice section has no call button');
  assert.match(html, /<nav[^>]*aria-label="On this page"/, '/privacy/ should use the shared "On this page" links');
  assert.doesNotMatch(html, /class="contents/, '/privacy/ still has its own contents list');
});

test('small things from design round 2: a clock by the hours, an empty box by each thing to bring', () => {
  const contact = page('/contact/').html;
  assert.match(contact, /<dt[^>]*>\s*<svg class="icon icon--clock[\s\S]*?<\/svg>\s*Office hours\s*<\/dt>/, 'the office hours have no clock');
  const bring = page('/patients/').html.match(/<section id="what-to-bring"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok((bring.match(/icon--box/g) ?? []).length >= 4, '"What to bring" should use the empty box');
  for (const { route, html } of everyPage) assert.doesNotMatch(html, /icon--check/, `${route} still draws a tick`);
  const glance = page('/patients/').html.match(/<section class="glance[\s\S]*?<\/section>/)?.[0] ?? '';
  const link = (glance.match(/<a\b[\s\S]*?<\/a>/g) ?? []).find((a) => text(a).trim() === 'Directions and parking');
  assert.ok(link, 'the patients "At a glance" has no "Directions and parking" link');
  assert.match(link, /icon--pin/);
  const target = attr(tags(link, 'a')[0], 'href');
  assert.match(target, /^#/);
  assert.ok(page('/patients/').html.includes(`id="${target.slice(1)}"`), 'the "Directions and parking" link has no target');
});

test('focus ring: 2.5px of ink, 3px off the control, aqua on the ink grounds, and no override pulls it in', () => {
  const css = walk(DIST).filter((file) => file.endsWith('.css')).map((file) => readFileSync(file, 'utf8')).join('');
  assert.match(css, /:focus-visible\{outline:2\.5px solid var\(--ink\);outline-offset:3px/, 'the focus ring is not 2.5px ink, 3px off');
  assert.match(css, /:focus-visible\{outline-color:var\(--aqua\)\}/, 'the ink grounds have no aqua ring');
  assert.doesNotMatch(css, /summary:focus-visible\{[^}]*outline-offset:0/, 'a disclosure pulls its ring in');
  assert.doesNotMatch(css, /:focus-visible\{[^}]*outline-color:var\(--alert\)/, 'a control draws its ring in red');
});

// ---------- Design round 3 ----------

test('home: the clinician comes before the audience cards in the source, with short descriptions', () => {
  const html = page('/').html;
  const hero = html.match(/<section class="hero[\s\S]*?<\/section>/)?.[0] ?? '';
  const [textAt, doorsAt, portraitAt] = ['class="hero-text', 'class="hero-doors', 'class="hero-portrait'].map((mark) => hero.indexOf(mark));
  // Home redesign: a worried visitor meets the clinician before choosing a route.
  assert.ok(textAt > -1 && portraitAt > textAt && doorsAt > portraitAt, 'the hero should read: text, portrait, audience cards');
  assert.doesNotMatch(hero, /href="tel:/, 'the hero repeats the header\'s call button');
  assert.match(hero, /Barrow Neurological Institute/, 'the hero does not name the training at Barrow');
  const blurbs = (hero.match(/<p class="blurb[^>]*>([\s\S]*?)<\/p>/g) ?? []).map((p) => text(p).trim());
  assert.equal(blurbs.length, 4);
  for (const blurb of blurbs) {
    const words = blurb.split(/\s+/).length;
    assert.ok(words >= 8 && words <= 13, `"${blurb}" has ${words} words (want 8 to 12 or so)`);
  }
});

test('the parking question is flagged for the owner as a launch blocker, and the instruction is unchanged', { skip: NO_CHECKLIST }, () => {
  const doc = readFileSync(CHECKLIST, 'utf8');
  const row = doc.split('\n').find((line) => /^\|\s*\d+\s*\|/.test(line) && line.includes('LAUNCH BLOCKER'));
  assert.ok(row, 'no numbered checklist row is marked LAUNCH BLOCKER');
  assert.match(row, /1-hour visitor spaces vs 3–6 hour evaluation — which parking should patients use for a full-day evaluation\?/);
  assert.match(row, /validation/i);
  assert.ok(doc.indexOf('LAUNCH BLOCKER') < doc.indexOf('## FAA evaluations page'), 'the blocker should also be called out at the top of the checklist');
  for (const route of ['/', '/patients/', '/contact/', '/evaluations/']) {
    assert.ok(text(page(route).html).includes('Park in the “1-hour visitor” spaces on the ground floor of the parking garage.'), `${route}: the parking instruction changed`);
  }
});

test('labels changed in round 3: the patients print button, and the treatment jump list', () => {
  const hero = page('/patients/').html.match(/<section class="page-hero[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.equal(text(hero.match(/<button[^>]*data-print[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '').trim(), 'Print your visit sheet (one page)');
  const services = page('/treatment/').html.match(/<nav class="services[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.match(services, /<p class="label services-label[^"]*"[^>]*>On this page<\/p>/, 'the treatment jump list has no "On this page" label');
});

test('FAA "For AMEs" and forensic "How to retain": contact labels carry their icons', () => {
  const ame = page('/faa/').html.match(/<dl class="ame-contacts[\s\S]*?<\/dl>/)?.[0] ?? '';
  assert.match(ame, /icon--phone[\s\S]*Office phone[\s\S]*icon--fax[\s\S]*Fax/);
  const retain = page('/forensic/').html.match(/<dl class="contacts[\s\S]*?<\/dl>/)?.[0] ?? '';
  assert.match(retain, /icon--phone[\s\S]*Phone[\s\S]*icon--mail[\s\S]*Email/);
});

// ---------- The doctor's overview (December 2026) ----------

test('site.ts facts parse: the wait, the review time, four referral items, eight plans', () => {
  assert.equal(WAIT, '4–5 months');
  assert.equal(REVIEW, 'about one week');
  assert.equal(REFERRAL_CONTENTS.length, 4);
  assert.equal(PLANS.length, 8);
});

test('no page offers a school, academic or learning disability evaluation', () => {
  for (const { route, html } of pages) {
    const body = text(html);
    assert.doesNotMatch(body, /school evaluation|school records|school psycholog|learning and development|learning disabilit(y|ies)(?! evaluations\.)/i, `${route} mentions school or learning disability evaluation`);
    assert.ok(!html.includes('id="school"'), `${route} still has the school comparison`);
  }
  for (const route of ['/evaluations/', '/physicians/']) {
    assert.ok(text(page(route).html).includes('The office does not do academic or learning disability evaluations.'), `${route} does not say what the office does not do`);
  }
  assert.doesNotMatch(text(page('/evaluations/').html), /learning disability\./, 'the conditions list still names learning disability');
});

test('the length is three to six hours everywhere, and the youngest age is 13', () => {
  for (const { route, html } of pages) {
    assert.doesNotMatch(text(html), /four to six hours|4–6 hours|Age 14|aged 14/i, `${route} gives the old length or age`);
  }
  for (const route of ['/', '/patients/', '/evaluations/']) {
    assert.ok(text(page(route).html).includes('three to six hours'), `${route} does not give the length`);
  }
  assert.ok(text(page('/physicians/').html).includes('aged 13 and older'), '/physicians/ does not give the youngest age');
});

test('the insurance list is rendered from site.ts on the patients and evaluations pages', () => {
  for (const route of ['/patients/', '/evaluations/']) {
    const section = page(route).html.match(/<section id="insurance"[\s\S]*?<\/section>/)?.[0] ?? '';
    assert.ok(section, `${route} has no insurance section`);
    const body = text(section);
    for (const plan of PLANS) assert.ok(body.includes(plan), `${route} does not list ${plan}`);
    assert.ok(body.includes('all plans except EPO') && body.includes('all plans except Medicare'), `${route} drops a plan's exception`);
    assert.ok(body.includes('Private pay costs vary by evaluation.'), `${route} does not mention private pay`);
    assert.doesNotMatch(body, /\$\s?\d/, `${route} states a price`);
  }
});

test('referral requirements and the wait are rendered from site.ts', () => {
  const physicians = text(page('/physicians/').html);
  assert.ok(physicians.includes(`currently about ${WAIT} out`), '/physicians/ does not give the wait');
  assert.ok(physicians.includes(`Allow ${REVIEW}`), '/physicians/ does not give the review time');
  assert.match(physicians, /A referral is required for a clinical evaluation/);
  const patients = page('/patients/').html;
  const scheduling = patients.match(/<section id="scheduling"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(scheduling, '/patients/ has no "Making an appointment" section');
  for (const fact of [`about ${WAIT} away`, `Allow ${REVIEW}`, 'cancellation list', 'A referral is needed', '(602) 847-2586']) {
    assert.ok(text(scheduling).includes(fact), `/patients/ scheduling does not give "${fact}"`);
  }
  assert.ok(text(page('/contact/').html).includes(`about ${WAIT} away`), '/contact/ does not give the wait');
});

test('the team on the About page: Parker and Angela, the interns line, and no personal details', () => {
  const section = page('/about/').html.match(/<section id="team"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(section, '/about/ has no team section');
  const body = text(section);
  assert.match(section, /<h3[^>]*>\s*Parker Garrison Krain\s*<\/h3>/);
  assert.match(section, /<h3[^>]*>\s*Angela\s*<\/h3>/);
  for (const fact of ['Postdoctoral fellow', 'Front office administrator, part time', 'Applied Behavior Analysis', 'graduate interns']) {
    assert.ok(body.includes(fact), `the team section does not give "${fact}"`);
  }
  assert.doesNotMatch(body, /bunny|Barbara|reality TV|friends|technician|BCBA|ABA clinic|coming soon/i, 'the team section carries personal details or a placeholder');
  assert.doesNotMatch(TEAM, /bunny|Barbara|reality|BCBA/i, 'site.ts carries personal details');
  // The doctor stays first: the team comes after her background.
  const html = page('/about/').html;
  assert.ok(html.indexOf('id="background"') < html.indexOf('id="team"'), 'the team should follow her background');
});

test('contact: no automated system, two business days, and the voicemail note', () => {
  const contact = text(page('/contact/').html);
  for (const fact of ['does not use an automated system', 'up to 2 business days', 'If you reach voicemail, leave a message with your name, how to reach you and the reason for your call.', 'Without a voicemail, the office cannot call you back.']) {
    assert.ok(contact.includes(fact), `/contact/ does not say "${fact}"`);
  }
});

test('the evaluations page explains scans, limits and the two specialties', () => {
  const html = page('/evaluations/').html;
  for (const id of ['limits', 'specialties', 'insurance']) assert.ok(html.includes(`id="${id}"`), `/evaluations/ has no #${id}`);
  const body = text(html);
  assert.match(body, /brain scan shows the brain’s structure/);
  assert.match(body, /busy workplace/);
  assert.doesNotMatch(body, /classroom|student/i, '/evaluations/ still talks about students');
  assert.match(body, /Clinical psychologist/);
});
