// The profile's shape, and the one function that decides whether some
// unknown data (an imported file, a stored value) is a valid profile.
//
// Error messages name fields, never values, so they are safe to show.

export const PROFILE_VERSION = 1;

/** Single-line text fields, in the order the options page shows them. */
export const TEXT_FIELDS = ['firstName', 'lastName', 'preferredName', 'email', 'phone', 'city'] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

export const LINK_KEYS = ['linkedin', 'github', 'portfolio'] as const;
export type LinkKey = (typeof LINK_KEYS)[number];

export interface SavedAnswer {
  question: string;
  answer: string;
}

export type Profile = { version: typeof PROFILE_VERSION } & Record<TextField, string> & {
    links: Record<LinkKey, string>;
    answers: SavedAnswer[];
  };

export type ParseResult = { ok: true; profile: Profile } | { ok: false; errors: string[] };

export const LIMITS = {
  textField: 200,
  question: 300,
  answer: 5000,
  answers: 100,
} as const;

export function emptyProfile(): Profile {
  return {
    version: PROFILE_VERSION,
    firstName: '',
    lastName: '',
    preferredName: '',
    email: '',
    phone: '',
    city: '',
    links: { linkedin: '', github: '', portfolio: '' },
    answers: [],
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Key names come from the file, so shorten them before putting them in a message. */
function keyName(key: string): string {
  return JSON.stringify(key.length > 40 ? `${key.slice(0, 40)}…` : key);
}

function unknownKeys(obj: Record<string, unknown>, allowed: readonly string[], where: string): string[] {
  return Object.keys(obj)
    .filter((k) => !allowed.includes(k))
    .map((k) => `${where}: unknown field ${keyName(k)}`);
}

/** A missing field becomes ''. Anything else must be a string within the limit. */
function readString(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  max: number,
  errors: string[],
): string {
  const v = obj[key];
  if (v === undefined) return '';
  if (typeof v !== 'string') {
    errors.push(`${label} must be text`);
    return '';
  }
  const s = v.trim();
  if (s.length > max) errors.push(`${label} is longer than ${max} characters`);
  return s;
}

function isHttpsUrl(s: string): boolean {
  try {
    return new URL(s).protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseProfile(input: unknown): ParseResult {
  if (!isPlainObject(input)) return { ok: false, errors: ['The file must contain a JSON object'] };

  const errors: string[] = [];
  const profile = emptyProfile();

  if (input.version !== PROFILE_VERSION) errors.push(`version must be ${PROFILE_VERSION}`);
  errors.push(...unknownKeys(input, ['version', ...TEXT_FIELDS, 'links', 'answers'], 'profile'));

  for (const field of TEXT_FIELDS) {
    profile[field] = readString(input, field, field, LIMITS.textField, errors);
  }
  if (profile.email !== '' && !EMAIL.test(profile.email)) errors.push('email does not look like an email address');

  if (input.links !== undefined) {
    if (!isPlainObject(input.links)) {
      errors.push('links must be an object');
    } else {
      errors.push(...unknownKeys(input.links, LINK_KEYS, 'links'));
      for (const key of LINK_KEYS) {
        const url = readString(input.links, key, `links.${key}`, LIMITS.textField, errors);
        // https only: rules out javascript: and data: URLs being typed into a page.
        if (url !== '' && !isHttpsUrl(url)) errors.push(`links.${key} must be a full https:// URL`);
        profile.links[key] = url;
      }
    }
  }

  if (input.answers !== undefined) {
    if (!Array.isArray(input.answers)) {
      errors.push('answers must be a list');
    } else if (input.answers.length > LIMITS.answers) {
      errors.push(`answers can have at most ${LIMITS.answers} entries`);
    } else {
      input.answers.forEach((entry: unknown, i) => {
        const label = `answers[${i}]`;
        if (!isPlainObject(entry)) {
          errors.push(`${label} must be an object`);
          return;
        }
        errors.push(...unknownKeys(entry, ['question', 'answer'], label));
        const question = readString(entry, 'question', `${label}.question`, LIMITS.question, errors);
        const answer = readString(entry, 'answer', `${label}.answer`, LIMITS.answer, errors);
        if (question === '' || answer === '') errors.push(`${label} needs both a question and an answer`);
        profile.answers.push({ question, answer });
      });
    }
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, profile };
}
