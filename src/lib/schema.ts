// JSON-LD for search engines. Nothing here that is not also stated on the
// pages themselves: verified facts, plus the memberships the clinic states
// (design spec §6), which the About page lists in the same words.
// URLs always name the production origin, like the canonical link.
import { site } from '../data/site';

const { address, clinician } = site;

export const clinicSchema = {
  '@context': 'https://schema.org',
  '@type': 'MedicalClinic',
  '@id': `${site.url}/#clinic`,
  name: site.name,
  url: `${site.url}/`,
  telephone: site.phone.href.replace('tel:', ''),
  faxNumber: site.fax.e164,
  email: site.email,
  image: site.url + site.ogImage.path,
  logo: site.url + site.logoPath,
  // No medicalSpecialty: schema.org's list has no neuropsychology value, and
  // the nearest member (Neurologic) would present a psychologist as a neurologist.
  address: {
    '@type': 'PostalAddress',
    streetAddress: `${address.street}, ${address.suite}`,
    addressLocality: address.city,
    addressRegion: address.region,
    postalCode: address.postal,
    addressCountry: 'US',
  },
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    opens: '09:00',
    closes: '17:00',
  },
};

export const personSchema = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  '@id': `${site.url}/about/#clinician`,
  name: clinician.name,
  honorificSuffix: clinician.postnominals,
  jobTitle: clinician.jobTitle,
  url: `${site.url}/about/`,
  worksFor: {
    '@type': 'MedicalClinic',
    '@id': `${site.url}/#clinic`,
    name: site.name,
    url: `${site.url}/`,
  },
  memberOf: clinician.memberships.map((name) => ({ '@type': 'Organization', name })),
  identifier: {
    '@type': 'PropertyValue',
    propertyID: 'NPI',
    value: clinician.npi,
  },
};
