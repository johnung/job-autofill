/**
 * Turn a label, id or name into plain lower-case words so they can be compared:
 *   "E-mail Address*"   -> "e mail address"
 *   "What's your name?" -> "whats your name"
 *   "first_name"        -> "first name"
 * Apostrophes are dropped (so "referrer's" -> "referrers"); every other
 * non-letter/digit becomes a space.
 */
export function normalizeLabel(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // accents: "é" -> "e"
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
