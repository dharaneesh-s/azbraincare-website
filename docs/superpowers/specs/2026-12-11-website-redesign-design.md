# AZ BrainCare website redesign — design

Status: draft for owner approval · Branch: `redesign` · Backup of current site: tag `backup/pre-redesign-2026-12-11` (main) + live GoDaddy site untouched.

## 1. Intent

Replace the patient-only GoDaddy site (and the single-page static rebuild on `main`) with a multi-page site that reads as a premium, specialist neuropsychology practice. It must serve four audiences **with equal weight** (owner decision): patients & families, referring physicians, attorneys (forensic), and pilots/air-traffic controllers (FAA). Success = each audience finds "is this the right clinician for me, what happens, what does it cost/require, how do I start" within two clicks, and the site looks bespoke rather than templated or AI-generated.

### Goals
- Clear audience routing from the homepage; a dedicated page per audience.
- Credibility built on **verified** facts only (see §6).
- More inquiries via calm, consistent calls to action (call · email · referral fax) — not a sales funnel.
- Accessible (WCAG 2.2 AA), fast (Lighthouse ≥ 95 performance/accessibility/SEO/best-practices on mobile), secure headers, privacy-safe contact handling.

### Non-goals (this phase)
- Online booking/scheduling, patient portal integration, live chat, AI receptionist embedding.
- Production DNS cutover (separate, owner-approved step).
- Logo redesign (existing hand-and-brain mark is kept).
- Blog/CMS.

### Anti-goals (would be failure even if it "works")
- Generic "AI landing page" look: gradient blobs, glowing neural networks, particle canvases, emoji-like icon grids, stock "doctor smiling at tablet" photos, "world-class / cutting-edge" puffery.
- Publishing any credential, statistic, or service claim not verified or owner-confirmed.
- Collecting health, legal-case, or FAA details through a website form or analytics.
- Feeling commercial: countdowns, pop-ups, repeated aggressive CTAs.

## 2. Constraints
- Owner/clinician: Ramaswamy Kavitha Perumparaichallai, PhD, ABPP-CN (sole named clinician). Display name: "Kavitha Perumparaichallai, PhD, ABPP-CN"; full legal form appears in the About credentials block so it matches public directories.
- Facts: phone (602) 892-4403, fax (602) 847-2586, admin@azbraincare.com, 2400 N Central Ave, Suite 204, Phoenix AZ 85004, Mon–Fri 9–5. Parking: "1-hour visitor" spaces, ground floor of the garage. Arrive 15–20 min early with photo ID and insurance card (from clinic-approved receptionist script).
- EHR is TherapyNotes; no form or portal integration this phase.
- Must not touch production, DNS, or `main` until owner approval. GitHub Pages builds from `main` only, so work on `redesign` is not published anywhere.
- No PHI in analytics; no third-party trackers. Google Maps: click-to-load static map image linking to Google Maps (no iframe until user acts) to avoid sending visitor data on page load.

## 3. Approaches considered
| | Approach | Trade-off | |
|---|---|---|---|
| A | **Astro static site** (components, built-in image optimization, sitemap), deployed later to Cloudflare Pages or Netlify | Needs a Node build; staff can't self-edit | **Chosen** (builder's call; owner handed over the "how") |
| B | Hand-written multi-page HTML extending current rebuild | Header/footer/SEO duplicated across ~12 pages, manual image work | Rejected — drift and maintenance cost |
| C | CMS (WordPress / Webflow) | Ongoing cost, security upkeep or lock-in, harder to look bespoke; content changes rarely | Rejected |
| — | Stay on GoDaddy Website Builder | No control of design, headers, privacy | Ruled out |

## 4. Information architecture
```
/                         Home
/evaluations/             Neuropsychological Evaluation (what, who, conditions, process, preparing, report & feedback)
/treatment/               Psychotherapy · Neurorehabilitation · Memory Rehabilitation Clinic (anchored sections)
/patients/                For Patients & Families (first visit, what to bring, parking, FAQ, school vs neuropsych eval)
/physicians/              For Referring Physicians (when to refer, how to refer by fax, what you receive)
/forensic/                Forensic Neuropsychology — for attorneys (scope, independence, retention process, records, testimony, test-security policy)
/faa/                     FAA Evaluations — for pilots & ATC (evaluation types, what to send, steps, in-person, self-pay, AME coordination, confidentiality)
/about/                   Dr. Perumparaichallai (bio, credentials block, training, publications, memberships)
/contact/                 Contact (phone, fax, email, address, hours, map, directions video, privacy notice)
/privacy/                 Website Privacy Policy + link to Notice of Privacy Practices (NPP text supplied by clinic; placeholder page flags this)
/404
```
Redirects (configured on future host): `/services → /evaluations/`, `/clinical-neuropsychology → /evaluations/`, `/contact-us → /contact/`.

Primary nav: Evaluations · Treatment · Forensic · FAA · About · Contact, plus a persistent "Call (602) 892-4403" button (desktop) / call + menu (mobile). Audience pages for Patients and Physicians are reached from the homepage doors, footer, and an "I am a…" row in the nav dropdown/mobile menu.

### Homepage hierarchy
1. Hero: practice name, one-line positioning ("Board-certified clinical neuropsychology in Phoenix" — final wording by builder), ABPP-CN credential line, primary CTA call, secondary "Make a referral". Calm photographic or typographic hero; no animation beyond a gentle fade.
2. Four equal audience doors: Patients & Families · Physicians · Attorneys · Pilots & ATC — each with one sentence and a link.
3. Clinician introduction: portrait, 3–4 sentence bio, verified credentials strip (ABPP-CN, AZ license, Barrow-trained, peer-reviewed research).
4. What a neuropsychological evaluation answers (the four classic referral questions, condensed).
5. Process in four steps (history → testing → analysis → feedback).
6. Location & contact band with hours.

## 5. Visual identity
- Keep the logo (teal hand cradling grey brain). Build the palette around its teal rather than generic medical blue:
  - Ink (text/headings): deep blue-green near `#12302F`-family; Paper (background): warm off-white `#F7F5F0`-family; Stone neutrals for borders/secondary text; Accent: logo teal deepened for AA contrast on light backgrounds; a muted warm clay/sand tone used sparingly as a secondary accent (Phoenix desert reference). Exact values are the builder's call but must pass WCAG AA for text.
- Typography: a refined text serif for headings (e.g. Newsreader or Source Serif 4, optical sizes) + a humanist sans for body/UI (e.g. Inter or Public Sans); self-hosted, subset, `font-display: swap`. Replaces DM Serif Display (which reads decorative at large sizes).
- Layout: generous whitespace, 12-col grid, editorial rhythm (asymmetric two-column sections, pull quotes, numbered process), thin rules instead of heavy cards/shadows, restrained radii.
- Imagery: the existing clinician portrait (treated consistently), the directions video, and architectural/texture photography only if license-clean; otherwise typography-led. No stock clinical clichés, no brain illustrations other than the logo.
- Motion: subtle opacity/translate reveals only; all disabled under `prefers-reduced-motion`. Remove neural canvas and orbiting ring.

## 6. Content & factual accuracy rules
**Verified (may publish):** ABPP board certification in Clinical Neuropsychology (ABPP directory); NPI 1851689376, taxonomy Clinical Neuropsychologist; Arizona license #4203 (per NPI record); five PubMed publications (Front Neurol 2014; NeuroRehabilitation 2020 ×2; Front Neurol 2022; Brain Injury 2024).
**Clinic-stated, publish as currently worded on live site (owner-sourced):** internship and postdoctoral residency at Barrow Neurological Institute; faculty neuropsychologist at Barrow; memberships INS, AACN, APA; licensed in Arizona since 2011; 15 years of experience; adolescents 14+ through seniors.
**Remove/soften:** "more than 10 years" at Barrow → "faculty neuropsychologist at Barrow Neurological Institute's Center for Transitional Neuro-Rehabilitation" without a year count; "specializing in epilepsy" research claim → research in acquired brain injury and neurorehabilitation outcomes (epilepsy kept as a clinical condition evaluated, not a research claim); "Our psychologists" (plural) → "Dr. Perumparaichallai"; "distinguished speaker" → "has presented at national and international conferences".
**FAA content:** rewritten to current FAA terminology and rules (FAA AME Guide), avoiding claims of FAAR listing unless confirmed. Must state: in-person evaluations, evaluator is independent of treatment, bring FAA authorization letter and records, CogScreen-AE when required, self-pay (not insurance), coordination with the pilot's AME/HIMS AME.
**Forensic content:** no existing source text. Written in neutral, generic professional terms (independent evaluations, records review, report, deposition/trial testimony availability, test-security/raw-data policy per professional guidelines, retention via phone/email). Every forensic and FAA statement that implies a specific practice policy (fees, turnaround, retainer, FAAR status, testimony availability) is marked in a single **owner-confirmation checklist** (`docs/content-confirmation.md`) and rendered with neutral wording ("Contact our office for current fees and availability") until confirmed.
**Never published:** reviews/ratings (third-party rating currently low), insurance plan lists, prices.

## 7. Conversion & privacy
- CTAs: phone (tel:), email (mailto:), "Send a referral" (fax number + what to include), all consistent per audience. No website contact form this phase (avoids PHI through GoDaddy/third parties; keeps current rebuild's decision).
- Privacy notice beside every email CTA: "Please don't include medical, legal, or FAA case details by email; we'll arrange a secure way to share records."
- Pilot page: confidentiality statement scoped to what is true (evaluations are confidential and released only as authorized/required by the FAA process — wording owner-confirmed).
- Footer: Notice of Privacy Practices link, website privacy policy, emergency notice ("If this is a medical emergency, call 911"; 988 for crisis).

## 8. Technical
- Astro (latest stable), no client framework; vanilla JS only for mobile menu and reveal-on-scroll. Output fully static.
- SEO: unique titles/descriptions, canonical URLs, Open Graph, `sitemap.xml`, `robots.txt`, JSON-LD `MedicalClinic` + `Physician`-style `Person` with verified fields only.
- Accessibility: semantic landmarks, skip link, visible focus, AA contrast, keyboard-operable menu, captions/`aria` for video (muted, no audio content), reduced motion, 200% zoom without loss.
- Performance: optimized responsive images (AVIF/WebP), self-hosted subset fonts, compressed directions video with poster, no render-blocking third parties.
- Security headers via host config file prepared for later deploy (`_headers`): CSP, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors none.
- `noindex` meta on any preview deployment.

## 9. Quality process
Build → automated checks (Astro build, HTML validation, link check, axe accessibility, Lighthouse mobile) → independent design + content review by a fresh agent with screenshots at 390px / 768px / 1440px → iterate until no high-severity findings → owner review on a local preview (and optionally a private preview deploy) → owner approval before any production step.

## 10. Calls made after builder review (owner may override)
1. **FAA evaluation types:** publish the list already on the rebuild (neurocognitive incl. CogScreen-AE, SSRI/antidepressant, ADHD, substance use, HIV, psychological, follow-up) using current FAA protocol names, and put the list itself on the owner-confirmation checklist.
2. **Cost/insurance:** clinical services — "We work with many insurance plans; call to verify your coverage" (the clinic's approved receptionist script asks patients to bring an insurance card). FAA and forensic — self-pay/retained, fees on request. No prices or plan lists.
3. **Hosting:** the build outputs static files plus `_headers` and `_redirects` (Cloudflare Pages/Netlify format). Recommended host Cloudflare Pages; chosen at cutover approval. Nothing merges to `main` until then, so GitHub Pages is unaffected.
4. **Physician referrals:** "Fax the referral with patient name, date of birth, contact number, reason for referral, and relevant records/insurance information"; turnaround and any referral-form download on the checklist, neutral wording until confirmed.
5. **Telehealth:** not mentioned anywhere until confirmed (checklist item); FAA in-person requirement stated because it's an FAA rule.

## 11. Left to the builder
Exact copy wording within §6 rules, exact palette values and type pairing within §5, component breakdown, image treatment, illustration-free iconography choice (thin-line or none), file structure.
