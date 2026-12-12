const GUARD_NOTE = "\n\nNothing has changed yet. Press Apply on the card.";

const CLAIM_PATTERNS: readonly RegExp[] = [
  /\bi\s+repaired\b/i,
  /\bi\s+have\s+set\b/i,
  /\bi['\u2019]ve\s+set\b/i,
  /\bdone\./i,
  /\bis\s+now\s+repaired\b/i,
  /\bhas\s+been\s+fixed\b/i,
  /\bi['\u2019]ve\s+slowed\b/i,
  /\bi\s+have\s+slowed\b/i,
  /\bi\s+slowed\b/i,
  /\bi\s+injected\b/i,
  /\bi['\u2019]ve\s+injected\b/i,
  /\bis\s+now\s+running\s+at\b/i,
];

/** Append a reminder when a proposal exists and the reply claims a change happened. */
export function guardAnswer(text: string, hasProposal: boolean): string {
  if (!hasProposal) return text;
  return CLAIM_PATTERNS.some((re) => re.test(text))
    ? `${text}${GUARD_NOTE}`
    : text;
}
