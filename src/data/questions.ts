// The common referral questions, shown on the home page and on the
// Evaluations page. One wording, kept here so the two pages cannot drift.
// The practice does not do academic or learning disability evaluations, so
// there is no question about learning here (owner's decision, December 2026).
// `followUp` is the second half of a question; only Evaluations has room for it.
export const referralQuestions: { topic: string; question: string; followUp?: string }[] = [
  {
    topic: 'Traumatic brain injury',
    question: 'What are the lasting effects of the injury, and what treatment might help?',
  },
  {
    topic: 'Memory and aging',
    question: 'Is this normal age-related change, a disease, or something else?',
  },
  {
    topic: 'Changes in personality and behavior',
    question: 'Are these symptoms of a psychiatric condition, or do they point to a brain-related condition?',
  },
];
