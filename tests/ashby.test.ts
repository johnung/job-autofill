// @vitest-environment jsdom
// End to end on a fake Ashby form: popup logic -> content script -> DOM.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { adapterForUrl, supportedSiteNames } from '../src/adapters';
import { ashby } from '../src/adapters/ashby';
import { runFill, type ReportRow } from '../src/popup/run';
import { FAKE_PROFILE, fakeScripting } from './helpers';

const html = readFileSync(resolve(__dirname, 'fixtures/ashby.html'), 'utf8');

const Q = (n: number) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value;

describe('Ashby adapter URLs', () => {
  it.each([
    'https://jobs.ashbyhq.com/fakeco/0c7f7a2e-1b2c-4d5e-8f90-123456789abc/application',
    'https://jobs.ashbyhq.com/Fake-Co/0C7F7A2E-1B2C-4D5E-8F90-123456789ABC/application/',
    'https://jobs.ashbyhq.com/fakeco/0c7f7a2e-1b2c-4d5e-8f90-123456789abc', // overview tab
    'https://jobs.ashbyhq.com/fakeco/0c7f7a2e-1b2c-4d5e-8f90-123456789abc/application?utm_source=x',
  ])('accepts %s', (url) => {
    expect(adapterForUrl(url)).toBe(ashby);
  });

  it.each([
    'http://jobs.ashbyhq.com/fakeco/0c7f7a2e-1b2c-4d5e-8f90-123456789abc/application', // not https
    'https://jobs.ashbyhq.com/fakeco', // job list
    'https://jobs.ashbyhq.com/fakeco/not-a-uuid/application',
    'https://jobs.ashbyhq.com.evil.example/fakeco/0c7f7a2e-1b2c-4d5e-8f90-123456789abc/application',
    'https://app.ashbyhq.com/fakeco/0c7f7a2e-1b2c-4d5e-8f90-123456789abc/application',
    'https://example.com/careers?ashby_jid=0c7f7a2e-1b2c-4d5e-8f90-123456789abc', // embedded on a company site
  ])('refuses %s', (url) => {
    expect(adapterForUrl(url)).toBeUndefined();
  });

  it('names every supported site in the popup', () => {
    expect(supportedSiteNames()).toBe('Greenhouse or Ashby');
  });
});

describe('Fill on a fake Ashby form', () => {
  let rows: ReportRow[];
  let sentArgs: unknown[];
  let submitClicks: number;

  beforeEach(async () => {
    document.body.innerHTML = html;
    submitClicks = 0;
    document.querySelector('.ashby-application-form-submit-button')!.addEventListener('click', () => submitClicks++);
    const fake = fakeScripting();
    sentArgs = fake.sentArgs;
    const result = await runFill(fake.api, 1, ashby, FAKE_PROFILE);
    if (!result.ok) throw new Error(result.message);
    rows = result.rows;
  });

  const row = (label: string) => {
    const found = rows.filter((r) => r.label === label);
    expect(found, `exactly one row labelled "${label}"`).toHaveLength(1);
    return found[0]!;
  };

  it('fills exactly the confident matches', () => {
    expect(rows.filter((r) => r.filled).map((r) => [r.label, r.detail])).toEqual([
      ['Name', 'full name'],
      ['Email', 'email'],
      ['Phone', 'phone'],
      ['LinkedIn Profile', 'LinkedIn'],
      ['Github', 'GitHub'],
      ['Website', 'website'],
      ['Why do you want to work here?', 'saved answer #1'],
      ['How did you hear about this job?', 'saved answer #2'],
    ]);
    expect(value('_systemfield_name')).toBe('Fakefirst Fakelast');
    expect(value(Q(10))).toBe(FAKE_PROFILE.answers[0]!.answer); // textarea, multi-line
  });

  it('leaves questions about someone else empty', () => {
    expect(value(Q(6))).toBe('');
    expect(value(Q(7))).toBe('');
    expect(row('Current company name').detail).toBe('No matching profile field or saved answer');
    expect(row('X').detail).toBe('No matching profile field or saved answer');
  });

  it('finds the question for controls whose label points at nothing', () => {
    expect(row('Location').detail).toBe('Dropdown: choose it yourself');
    // "immigration" and "sponsor" both block it; the first rule to match names the reason.
    expect(row('Will you now or in the future require Fakeco to sponsor an immigration case?').detail).toMatch(
      /^Never filled: (sponsorship|work authorization)$/,
    );
    expect(row('Are you able to work from our office three days per week?').detail).toBe(
      'Checkbox or option: choose it yourself',
    );
    expect(row('Autofill from resume').detail).toBe('Never filled: file upload');
    expect(rows.some((r) => r.label === '')).toBe(false); // everything got a label
  });

  it('lists a group of options once, under its question', () => {
    expect(row('Where else did you see this role? (select all that apply)').detail).toBe(
      'Checkbox or option: choose it yourself',
    );
    expect(rows.some((r) => r.label.includes('Fakeco Blog'))).toBe(false);
    // The SMS consent radios sit in the Phone block: one extra row, and the
    // phone number itself is still filled.
    expect(rows.filter((r) => r.label === 'Phone').map((r) => r.filled)).toEqual([true, false]);
  });

  it('never fills the forbidden fields, and says why', () => {
    expect(row('Resume').detail).toBe('Never filled: file upload');
    expect(row('Signature: type your full legal name').detail).toBe('Never filled: legal attestation or signature');
    expect(row('Applicant Arbitration Agreement Acknowledgement').detail).toBe(
      'Never filled: legal attestation or signature',
    );
    expect(value(Q(13))).toBe('');
  });

  it('never fills anything in the diversity survey', () => {
    for (const label of [
      'What is your current age?',
      'What is your gender identity?',
      'Which of the following communities do you belong to?',
      "Anything else you'd like to share?",
    ]) {
      expect(row(label).detail).toBe('Never filled: self-identification section');
    }
    expect(value('bbbbbbbb-0000-4000-8000-000000000004')).toBe('');
    expect((document.getElementById('comm-0') as HTMLInputElement).checked).toBe(false);
  });

  it('only looks inside the application form', () => {
    expect(rows.some((r) => r.label === 'Search jobs')).toBe(false);
    expect(rows.some((r) => r.detail === 'Never filled: CAPTCHA')).toBe(false); // the CAPTCHA is outside #form
  });

  it('never presses Submit or a Yes/No button', () => {
    expect(submitClicks).toBe(0);
    for (const b of document.querySelectorAll('[aria-pressed]')) expect(b.getAttribute('aria-pressed')).toBe('false');
  });

  it('sends the page only the values being filled', () => {
    const sent = JSON.stringify(sentArgs);
    expect(sent).toContain('Fakefirst Fakelast');
    expect(sent).not.toContain(FAKE_PROFILE.city);
    expect(sent).not.toContain(FAKE_PROFILE.preferredName);
    expect(sent).not.toContain(FAKE_PROFILE.answers[2]!.answer);
  });

  it('does not overwrite anything on a second click', async () => {
    const again = await runFill(fakeScripting().api, 1, ashby, { ...FAKE_PROFILE, email: 'other@example.com' });
    expect(again.ok && again.rows.filter((r) => r.filled)).toEqual([]);
    expect(value('_systemfield_email')).toBe(FAKE_PROFILE.email);
  });
});

describe('Fill on an Ashby overview tab', () => {
  it('asks you to open the application form', async () => {
    document.body.innerHTML = '<div class="ashby-job-posting-right-pane"><p>Job description only</p></div>';
    const result = await runFill(fakeScripting().api, 1, ashby, FAKE_PROFILE);
    expect(result).toEqual({
      ok: false,
      message: 'No application form found on this page. Open the application form and try again.',
    });
  });
});
