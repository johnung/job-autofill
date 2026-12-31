import { describe, expect, it } from 'vitest';
import type { StorageArea } from '../../src/platform';
import { emptyProfile, type Profile } from '../../src/profile/schema';
import {
  deleteProfile,
  loadProfile,
  profileFromJson,
  profileToJson,
  saveProfile,
} from '../../src/profile/storage';

/** In-memory stand-in for browser.storage.local. */
function fakeArea(initial: Record<string, unknown> = {}): StorageArea & { data: Record<string, unknown> } {
  const data = { ...initial };
  return {
    data,
    get: async (key) => (key in data ? { [key]: data[key] } : {}),
    set: async (items) => void Object.assign(data, items),
    remove: async (key) => void delete data[key],
  };
}

const fake: Profile = {
  ...emptyProfile(),
  firstName: 'Alex',
  email: 'alex@example.com',
  answers: [{ question: 'Notice period?', answer: 'Two weeks' }],
};

describe('profile storage', () => {
  it('loads an empty profile when nothing is saved', async () => {
    expect(await loadProfile(fakeArea())).toEqual({ ok: true, profile: emptyProfile() });
  });

  it('round-trips a valid profile', async () => {
    const area = fakeArea();
    expect((await saveProfile(area, fake)).ok).toBe(true);
    expect(await loadProfile(area)).toEqual({ ok: true, profile: fake });
  });

  it('refuses to save an invalid profile and leaves storage untouched', async () => {
    const area = fakeArea();
    const r = await saveProfile(area, { ...fake, email: 'nope' });
    expect(r.ok).toBe(false);
    expect(area.data).toEqual({});
  });

  it('reports a corrupt stored profile instead of hiding it', async () => {
    const r = await loadProfile(fakeArea({ profile: { version: 99 } }));
    expect(r).toEqual({ ok: false, errors: ['version must be 1'] });
  });

  it('deletes the profile', async () => {
    const area = fakeArea();
    await saveProfile(area, fake);
    await deleteProfile(area);
    expect(area.data).toEqual({});
  });
});

describe('JSON import/export', () => {
  it('round-trips through JSON', () => {
    expect(profileFromJson(profileToJson(fake))).toEqual({ ok: true, profile: fake });
  });

  it('rejects broken JSON without quoting the file', () => {
    const r = profileFromJson('{"email": "private-bit@example.com", oops');
    expect(r).toEqual({ ok: false, errors: ['The file is not valid JSON'] });
  });
});
