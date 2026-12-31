import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIMITS, emptyProfile, parseProfile } from '../../src/profile/schema';

const example = JSON.parse(readFileSync(new URL('../../profile.example.json', import.meta.url), 'utf8'));

const errorsFor = (input: unknown) => {
  const r = parseProfile(input);
  return r.ok ? [] : r.errors;
};

describe('parseProfile', () => {
  it('accepts profile.example.json, so the example stays in sync with the schema', () => {
    const r = parseProfile(example);
    expect(r.ok).toBe(true);
  });

  it('accepts an empty profile', () => {
    expect(parseProfile(emptyProfile())).toEqual({ ok: true, profile: emptyProfile() });
  });

  it('fills in missing fields and trims whitespace', () => {
    const r = parseProfile({ version: 1, firstName: '  Alex  ', links: { github: 'https://github.com/x ' } });
    expect(r.ok && r.profile.firstName).toBe('Alex');
    expect(r.ok && r.profile.lastName).toBe('');
    expect(r.ok && r.profile.links).toEqual({ linkedin: '', github: 'https://github.com/x', portfolio: '' });
    expect(r.ok && r.profile.answers).toEqual([]);
  });

  it('rejects things that are not a profile object', () => {
    for (const bad of [null, 'text', 42, []]) {
      expect(errorsFor(bad)).toEqual(['The file must contain a JSON object']);
    }
  });

  it('requires version 1', () => {
    expect(errorsFor({ ...emptyProfile(), version: 2 })).toContain('version must be 1');
    expect(errorsFor({ firstName: 'Alex' })).toContain('version must be 1');
  });

  it('rejects unknown fields, so a typo is not silently dropped', () => {
    expect(errorsFor({ ...emptyProfile(), emial: 'x' })).toEqual(['profile: unknown field "emial"']);
    expect(errorsFor({ ...emptyProfile(), links: { twitter: 'https://x.test' } })).toEqual([
      'links: unknown field "twitter"',
    ]);
  });

  it('rejects wrong types', () => {
    expect(errorsFor({ ...emptyProfile(), phone: 2125550100 })).toEqual(['phone must be text']);
    expect(errorsFor({ ...emptyProfile(), links: [] })).toEqual(['links must be an object']);
    expect(errorsFor({ ...emptyProfile(), answers: {} })).toEqual(['answers must be a list']);
    expect(errorsFor({ ...emptyProfile(), answers: ['hi'] })).toEqual(['answers[0] must be an object']);
  });

  it('checks the email shape', () => {
    expect(errorsFor({ ...emptyProfile(), email: 'not-an-email' })).toEqual([
      'email does not look like an email address',
    ]);
  });

  it('only allows https links (no javascript:, data: or plain http)', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,hi', 'http://example.com', 'example.com']) {
      expect(errorsFor({ ...emptyProfile(), links: { portfolio: url } })).toEqual([
        'links.portfolio must be a full https:// URL',
      ]);
    }
  });

  it('requires both halves of a saved answer', () => {
    expect(errorsFor({ ...emptyProfile(), answers: [{ question: 'Q?', answer: ' ' }] })).toEqual([
      'answers[0] needs both a question and an answer',
    ]);
  });

  it('enforces length and count limits', () => {
    expect(errorsFor({ ...emptyProfile(), city: 'x'.repeat(LIMITS.textField + 1) })).toEqual([
      `city is longer than ${LIMITS.textField} characters`,
    ]);
    const many = Array.from({ length: LIMITS.answers + 1 }, () => ({ question: 'Q', answer: 'A' }));
    expect(errorsFor({ ...emptyProfile(), answers: many })).toEqual([
      `answers can have at most ${LIMITS.answers} entries`,
    ]);
  });

  it('never includes a value in an error message', () => {
    const secretish = {
      version: 1,
      email: 'secret-value-1',
      phone: ['secret-value-2'],
      links: { github: 'http://secret-value-3.test' },
      answers: [{ question: 'secret-value-4', answer: '' }],
    };
    const errors = errorsFor(secretish);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join('\n')).not.toContain('secret-value');
  });

  it('shortens very long unknown key names in messages', () => {
    const [message] = errorsFor({ ...emptyProfile(), ['k'.repeat(500)]: 1 });
    expect(message!.length).toBeLessThan(80);
  });
});
