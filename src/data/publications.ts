// Peer-reviewed publications, as indexed in PubMed. Titles, journals, years
// and PMIDs were checked against the PubMed records. Co-authors are left out
// on purpose (design spec §6): list only what has been verified.
export interface Publication {
  title: string;
  journal: string;
  year: number;
  pmid: string;
  firstAuthor: boolean;
}

export const publications: Publication[] = [
  {
    title: 'Components of self-awareness affecting caregiver burden: a long-term follow-up study',
    journal: 'Brain Injury',
    year: 2024,
    pmid: '38258808',
    firstAuthor: false,
  },
  {
    title: 'Long-term neurorehabilitation outcomes of pediatric vs. adult onset acquired brain injury',
    journal: 'Frontiers in Neurology',
    year: 2022,
    pmid: '36605786',
    firstAuthor: false,
  },
  {
    title: 'Community reintegration following holistic milieu-oriented neurorehabilitation up to 30 years post-discharge',
    journal: 'NeuroRehabilitation',
    year: 2020,
    pmid: '32083599',
    firstAuthor: true,
  },
  {
    title: 'Does self-awareness influence caregiver burden?',
    journal: 'NeuroRehabilitation',
    year: 2020,
    pmid: '32538884',
    firstAuthor: false,
  },
  {
    title: 'The relationship of neuropsychological variables to driving status following holistic neurorehabilitation',
    journal: 'Frontiers in Neurology',
    year: 2014,
    pmid: '24795693',
    firstAuthor: true,
  },
];

export const pubmedUrl = (pmid: string) => `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
