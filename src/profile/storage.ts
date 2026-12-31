// Reading and writing the profile in extension local storage.
//
// Every function takes the storage area as an argument instead of reaching
// for the browser global. The options page passes ext().storage.local;
// tests pass an in-memory fake.

import type { StorageArea } from '../platform';
import { emptyProfile, parseProfile, type ParseResult, type Profile } from './schema';

const KEY = 'profile';

/** No saved profile counts as an empty one. A corrupt one is reported, not hidden. */
export async function loadProfile(area: StorageArea): Promise<ParseResult> {
  const stored = (await area.get(KEY))[KEY];
  if (stored === undefined) return { ok: true, profile: emptyProfile() };
  return parseProfile(stored);
}

/** Validates before writing, so storage only ever holds a valid profile. */
export async function saveProfile(area: StorageArea, candidate: unknown): Promise<ParseResult> {
  const result = parseProfile(candidate);
  if (result.ok) await area.set({ [KEY]: result.profile });
  return result;
}

export async function deleteProfile(area: StorageArea): Promise<void> {
  await area.remove(KEY);
}

/** Pretty JSON in the same shape as profile.example.json. */
export function profileToJson(profile: Profile): string {
  return `${JSON.stringify(profile, null, 2)}\n`;
}

/** Parse an imported file's text. Never echoes the text in an error. */
export function profileFromJson(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // JSON.parse error messages quote part of the input, so don't pass them on.
    return { ok: false, errors: ['The file is not valid JSON'] };
  }
  return parseProfile(data);
}
