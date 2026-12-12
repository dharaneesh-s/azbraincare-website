// Small numbers spelled out, so a sentence that counts a list ("the six
// items above") is derived from the list and cannot fall out of step with it.
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

// A soft hyphen in the site's longest words, for headings. It is invisible
// until the word is too long for its line (a narrow phone with "Larger text"
// on); the word then breaks there, with a hyphen, and not at a random letter.
export function soften(text: string): string {
  return text.replace(/neuro(?=psycholog|rehabilit)/gi, (match) => `${match}\u00AD`);
}

export function countWord(count: number, capital = false): string {
  const word = WORDS[count] ?? String(count);
  return capital ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}
