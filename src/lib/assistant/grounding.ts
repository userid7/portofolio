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

const NO_CARD_NOTE =
  "\n\nNo change card was made. Ask me to do it and I will make one.";

/** Claims of a proposal; only true when a card exists. */
const PROPOSAL_CLAIM =
  /\bi(?:\s+have|['\u2019]ve)?\s+(?:proposed|suggested|prepared|called|requested|queued|scheduled)\b|\bi\s+propose\b/i;

/** Append a reminder when the reply claims a change happened, or claims a proposal that has no card. */
export function guardAnswer(text: string, hasProposal: boolean): string {
  if (!hasProposal)
    return PROPOSAL_CLAIM.test(text) ? `${text}${NO_CARD_NOTE}` : text;
  return CLAIM_PATTERNS.some((re) => re.test(text))
    ? `${text}${GUARD_NOTE}`
    : text;
}
