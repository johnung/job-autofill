import { describe, expect, it } from 'vitest';
import { matchField, valueFor } from '../../src/match/matcher';
import { FAKE_PROFILE, field } from '../helpers';

const match = (overrides: Parameters<typeof field>[0]) => matchField(field(overrides), FAKE_PROFILE);
const keyFor = (label: string) => {
  const m = match({ label });
  return m.kind === 'profile' ? m.key : m.kind;
};

describe('matchField: your own details', () => {
  it.each([
    ['First Name', 'firstName'],
    ['Legal first name', 'firstName'],
    ['Last Name', 'lastName'],
    ['Surname', 'lastName'],
    ['Full name', 'fullName'],
    ['Name', 'fullName'],
    ['Preferred name', 'preferredName'],
    ["What's the name you'd prefer us to use throughout the interview process?", 'preferredName'],
    ['Email', 'email'],
    ['Email address', 'email'],
    ['E-mail', 'email'],
    ['Phone', 'phone'],
    ['Mobile phone number', 'phone'],
    ['City', 'city'],
    ['LinkedIn Profile', 'linkedin'],
    ['LinkedIn URL', 'linkedin'],
    ['GitHub', 'github'],
    ['Website', 'portfolio'],
    ['Portfolio URL', 'portfolio'],
  ])('%j -> %s', (label, key) => {
    expect(keyFor(label)).toBe(key);
  });
});

describe('matchField: names that are not yours', () => {
  it.each([
    'Company name',
    'Current company name',
    'School name',
    'Name of school',
    'University name',
    'Reference name',
    'Name of reference',
    "Referrer's name",
    'Name of the person who referred you',
    'Who referred you? (name)',
    'Hiring manager name',
    'Emergency contact name',
    "Referrer's email",
    'Reference phone number',
    'Company website',
    "Your manager's LinkedIn",
  ])('%j is not matched', (label) => {
    expect(keyFor(label)).toBe('none');
  });

  it('ignores a name-like id when the label is about someone else', () => {
    expect(match({ label: 'Company name', id: 'name', autocomplete: 'name' })).toEqual({ kind: 'none' });
    expect(match({ label: 'Reference first name', id: 'first_name' })).toEqual({ kind: 'none' });
  });
});

describe('matchField: uncertain cases are skipped', () => {
  it.each(['Location', 'Address or email', 'Your name and email', 'Social media', 'Contact'])(
    '%j is not matched',
    (label) => {
      expect(keyFor(label)).toBe('none');
    },
  );

  it('reports a field matching two different things as ambiguous', () => {
    // Label says first name, the standard autocomplete token says email.
    const m = match({ label: 'First name', autocomplete: 'email' });
    expect(m).toEqual({ kind: 'ambiguous', candidates: ['first name', 'email'] });
  });

  it('reports two saved answers for the same question as ambiguous', () => {
    const profile = {
      ...FAKE_PROFILE,
      answers: [
        { question: 'Notice period?', answer: 'A' },
        { question: 'Notice  period', answer: 'B' },
      ],
    };
    expect(matchField(field({ label: 'Notice period' }), profile).kind).toBe('ambiguous');
  });
});

describe('matchField: other signals and saved answers', () => {
  it('uses standard autocomplete tokens and ids when the label is unusual', () => {
    expect(match({ label: 'Given', autocomplete: 'section-a given-name' })).toEqual({ kind: 'profile', key: 'firstName' });
    expect(match({ label: 'Mail', id: 'email' })).toEqual({ kind: 'profile', key: 'email' });
  });

  it('matches a saved answer only on the same question, ignoring case and punctuation', () => {
    expect(match({ label: 'WHY do you want to work here' })).toEqual({ kind: 'answer', index: 0 });
    expect(match({ label: 'Why do you want to work for us?' })).toEqual({ kind: 'none' });
  });
});

describe('valueFor', () => {
  it('builds a full name from first and last', () => {
    expect(valueFor({ kind: 'profile', key: 'fullName' }, FAKE_PROFILE)).toBe('Fakefirst Fakelast');
    expect(valueFor({ kind: 'profile', key: 'fullName' }, { ...FAKE_PROFILE, lastName: '' })).toBe('');
  });

  it('reads links and saved answers', () => {
    expect(valueFor({ kind: 'profile', key: 'github' }, FAKE_PROFILE)).toBe(FAKE_PROFILE.links.github);
    expect(valueFor({ kind: 'answer', index: 1 }, FAKE_PROFILE)).toBe('Fake careers page');
  });
});
