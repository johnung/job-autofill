// Decides which profile value, if any, belongs in a field.
//
// Rule of thumb: match exact, known phrasings, never "label contains name".
// A field matches only when exactly one profile value fits it. Zero matches
// or two-plus matches both mean "skip": an uncertain fill is worse than none.

import type { FieldInfo } from '../fields';
import type { Profile } from '../profile/schema';
import { normalizeLabel } from './normalize';

export type ProfileKey =
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'preferredName'
  | 'email'
  | 'phone'
  | 'city'
  | 'linkedin'
  | 'github'
  | 'portfolio';

export type MatchResult =
  | { kind: 'profile'; key: ProfileKey }
  | { kind: 'answer'; index: number }
  | { kind: 'none' }
  | { kind: 'ambiguous'; candidates: string[] };

/** Human-readable names, used in the popup's report. */
export const KEY_NAMES: Record<ProfileKey, string> = {
  firstName: 'first name',
  lastName: 'last name',
  fullName: 'full name',
  preferredName: 'preferred name',
  email: 'email',
  phone: 'phone',
  city: 'city',
  linkedin: 'LinkedIn',
  github: 'GitHub',
  portfolio: 'website',
};

interface Rule {
  key: ProfileKey;
  labels?: string[]; // exact normalized labels
  patterns?: RegExp[]; // for long question-style labels
  ids?: string[]; // exact normalized id or name attribute
  autocomplete?: string[]; // standard HTML autocomplete tokens
}

const RULES: Rule[] = [
  {
    key: 'firstName',
    labels: ['first name', 'given name', 'legal first name', 'first legal name'],
    ids: ['first name', 'firstname', 'fname', 'given name'],
    autocomplete: ['given-name'],
  },
  {
    key: 'lastName',
    labels: ['last name', 'family name', 'surname', 'legal last name', 'last legal name'],
    ids: ['last name', 'lastname', 'lname', 'family name', 'surname'],
    autocomplete: ['family-name'],
  },
  {
    key: 'fullName',
    labels: ['name', 'full name', 'your name', 'your full name', 'legal name', 'full legal name'],
    ids: ['full name', 'fullname'],
    autocomplete: ['name'],
  },
  {
    key: 'preferredName',
    labels: ['preferred name', 'preferred first name', 'nickname'],
    patterns: [/\bname (you|youd|you would) prefer\b/, /\bprefer to be called\b/, /\bpreferred (first )?name\b/],
  },
  {
    key: 'email',
    labels: ['email', 'email address', 'e mail', 'e mail address', 'your email', 'your email address'],
    ids: ['email', 'email address', 'emailaddress'],
    autocomplete: ['email'],
  },
  {
    key: 'phone',
    labels: [
      'phone',
      'phone number',
      'mobile',
      'mobile number',
      'mobile phone',
      'mobile phone number',
      'cell phone',
      'cell phone number',
      'telephone',
      'telephone number',
    ],
    ids: ['phone', 'phone number', 'phonenumber', 'mobile', 'telephone'],
    autocomplete: ['tel', 'tel-national'],
  },
  {
    key: 'city',
    labels: ['city', 'current city', 'city of residence', 'location city', 'your city'],
    ids: ['city'],
    autocomplete: ['address-level2'],
  },
  { key: 'linkedin', patterns: [/\blinkedin\b/] },
  { key: 'github', patterns: [/\bgithub\b/] },
  {
    key: 'portfolio',
    labels: [
      'website',
      'personal website',
      'website url',
      'personal website url',
      'portfolio',
      'portfolio url',
      'portfolio link',
      'portfolio website',
      'website portfolio',
      'personal site',
    ],
  },
];

/**
 * Labels about someone or something other than you. A field labelled like
 * this never gets your name, email, phone or links, whatever its id says.
 * This is what keeps "Company name" or "Referrer's email" safe.
 */
// The trailing s? covers plurals and possessives: normalizing turns
// "manager's" into "managers".
const OTHER_PARTY =
  /\b(company|companies|employer|school|university|universities|college|institution|reference|referee|referrer|referral|referred|refer|recruiter|manager|supervisor|emergency|spouse|parent|guardian|business|businesses|organization|organisation)s?\b/;

function ruleMatches(rule: Rule, label: string, ids: string[], autocomplete: string[]): boolean {
  if (rule.labels?.includes(label)) return true;
  if (rule.patterns?.some((p) => p.test(label))) return true;
  if (rule.ids && ids.some((id) => rule.ids!.includes(id))) return true;
  if (rule.autocomplete && autocomplete.some((t) => rule.autocomplete!.includes(t))) return true;
  return false;
}

export function matchField(field: FieldInfo, profile: Profile): MatchResult {
  const label = normalizeLabel(field.label);
  const ids = [field.id, field.name].map(normalizeLabel).filter(Boolean);
  const autocomplete = field.autocomplete.toLowerCase().split(/\s+/).filter(Boolean);

  const candidates: MatchResult[] = [];

  if (!OTHER_PARTY.test(label)) {
    for (const rule of RULES) {
      if (ruleMatches(rule, label, ids, autocomplete)) candidates.push({ kind: 'profile', key: rule.key });
    }
  }

  // Saved answers match only when the question text is the same.
  profile.answers.forEach((saved, index) => {
    if (normalizeLabel(saved.question) === label) candidates.push({ kind: 'answer', index });
  });

  if (candidates.length === 0) return { kind: 'none' };
  if (candidates.length === 1) return candidates[0]!;
  return { kind: 'ambiguous', candidates: candidates.map(describeMatch) };
}

export function describeMatch(m: MatchResult): string {
  if (m.kind === 'profile') return KEY_NAMES[m.key];
  if (m.kind === 'answer') return `saved answer #${m.index + 1}`;
  return m.kind;
}

/** The profile value for a match. '' means the profile has nothing for it. */
export function valueFor(m: MatchResult, profile: Profile): string {
  if (m.kind === 'answer') return profile.answers[m.index]?.answer ?? '';
  if (m.kind !== 'profile') return '';
  switch (m.key) {
    case 'fullName':
      return profile.firstName && profile.lastName ? `${profile.firstName} ${profile.lastName}` : '';
    case 'linkedin':
    case 'github':
    case 'portfolio':
      return profile.links[m.key];
    default:
      return profile[m.key];
  }
}
