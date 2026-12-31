// Fields this extension must never fill, whatever the profile holds.
// Checked before any matching, so these rules always win.
//
// The rules are deliberately broad: a false alarm leaves a field for you to
// fill by hand, while a miss could put the wrong answer on a legal question.

import type { FieldInfo } from '../fields';
import { normalizeLabel } from './normalize';

interface Rule {
  reason: string;
  pattern: RegExp;
}

// Patterns run on normalized text: lower case, words separated by single spaces.
const RULES: Rule[] = [
  {
    reason: 'street address',
    pattern: /\b(address|street|address line|apt|apartment|suite)\b/,
  },
  {
    reason: 'ZIP or postal code',
    pattern: /\b(zip|zipcode|postal|postcode|post code)\b/,
  },
  {
    reason: 'work authorization',
    pattern:
      /\b(authori[sz]ed|authori[sz]ation|right to work|eligible to work|eligibility to work|legally (eligible|able|permitted)|work permit|visa|citizen|citizenship|immigration|green card)\b/,
  },
  {
    reason: 'sponsorship',
    pattern: /\bsponsor/,
  },
  {
    reason: 'self-identification',
    pattern:
      /\b(gender|sex|pronouns?|race|racial|ethnicity|ethnic|hispanic|latin[oax]|veteran|disability|disabled|sexual orientation|transgender|lgbtq?|self identif\w*|self describe)\b/,
  },
  {
    reason: 'legal attestation or signature',
    pattern:
      /\b(i (certify|attest|acknowledge|agree|confirm|consent|understand|declare)|certify|attest\w*|acknowledg\w*|consent|terms and conditions|terms of (use|service)|privacy (policy|notice)|signature|e sign\w*|initials|true and (complete|correct|accurate))\b/,
  },
  {
    reason: 'government ID or date of birth',
    pattern: /\b(social security|ssn|date of birth|birth date|birthdate|dob|passport|drivers licen[cs]e|national id)\b/,
  },
  {
    reason: 'CAPTCHA',
    pattern: /captcha/,
  },
];

// "Email address" is your email, not a street address: remove that phrase
// before the address rule looks at the text.
const EMAIL_ADDRESS = /\be ?mail address\b/g;

/** Returns why this field must not be filled, or null if it may be. */
export function neverFillReason(field: FieldInfo): string | null {
  if (field.section === 'self-identification') return 'self-identification section';
  if (field.kind === 'file') return 'file upload';
  if (field.kind === 'password') return 'password field';

  const text = [field.label, field.id, field.name].map(normalizeLabel).join(' | ').replace(EMAIL_ADDRESS, 'email');

  for (const rule of RULES) {
    if (rule.pattern.test(text)) return rule.reason;
  }
  return null;
}
