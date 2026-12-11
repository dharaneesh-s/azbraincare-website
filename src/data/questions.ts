// The four common referral questions, shown on the home page and on the
// Evaluations page. One wording, kept here so the two pages cannot drift.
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
    topic: 'Learning and development',
    question: 'Is a developmental condition affecting learning?',
    followUp:
      'If so, how can the weaknesses be worked around, and what learning environment gives the best chance of success?',
  },
  {
    topic: 'Changes in personality and behavior',
    question: 'Are these symptoms of a psychiatric condition, or do they point to a brain-related condition?',
  },
];
