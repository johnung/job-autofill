// @vitest-environment jsdom
// Runs against the real options.html, so a renamed input breaks a test.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { addAnswerRow, fillForm, getFormParts, readForm, type FormParts } from '../../src/options/form';
import { emptyProfile, parseProfile, type Profile } from '../../src/profile/schema';

const html = readFileSync(resolve(__dirname, '../../src/options/options.html'), 'utf8');

const fake: Profile = {
  ...emptyProfile(),
  firstName: 'Alex',
  lastName: 'Example',
  email: 'alex@example.com',
  phone: '+1 212-555-0199',
  city: 'Springfield',
  links: { linkedin: '', github: 'https://github.com/alex-example', portfolio: '' },
  answers: [
    { question: 'Notice period?', answer: 'Two weeks' },
    { question: 'Hear about us?', answer: 'Careers page <b>not markup</b>' },
  ],
};

let parts: FormParts;

beforeEach(() => {
  // Setting innerHTML does not run the <script> tag, so options.ts stays out of it.
  document.documentElement.innerHTML = html;
  parts = getFormParts(document);
});

describe('options form', () => {
  it('shows a profile and reads the same profile back', () => {
    fillForm(parts, fake);
    expect(parseProfile(readForm(parts))).toEqual({ ok: true, profile: fake });
  });

  it('treats imported text as text, not HTML', () => {
    fillForm(parts, fake);
    expect(parts.answers.querySelector('b')).toBeNull();
  });

  it('drops answer rows left completely blank', () => {
    fillForm(parts, fake);
    addAnswerRow(parts);
    expect((readForm(parts) as Profile).answers).toHaveLength(2);
  });

  it('removes a row with its Remove button', () => {
    fillForm(parts, fake);
    parts.answers.querySelector<HTMLButtonElement>('button.remove')!.click();
    expect((readForm(parts) as Profile).answers).toEqual([fake.answers[1]]);
  });

  it('tells the form it changed when a row is removed', () => {
    fillForm(parts, fake);
    let inputEvents = 0;
    parts.form.addEventListener('input', () => inputEvents++);
    parts.answers.querySelector<HTMLButtonElement>('button.remove')!.click();
    expect(inputEvents).toBe(1);
  });

  it('clears old rows when a new profile is shown', () => {
    fillForm(parts, fake);
    fillForm(parts, emptyProfile());
    expect(parts.answers.children).toHaveLength(0);
    expect(parseProfile(readForm(parts))).toEqual({ ok: true, profile: emptyProfile() });
  });
});
