// JSON-LD for search engines. Verified facts only (design spec §6): nothing
// here that is not also stated, and sourced, on the pages themselves.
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
  faxNumber: site.fax.display,
  email: site.email,
  image: site.url + site.ogImage.path,
  logo: site.url + site.logoPath,
  // schema.org has no neuropsychology value; Neurologic is the closest member
  // of its MedicalSpecialty list.
  medicalSpecialty: 'https://schema.org/Neurologic',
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
