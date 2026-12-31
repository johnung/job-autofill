import { describe, expect, it } from 'vitest';
import { planFill } from '../../src/match/plan';
import { emptyProfile } from '../../src/profile/schema';
import { FAKE_PROFILE, field } from '../helpers';

const reasonFor = (overrides: Parameters<typeof field>[0], profile = FAKE_PROFILE) => {
  const plan = planFill([field(overrides)], profile);
  return plan.skips[0]?.reason ?? `filled from ${plan.fills[0]?.source}`;
};

describe('planFill', () => {
  it('fills a confident match with its value and source', () => {
    const plan = planFill([field({ ref: 'f7', label: 'Email' })], FAKE_PROFILE);
    expect(plan).toEqual({
      fills: [{ ref: 'f7', label: 'Email', value: FAKE_PROFILE.email, source: 'email' }],
      skips: [],
    });
  });

  it('never overwrites a field that already has text', () => {
    expect(reasonFor({ label: 'Email', hasText: true })).toBe('Already has text');
  });

  it('checks never-fill rules before anything else', () => {
    expect(reasonFor({ label: 'Email address', id: 'zip', hasText: true })).toBe('Never filled: ZIP or postal code');
  });

  it('leaves dropdowns and checkboxes to you', () => {
    expect(reasonFor({ label: 'City', kind: 'combobox' })).toBe('Dropdown: choose it yourself');
    expect(reasonFor({ label: 'Phone', kind: 'select' })).toBe('Dropdown: choose it yourself');
    expect(reasonFor({ label: 'Email', kind: 'checkbox' })).toBe('Checkbox or option: choose it yourself');
  });

  it('skips unlabelled fields even if the id looks familiar', () => {
    expect(reasonFor({ label: '', id: 'email' })).toBe('No label, so it is unclear what it asks');
  });

  it('skips when the profile has no value', () => {
    expect(reasonFor({ label: 'GitHub' }, emptyProfile())).toBe('Your profile has no GitHub');
  });

  it('skips a value that is too long instead of cutting it short', () => {
    expect(reasonFor({ label: 'Email', maxLength: 5 })).toBe('Your email is longer than this field allows');
  });

  it('puts a multi-line answer only into a textarea', () => {
    const label = 'Why do you want to work here?';
    expect(reasonFor({ label })).toBe('Your saved answer #1 has line breaks but this field is a single line');
    expect(reasonFor({ label, kind: 'textarea' })).toBe('filled from saved answer #1');
  });

  it('explains ambiguous matches', () => {
    expect(reasonFor({ label: 'First name', autocomplete: 'email' })).toBe('Uncertain: could be first name or email');
  });

  it('only carries values for the fields being filled', () => {
    const plan = planFill(
      [field({ ref: 'f0', label: 'Email' }), field({ ref: 'f1', label: 'Company name' })],
      FAKE_PROFILE,
    );
    expect(plan.skips[0]).toEqual({ ref: 'f1', label: 'Company name', reason: 'No matching profile field or saved answer' });
    expect(JSON.stringify(plan.skips)).not.toContain('Fake');
  });
});
