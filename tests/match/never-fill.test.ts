import { describe, expect, it } from 'vitest';
import { neverFillReason } from '../../src/match/never-fill';
import { field } from '../helpers';

const reasonFor = (label: string) => neverFillReason(field({ label }));

describe('neverFillReason', () => {
  it.each([
    ['Street address', 'street address'],
    ['Home Address', 'street address'],
    ['Mailing address line 2', 'street address'],
    ['Apartment / Suite', 'street address'],
    ['ZIP code', 'ZIP or postal code'],
    ['Postal Code', 'ZIP or postal code'],
    ['Are you legally authorized to work in the US?', 'work authorization'],
    ['Work authorization status', 'work authorization'],
    ['Do you have the right to work in the UK?', 'work authorization'],
    ['What is your citizenship?', 'work authorization'],
    ['Will you now or in the future require sponsorship?', 'sponsorship'],
    ['Do you require visa sponsorship?', 'work authorization'], // either rule blocks it
    ['Gender', 'self-identification'],
    ['Race', 'self-identification'],
    ['Are you Hispanic/Latino?', 'self-identification'],
    ['Veteran status', 'self-identification'],
    ['Disability status', 'self-identification'],
    ['Pronouns', 'self-identification'],
    ['I certify that everything above is true and complete', 'legal attestation or signature'],
    ['I acknowledge the privacy notice', 'legal attestation or signature'],
    ['Signature', 'legal attestation or signature'],
    ['Date of birth', 'government ID or date of birth'],
  ])('blocks %j (%s)', (label, reason) => {
    expect(reasonFor(label)).toBe(reason);
  });

  it.each(['Email address', 'E-mail Address', 'Your email address', 'EMAIL ADDRESS*'])(
    'does not treat %j as a street address',
    (label) => {
      expect(reasonFor(label)).toBeNull();
    },
  );

  it('still blocks a street address mentioned next to an email address', () => {
    expect(reasonFor('Email address and mailing address')).toBe('street address');
  });

  it.each(['First name', 'Phone', 'LinkedIn Profile', 'Why do you want to work here?', 'Raceway'])(
    'allows ordinary questions like %j',
    (label) => {
      expect(reasonFor(label)).toBeNull();
    },
  );

  it('checks the id and name attributes too, not just the label', () => {
    expect(neverFillReason(field({ label: 'Line 1', id: 'address_line_1' }))).toBe('street address');
    expect(neverFillReason(field({ label: '', id: 'g-recaptcha-response' }))).toBe('CAPTCHA');
    expect(neverFillReason(field({ label: 'Email', id: 'email_address' }))).toBeNull();
  });

  it('blocks a whole self-identification section, even with a harmless label', () => {
    expect(neverFillReason(field({ label: 'Please describe', section: 'self-identification' }))).toBe(
      'self-identification section',
    );
  });

  it('blocks file uploads and passwords whatever their label', () => {
    expect(neverFillReason(field({ label: 'Website', kind: 'file' }))).toBe('file upload');
    expect(neverFillReason(field({ label: 'Email', kind: 'password' }))).toBe('password field');
  });
});
