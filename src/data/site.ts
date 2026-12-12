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
  // Youngest age seen. Checklist items 31 and 46 track this fact.
  minAge: 14,
  parking: 'Park in the “1-hour visitor” spaces on the ground floor of the parking garage.',
  // The same fact as the map's caption (LocationMap.astro), as a sentence.
  lightRail: 'The Encanto/Central light rail stop is about two blocks south of the office.',
  arrival: 'Please arrive 15–20 minutes early with a photo ID and your insurance card.',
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

// Clinicians and trainees who work with Dr. Perumparaichallai. Add a person only
// after the clinic has confirmed their name, role and credentials in writing
// (owner checklist item 87). While this list is empty, the About page shows no
// team section at all.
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
export const team: TeamMember[] = [];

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
    blurb: 'What an evaluation involves, how to prepare, and what to bring to your first visit.',
    linkLabel: 'Information for patients',
  },
  {
    label: 'Physicians',
    href: '/physicians/',
    blurb: 'When a neuropsychological referral helps, how to send one, and what you receive back.',
    linkLabel: 'Information for physicians',
  },
  {
    label: 'Attorneys',
    href: '/forensic/',
    blurb: 'Independent forensic neuropsychological evaluation and records review for legal matters.',
    linkLabel: 'Information for attorneys',
  },
  {
    label: 'Pilots & ATC',
    href: '/faa/',
    blurb: 'FAA-required psychological and neuropsychological evaluations, conducted in person.',
    linkLabel: 'Information for pilots and controllers',
  },
];
