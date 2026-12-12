// Single source of truth for clinic facts. Pages and components read from
// here; no phone, email or address literals belong anywhere else.
import portrait from '../assets/dr-kavitha.jpeg';

// The address alone, not the practice name: Google Maps then opens a plain
// address pin rather than the business listing, so the site sends visitors to
// directions and not to third-party ratings (owner's decision, December 2026).
// Checked in Google Maps: this resolves to 2400 N Central Ave #204, 85004.
const mapsQuery = encodeURIComponent('2400 N Central Ave, Suite 204, Phoenix, AZ 85004');

export const site = {
  name: 'AZ BrainCare',
  url: 'https://azbraincare.com',
  phone: { display: '(602) 892-4403', href: 'tel:+16028924403' },
  fax: { display: '(602) 847-2586', e164: '+16028472586' },
  email: 'admin@azbraincare.com',
  address: {
    street: '2400 N Central Ave',
    suite: 'Suite 204',
    city: 'Phoenix',
    region: 'AZ',
    postal: '85004',
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`,
    directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`,
  },
  hours: 'Monday – Friday, 9:00 AM – 5:00 PM',
  // The same hours as they read inside a sentence.
  hoursProse: 'Monday to Friday, 9:00 AM to 5:00 PM',
  // Youngest age seen: ADHD evaluations are for ages 13 and older (the
  // doctor's overview, December 2026). Checklist items 31, 46 and 123.
  minAge: 13,
  parking: 'Park in the “1-hour visitor” spaces on the ground floor of the parking garage.',
  // The same fact as the map's caption (LocationMap.astro), as a sentence.
  lightRail: 'The Encanto/Central light rail stop is about two blocks south of the office.',
  arrival: 'Please arrive 15–20 minutes early with a photo ID and your insurance card.',
  // How long an evaluation takes, from the doctor's overview. One wording,
  // used wherever the length is given (checklist item 122).
  duration: 'three to six hours',
  // The office answers every call and message itself (the doctor's overview).
  replyTime: 'up to 2 business days',
  clinician: {
    displayName: 'Kavitha Perumparaichallai, PhD, ABPP-CN',
    name: 'Kavitha Perumparaichallai',
    postnominals: 'PhD, ABPP-CN',
    shortName: 'Dr. Perumparaichallai',
    directoryName: 'Ramaswamy Kavitha Perumparaichallai, PhD',
    credentials: 'Board certified in clinical neuropsychology, American Board of Professional Psychology',
    npi: '1851689376',
    license: 'Arizona license #4203',
    // The number by itself, for "search for license 4203" beside the link
    // to the board, whose website has no address for a single licensee.
    licenseNumber: '4203',
    licensedSince: '2011',
    jobTitle: 'Clinical Neuropsychologist',
    // Public directory entry for the board certification.
    abppUrl: 'https://abpp.org/directory/entry/244001',
    // Public lookups for the license and the National Provider Identifier.
    licenseBoard: 'Arizona Board of Psychologist Examiners',
    licenseVerifyUrl: 'https://psychboard.az.gov',
    npiUrl: 'https://npiregistry.cms.hhs.gov/provider-view/1851689376',
    memberships: [
      'International Neuropsychological Society',
      'American Academy of Clinical Neuropsychology',
      'American Psychological Association',
    ],
    portrait,
  },
  // Static files in public/. og-image.png is drawn by scripts/og-image.mjs.
  ogImage: {
    path: '/og-image.png',
    width: 1200,
    height: 630,
    alt: 'AZ BrainCare: board-certified clinical neuropsychology in Phoenix',
  },
  logoPath: '/apple-touch-icon.png',
} as const;

// Scheduling a clinical evaluation, from the doctor's overview (December 2026).
// `wait` goes out of date: keep it current (owner checklist item 132). It is the only
// place the wait is written; the patients, physicians and contact pages read it.
export const scheduling = {
  wait: '4–5 months',
  // How long the office takes to check insurance and read the records once a
  // referral arrives.
  review: 'about one week',
  referralFrom: 'a primary care provider, a neurologist or another medical professional',
  // What a referral must include. The physicians page lists exactly these.
  referralContents: [
    'Reason for referral',
    'Medical records that support the referral',
    'Demographic information',
    'Insurance information',
  ],
} as const;

// Plans accepted, as the doctor's overview lists them (December 2026). The
// patients and evaluations pages show this list (owner checklist item 134).
export const insurancePlans: { name: string; note?: string }[] = [
  { name: 'Aetna', note: 'all plans except EPO' },
  { name: 'Banner Medicare Advantage' },
  { name: 'Blue Cross Blue Shield', note: 'all plans except Medicare' },
  { name: 'Arizona Medicare Part B' },
  { name: 'Cigna / Healthspring' },
  { name: 'Oscar' },
  { name: 'UMR' },
  { name: 'UnitedHealthcare' },
];
export const privatePay = 'Private pay costs vary by evaluation. Ask the office.';

// Clinical evaluations offered, from the doctor's overview. Shown where the
// evaluations are listed, with `notOffered` beside them.
export const clinicalServices: string[] = [
  'Comprehensive evaluations for neurodegenerative and neurological conditions, such as Alzheimer’s disease, Parkinson’s disease, traumatic brain injury, stroke and anoxic brain injury',
  'Evaluations for memory disorders and cognitive decline',
  'Differential diagnosis of cognitive impairment',
  `ADHD evaluations, for ages ${site.minAge} and older`,
];
export const notOffered = 'The office does not do academic or learning disability evaluations.';

// What to bring to the visit: one list, used on the patients page, the
// evaluations page and the printed visit sheet.
export const whatToBring: { item: string; detail?: string }[] = [
  { item: 'Photo ID' },
  { item: 'Insurance card' },
  { item: 'A list of your medications', detail: 'The names and doses of everything you take now.' },
  { item: 'Glasses and hearing aids', detail: 'If you use them, you will need them for the tests.' },
  {
    item: 'A family member or friend, if the office asks',
    detail: 'Someone close to you can tell us what they have noticed.',
  },
];

// The people who work with Dr. Perumparaichallai. Each entry was named by the
// owner (December 2026); degrees, surnames and bios still to come are on the
// owner checklist (items 87 and 139 to 141). The About page lists them under
// her, as a secondary block; with no entries it shows no team section at all.
// `supervised: true` is for postdoctoral residents, interns and other trainees
// who are not independently licensed. Their entry then says they work under
// Dr. Perumparaichallai's supervision.
export type TeamMember = {
  name: string;
  credentials?: string; // e.g. 'PhD', 'PsyD', 'MA'
  role: string; // e.g. 'Postdoctoral resident in clinical neuropsychology'
  supervised?: boolean;
  bio?: string; // one or two sentences, confirmed by the clinic
};
export const team: TeamMember[] = [
  {
    name: 'Parker Garrison Krain',
    role: 'Postdoctoral fellow',
    supervised: true,
  },
  {
    name: 'Angela',
    role: 'Front office administrator, part time',
    bio: 'She runs the office. She is a graduate student in Applied Behavior Analysis and has an undergraduate degree in psychology.',
  },
];
// One line under the list. No names: the interns change from year to year.
export const teamNote = 'The practice also works with graduate interns.';

// hrefs here are site routes; render them with withBase() from src/lib/url.
// The header's main navigation. Forensic and FAA are not in it: the header
// already offers them as "Attorneys" and "Pilots & ATC" in the audience row,
// and one destination gets one link there.
export const nav: { label: string; href: string }[] = [
  { label: 'Evaluations', href: '/evaluations/' },
  { label: 'Treatment', href: '/treatment/' },
  { label: 'About', href: '/about/' },
  { label: 'Contact', href: '/contact/' },
];

// The footer's "Practice" list: every service by its own name.
export const practice: { label: string; href: string }[] = [
  { label: 'Evaluations', href: '/evaluations/' },
  { label: 'Treatment', href: '/treatment/' },
  { label: 'Forensic', href: '/forensic/' },
  { label: 'FAA', href: '/faa/' },
  { label: 'About', href: '/about/' },
  { label: 'Contact', href: '/contact/' },
];

export const audiences: { label: string; href: string; blurb: string; linkLabel: string }[] = [
  {
    label: 'Patients & Families',
    href: '/patients/',
    blurb: 'How to prepare, and what to bring to your first visit.',
    linkLabel: 'Information for patients',
  },
  {
    label: 'Physicians',
    href: '/physicians/',
    blurb: 'When a referral helps, how to send one, and what you receive back.',
    linkLabel: 'Information for physicians',
  },
  {
    label: 'Attorneys',
    href: '/forensic/',
    blurb: 'Independent forensic evaluation and records review for legal matters.',
    linkLabel: 'Information for attorneys',
  },
  {
    label: 'Pilots & ATC',
    href: '/faa/',
    blurb: 'FAA-required evaluations for pilots and controllers, conducted in person.',
    linkLabel: 'Information for pilots and controllers',
  },
];
