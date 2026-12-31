// @vitest-environment jsdom
// End to end on a fake Greenhouse form: popup logic -> content script -> DOM.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { adapterForUrl } from '../src/adapters';
import { greenhouse } from '../src/adapters/greenhouse';
import type { ScriptingApi } from '../src/platform';
import { runFill, type ReportRow } from '../src/popup/run';
import { FAKE_PROFILE } from './helpers';

const html = readFileSync(resolve(__dirname, 'fixtures/greenhouse.html'), 'utf8');

/** Stands in for browser.scripting, running everything in this jsdom page and recording calls. */
function fakeScripting() {
  const sentArgs: unknown[] = [];
  const api: ScriptingApi = {
    async executeScript(injection: { files?: string[]; func?: (...a: unknown[]) => unknown; args?: unknown[] }) {
      if (injection.files) {
        await import('../src/content/index'); // what content.js contains
        return [{}];
      }
      sentArgs.push(...(injection.args ?? []));
      return [{ result: injection.func!(...(injection.args ?? [])) }];
    },
  } as ScriptingApi;
  return { api, sentArgs };
}

const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value;

describe('Greenhouse adapter URLs', () => {
  it.each([
    'https://job-boards.greenhouse.io/fakeco/jobs/123',
    'https://boards.greenhouse.io/fakeco/jobs/4567890/',
    'https://job-boards.eu.greenhouse.io/fakeco/jobs/1?gh_src=x',
  ])('accepts %s', (url) => {
    expect(adapterForUrl(url)).toBe(greenhouse);
  });

  it.each([
    'http://job-boards.greenhouse.io/fakeco/jobs/123', // not https
    'https://job-boards.greenhouse.io/fakeco', // job list, not an application
    'https://greenhouse.io.evil.example/fakeco/jobs/1',
    'https://www.greenhouse.com/fakeco/jobs/1',
    'https://example.com/careers?gh_jid=123', // embedded form on a company site
    'not a url',
  ])('refuses %s', (url) => {
    expect(adapterForUrl(url)).toBeUndefined();
  });
});

describe('Fill on a fake Greenhouse form', () => {
  let rows: ReportRow[];
  let sentArgs: unknown[];
  let submits: number;

  beforeEach(async () => {
    document.body.innerHTML = html;
    submits = 0;
    document.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      submits++;
    });
    const fake = fakeScripting();
    sentArgs = fake.sentArgs;
    const result = await runFill(fake.api, 1, greenhouse, FAKE_PROFILE);
    if (!result.ok) throw new Error(result.message);
    rows = result.rows;
  });

  const row = (label: string) => rows.find((r) => r.label === label);

  it('fills exactly the confident matches', () => {
    expect(rows.filter((r) => r.filled).map((r) => [r.label, r.detail])).toEqual([
      ['First Name', 'first name'],
      ['Last Name', 'last name'],
      ['Email', 'email'],
      ['Phone', 'phone'],
      ['LinkedIn Profile', 'LinkedIn'],
      ['Website', 'website'],
      ['GitHub URL', 'GitHub'],
      ["What's the name you'd prefer us to use throughout the interview process?", 'preferred name'],
      ['Why do you want to work here?', 'saved answer #1'],
      ['How did you hear about this job?', 'saved answer #2'],
    ]);
    expect(value('first_name')).toBe('Fakefirst');
    expect(value('email')).toBe(FAKE_PROFILE.email);
    expect(value('question_13')).toBe(FAKE_PROFILE.answers[0]!.answer); // textarea
  });

  it('leaves the name traps empty', () => {
    for (const id of ['question_5', 'question_6', 'question_7', 'question_8']) expect(value(id)).toBe('');
    expect(row('Company name')?.detail).toBe('No matching profile field or saved answer');
    expect(row("Referrer's name")?.detail).toBe('No matching profile field or saved answer');
  });

  it('never fills the forbidden fields, and says why', () => {
    expect(row('Home address')?.detail).toBe('Never filled: street address');
    expect(row('ZIP code')?.detail).toBe('Never filled: ZIP or postal code');
    expect(row('Are you legally authorized to work in the country where this job is located?')?.detail).toBe(
      'Never filled: work authorization',
    );
    expect(row('Will you now or in the future require sponsorship for a visa?')?.detail).toMatch(/^Never filled/);
    expect(row('Resume/CV: Attach')?.detail).toBe('Never filled: file upload');
    expect(row('Please describe')?.detail).toBe('Never filled: self-identification section');
    expect(row('Gender')?.detail).toBe('Never filled: self-identification section');
    expect(rows.find((r) => r.label === '' && r.detail === 'Never filled: CAPTCHA')).toBeDefined();
    expect(row(
      'I certify that the information provided is true and complete. Type your full name as your signature.',
    )?.detail).toBe('Never filled: legal attestation or signature');
    for (const id of ['question_9', 'question_10', 'question_11', 'question_16', 'eeo_describe', 'g-recaptcha-response']) {
      expect(value(id)).toBe('');
    }
  });

  it('leaves dropdowns (including city) to you', () => {
    expect(row('Location (City)')?.detail).toBe('Dropdown: choose it yourself');
    expect(row('Country')?.detail).toBe('Dropdown: choose it yourself');
  });

  it('ignores the invisible "required" helper inputs and the submit button', () => {
    expect(rows.some((r) => r.label === 'Submit application')).toBe(false);
    expect(rows.filter((r) => r.label === '')).toHaveLength(1); // only the CAPTCHA textarea
  });

  it('never submits the form', () => {
    expect(submits).toBe(0);
  });

  it('sends the page only the values being filled', () => {
    const sent = JSON.stringify(sentArgs);
    const filledValues = [
      FAKE_PROFILE.firstName,
      FAKE_PROFILE.email,
      FAKE_PROFILE.links.github,
      FAKE_PROFILE.answers[1]!.answer,
    ];
    for (const v of filledValues) expect(sent).toContain(JSON.stringify(v).slice(1, -1));
    // On the profile but not filled here: must not be sent.
    expect(sent).not.toContain(FAKE_PROFILE.city);
    expect(sent).not.toContain(FAKE_PROFILE.answers[2]!.answer);
    expect(sent).not.toContain(FAKE_PROFILE.answers[2]!.question);
    expect(sent).not.toContain('Fakefirst Fakelast'); // no full-name field on this form
  });

  it('does not overwrite anything on a second click', async () => {
    const fake = fakeScripting();
    const again = await runFill(fake.api, 1, greenhouse, { ...FAKE_PROFILE, email: 'other@example.com' });
    expect(again.ok && again.rows.filter((r) => r.filled)).toEqual([]);
    expect(value('email')).toBe(FAKE_PROFILE.email);
  });
});

describe('Fill on a page without the form', () => {
  it('says so instead of guessing', async () => {
    document.body.innerHTML = '<h1>Job description only</h1>';
    const result = await runFill(fakeScripting().api, 1, greenhouse, FAKE_PROFILE);
    expect(result).toEqual({
      ok: false,
      message: 'No application form found on this page. Open the application form and try again.',
    });
  });
});
