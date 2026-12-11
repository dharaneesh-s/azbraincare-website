# AZ BrainCare Website Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a premium, multi-page, static AZ BrainCare website in Astro on the `redesign` branch, serving patients, physicians, attorneys, and pilots/ATC with equal weight.

**Architecture:** Astro static output (`dist/`), one `BaseLayout` with shared header/footer/SEO, page content in `.astro` pages, clinic facts in one data module. Vanilla JS only (mobile menu, reveal). Tests are Node `node:test` checks over the built HTML plus Playwright + axe in a real browser.

**Tech Stack:** Astro 7.x, TypeScript (strict, data module only), self-hosted fonts via `@fontsource-variable/*`, `@astrojs/sitemap`, Playwright (`channel: 'chrome'`), `@axe-core/playwright`, Lighthouse CLI via npx.

**Spec:** `docs/superpowers/specs/2026-12-11-website-redesign-design.md` — read it fully before any task. §5 (visual), §6 (content accuracy), §7 (privacy) are binding.

## Global Constraints
- Work only on branch `redesign`. Never push, never touch `main`, DNS, GoDaddy, or GitHub Pages settings.
- Site URL for canonical/sitemap: `https://azbraincare.com`.
- Clinic facts come only from `src/data/site.ts` (no phone/email/address literals in pages): phone `(602) 892-4403` / `tel:+16028924403`; fax `(602) 847-2586`; email `admin@azbraincare.com`; address `2400 N Central Ave, Suite 204, Phoenix, AZ 85004`; hours `Monday – Friday, 9:00 AM – 5:00 PM`; parking "1-hour visitor" spaces on the ground floor of the parking garage; arrive 15–20 minutes early with photo ID and insurance card.
- Clinician display name `Kavitha Perumparaichallai, PhD, ABPP-CN`; full directory name `Ramaswamy Kavitha Perumparaichallai, PhD`. NPI 1851689376; Arizona license #4203.
- Forbidden strings anywhere in `dist/` (case-insensitive): `world-class`, `cutting-edge`, `state-of-the-art`, `our psychologists`, `more than 10 years`, `distinguished speaker`, `specializing in epilepsy`, `lorem`, `TODO`, `HIMS Neuropsychologist`.
- No `<form>`, no third-party `<script>` or `<iframe>` in initial HTML (Google Maps only as a link/static image; fonts self-hosted).
- Owner-unconfirmed policy statements (fees, turnaround, retainer, FAAR status, testimony availability, telehealth, FAA evaluation list, referral form) use neutral wording and are each listed in `docs/content-confirmation.md`.
- Motion: opacity/translate only, ≤ 600ms, none under `prefers-reduced-motion: reduce`. No canvas, no particle effects, no gradient blobs, no glow.
- Text contrast ≥ 4.5:1 (≥ 3:1 for ≥ 24px text). Keyboard operable. Visible focus.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (orchestrator) — subagents use the same trailer.

## Review Focus
1. **Mobile menu at 390px with keyboard/screen reader** — opens, traps nothing, closes on Escape and link click, `aria-expanded` updates. Test in Task 1 `a11y.spec.mjs`.
2. **A visitor tapping phone/email on any page** — every page has a working `tel:+16028924403` link and a `mailto:` with the privacy note next to it. Test in Task 1 `site.test.mjs` (`every page has tel link`).
3. **Old GoDaddy URLs** (`/services`, `/clinical-neuropsychology`, `/contact-us`) — 301 to new pages. Test in Task 5 (`_redirects` content).
4. **Reduced-motion / no-JS visitors** — all content visible without JS (reveal classes must not hide content when JS is off). Test in Task 1 `a11y.spec.mjs` with `javaScriptEnabled: false`.
5. **Unverified claim leaking** — forbidden-strings test over all pages (Task 1), plus checklist file existence (Task 4).

---

### Task 1: Foundation — Astro scaffold, design system, layout, test harness, Home page

**Files:**
- Create: `package.json`, `astro.config.mjs`, `tsconfig.json`, `.gitignore` (append `dist/`, `.astro/`, `test-results/`), `src/data/site.ts`, `src/styles/tokens.css`, `src/styles/global.css`, `src/layouts/BaseLayout.astro`, `src/components/{Header,Footer,PageHero,Section,CtaBand,PrivacyNote,AudienceDoors,ProcessSteps,CredentialStrip}.astro`, `src/scripts/ui.ts`, `src/pages/index.astro`, `public/` (move `images/*` to `public/images/`, `logo-icon.png` → also generate `public/favicon.svg` or 32/180px PNGs), `tests/site.test.mjs`, `tests/a11y.spec.mjs`, `playwright.config.mjs`
- Remove (from working tree; preserved in tag): root `index.html`, `css/`, `js/`

**Interfaces (Produces):**
- `src/data/site.ts`: `export const site = { name, url, phone: {display, href}, fax: {display}, email, address: {street, suite, city, region, postal, mapsUrl, directionsUrl}, hours, parking, arrival, clinician: {displayName, directoryName, credentials, npi, license, portrait} } as const` and `export const nav: {label:string; href:string}[]` = Evaluations `/evaluations/`, Treatment `/treatment/`, Forensic `/forensic/`, FAA `/faa/`, About `/about/`, Contact `/contact/`; `export const audiences` (4 items: Patients & Families `/patients/`, Physicians `/physicians/`, Attorneys `/forensic/`, Pilots & ATC `/faa/`).
- `BaseLayout.astro` props: `{ title: string; description: string; path: string; noindex?: boolean; jsonLd?: object }` → renders `<title>{title} | AZ BrainCare</title>` (home: `AZ BrainCare | Board-Certified Neuropsychology in Phoenix`), meta description, canonical `site.url + path`, OG tags, skip link, Header, `<main id="main">`, Footer.
- `PageHero.astro` props `{ eyebrow?: string; title: string; lede: string; actions?: boolean }`.
- `Section.astro` props `{ id?: string; tone?: 'paper'|'stone'|'ink'; width?: 'narrow'|'wide' }` with default slot.
- `CtaBand.astro` props `{ heading: string; body: string; mode?: 'patient'|'referral'|'legal'|'faa' }` — always renders call + email + `PrivacyNote`; `referral` adds fax.
- `PrivacyNote.astro` — renders the exact text: "Please don't include medical, legal, or FAA case details by email. We'll arrange a secure way to share records."
- `ui.ts` — mobile menu toggle (`[data-menu-toggle]`, `[data-menu]`), Escape closes, header `data-scrolled` attribute; reveal: adds `.js` to `<html>`, IntersectionObserver adds `.is-visible` to `[data-reveal]`; CSS hides `[data-reveal]` only under `.js` and not under reduced motion.
- `npm test` = `astro build && node --test tests/site.test.mjs && playwright test`.

- [ ] **Step 1: Scaffold** — `npm create astro@latest` equivalent by hand (minimal, no template content); install `astro@^7`, `@astrojs/sitemap`, `@fontsource-variable/newsreader` (or chosen serif), `@fontsource-variable/inter` (or chosen sans); dev deps `@playwright/test`, `@axe-core/playwright`. `astro.config.mjs`: `site: 'https://azbraincare.com'`, `trailingSlash: 'always'`, `build.format: 'directory'`, sitemap integration.
- [ ] **Step 2: Write failing `tests/site.test.mjs`** (node:test, reads every `dist/**/index.html`):
  - `every page has exactly one <h1>`
  - `titles and meta descriptions are unique and non-empty; description length 70–170`
  - `every page has canonical starting https://azbraincare.com/`
  - `every page has tel link` — contains `href="tel:+16028924403"`
  - `no forbidden strings` — the Global Constraints list
  - `no <form>, no external <script src>, no <iframe>`
  - `all internal links resolve` to a file in `dist/`
  - `all <img> have alt attribute and width/height`
- [ ] **Step 3: Write failing `tests/a11y.spec.mjs`** (Playwright, `webServer: astro preview` on port 4321, `channel: 'chrome'`, viewports 390×844 and 1440×900), iterating pages from `dist/sitemap-0.xml` or a fixed list:
  - `axe has no serious/critical violations` per page
  - `mobile menu opens, toggles aria-expanded, closes on Escape` at 390px
  - `content visible with JS disabled` — first `[data-reveal]` on home has computed opacity `1`
  - `no horizontal overflow at 390px` — `document.documentElement.scrollWidth <= 390`
- [ ] **Step 4: Run** `npm test` — Expected: FAIL (no pages).
- [ ] **Step 5: Implement design system** in `tokens.css` per spec §5 (palette built around the logo teal, warm paper, deep ink; fluid type scale with `clamp()`; spacing scale; 1px rules; radii ≤ 6px). Use the `frontend-design:frontend-design` skill for direction. The result must look like a bespoke editorial clinic site, not a template.
- [ ] **Step 6: Implement layout + components + Home** per spec §4 "Homepage hierarchy". Copy rules per spec §6. Portrait `dr-kavitha.jpeg` via `astro:assets` `<Image>`.
- [ ] **Step 7: Run** `npm test` — Expected: PASS. Also take screenshots of Home at 390 and 1440 (`node` + Playwright, saved to `test-results/`) and look at them; fix anything that looks generic, cramped, or misaligned.
- [ ] **Step 8: Commit** `feat: Astro foundation, design system, and homepage`.

### Task 2: Evaluations and Treatment pages

**Files:** Create `src/pages/evaluations/index.astro`, `src/pages/treatment/index.astro`.
**Interfaces:** Consumes Task 1 components; `ProcessSteps` reused.

- [ ] **Step 1:** Add to `site.test.mjs`: `evaluations page covers four referral questions` (contains "Traumatic Brain Injury", "Memory and Aging", "Learning and Development", "Changes in Personality and Behavior"); `treatment page has anchors #psychotherapy #neurorehabilitation #memory-clinic`. Run → FAIL.
- [ ] **Step 2:** Build pages. Evaluations: what it is, who it's for (adolescents 14+, adults, seniors), conditions, the four referral questions, process (4–6 hours typical; brief screening to multi-session), preparing for your visit, report & feedback, school vs. neuropsychological evaluation. Treatment: psychotherapy, neurorehabilitation (keep the Harley et al., 1992 definition attribution if quoted), memory rehabilitation clinic. Source text: live site text in spec and current `git show main:index.html`; rewrite for clarity, keep clinical meaning.
- [ ] **Step 3:** `npm test` → PASS; screenshot both pages at 390/1440 and review.
- [ ] **Step 4: Commit** `feat: evaluations and treatment pages`.

### Task 3: Audience pages — Patients & Families, Physicians

**Files:** Create `src/pages/patients/index.astro`, `src/pages/physicians/index.astro`.

- [ ] **Step 1:** Tests: `patients page states arrival 15–20 minutes and photo ID`; `physicians page shows fax (602) 847-2586 and referral contents list`. Run → FAIL.
- [ ] **Step 2:** Build. Patients: first visit, what to bring, parking, insurance wording ("We work with many insurance plans; please call to verify your coverage."), bringing a family member, FAQ (`<details>`), emergency notice (911 / 988). Physicians: when to refer (conditions, pre/post treatment baselines), how to refer by fax (name, DOB, contact number, reason for referral, relevant records, insurance information), what you receive (written report; feedback to patient; report shared with referring provider with patient permission), turnaround neutral wording.
- [ ] **Step 3:** `npm test` → PASS; screenshots reviewed.
- [ ] **Step 4: Commit** `feat: patient and physician pages`.

### Task 4: Forensic and FAA pages

**Files:** Create `src/pages/forensic/index.astro`, `src/pages/faa/index.astro`, `docs/content-confirmation.md`.

- [ ] **Step 1:** Tests: `faa page states in-person and self-pay and CogScreen-AE`; `faa page does not claim FAAR listing` (no "FAAR Neuropsychologist" in first-person claims — assert absence of "we are FAA Recognized" / "FAAR-listed"); `forensic page mentions independence and records review`; `content-confirmation.md exists and lists ≥ 8 items`. Run → FAIL.
- [ ] **Step 2:** Build FAA page per spec §6 and FAA AME Guide facts: who may be referred (pilots, applicants, ATC), evaluation types (list from spec §10.1), what to bring (FAA authorization/request letter, FAA medical file/records, academic records when requested), steps, in-person requirement, evaluator independent of treatment, CogScreen-AE when required, self-pay, coordination with the AME/HIMS AME, confidentiality statement (neutral). A short "For AMEs" panel. Build Forensic page: scope (civil personal injury/TBI, competency/capacity questions as neutral examples flagged in checklist), independence and objectivity, retention via phone/email, records typically reviewed, deliverables (report; deposition/trial testimony — neutral "availability on request"), test security & raw data released only to qualified professionals per professional guidelines, CV on request.
- [ ] **Step 3:** Write `docs/content-confirmation.md`: each owner-unconfirmed statement, where it appears, current neutral wording, question for Dr. Perumparaichallai.
- [ ] **Step 4:** `npm test` → PASS; screenshots reviewed.
- [ ] **Step 5: Commit** `feat: forensic and FAA pages with owner confirmation checklist`.

### Task 5: About, Contact, Privacy, 404, SEO and hosting config

**Files:** Create `src/pages/about/index.astro`, `src/pages/contact/index.astro`, `src/pages/privacy/index.astro`, `src/pages/404.astro`, `public/robots.txt`, `public/_redirects`, `public/_headers`; add JSON-LD to Home/About/Contact.

- [ ] **Step 1:** Tests: `_redirects maps /services, /clinical-neuropsychology, /contact-us with 301`; `_headers sets Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options nosniff, Referrer-Policy, Permissions-Policy, frame-ancestors 'none'`; `about lists five publications` (the five titles from spec §6); `contact page has no iframe and links to Google Maps directions`; `home JSON-LD parses and @type includes MedicalClinic`; `privacy page links Notice of Privacy Practices placeholder and is listed in content-confirmation`. Run → FAIL.
- [ ] **Step 2:** Build pages. About: portrait, bio per spec §6 wording rules, credentials block (ABPP-CN; AZ license #4203; NPI; training at Barrow; memberships), publications (5, with journal/year, PubMed links), research interests. Contact: all facts, hours, parking, map link (static, no iframe), directions video (compressed with `ffmpeg` if available to ≤ 600KB, `poster`, muted, `playsinline`, no autoplay under reduced motion), privacy note, emergency notice. Privacy: website privacy policy (no tracking cookies, no forms, server logs by host, email not secure for PHI) + NPP placeholder section clearly marked for the clinic to supply. 404 with nav back.
- [ ] **Step 3:** `npm test` → PASS.
- [ ] **Step 4: Commit** `feat: about, contact, privacy, SEO and hosting config`.

### Task 6: Quality pass — Lighthouse, independent review, iteration

- [ ] **Step 1:** Run Lighthouse (mobile) on every page against `astro preview`: `npx lighthouse <url> --preset=perf --chrome-flags="--headless" --output=json` (and default categories). Expected: ≥ 95 performance, 100 accessibility, ≥ 95 best practices, 100 SEO. Fix regressions.
- [ ] **Step 2:** Independent review by a fresh agent (most capable model): screenshots of all pages at 390/768/1440, spec, and checklist; reports weaknesses ranked by severity across visual design, content accuracy, UX, accessibility.
- [ ] **Step 3:** Fix high/medium findings; rerun `npm test` and Lighthouse; repeat review until no high-severity findings.
- [ ] **Step 4: Commit** `polish: review fixes`.
