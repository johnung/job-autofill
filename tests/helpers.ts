import type { FieldInfo } from '../src/fields';
import type { ScriptingApi } from '../src/platform';
import { emptyProfile, type Profile } from '../src/profile/schema';

/** A plain, empty, labelled text field; override what a test cares about. */
export function field(overrides: Partial<FieldInfo> = {}): FieldInfo {
  return {
    ref: 'f0',
    label: '',
    kind: 'text',
    id: '',
    name: '',
    autocomplete: '',
    maxLength: -1,
    hasText: false,
    ...overrides,
  };
}

/** A fake profile. Every value is made up and distinctive, so leaks are easy to spot. */
export const FAKE_PROFILE: Profile = {
  ...emptyProfile(),
  firstName: 'Fakefirst',
  lastName: 'Fakelast',
  preferredName: 'Fakepref',
  email: 'fake.person@example.com',
  phone: '+1 212-555-0123',
  city: 'Faketown',
  links: {
    linkedin: 'https://www.linkedin.com/in/fake-person',
    github: 'https://github.com/fake-person',
    portfolio: 'https://fake-person.example.com',
  },
  answers: [
    { question: 'Why do you want to work here?', answer: 'Fake reason one.\nFake reason two.' },
    { question: 'How did you hear about this job?', answer: 'Fake careers page' },
    { question: 'Unused saved question?', answer: 'Fake unused answer' },
  ],
};

/** Stands in for browser.scripting, running everything in this jsdom page and recording calls. */
export function fakeScripting() {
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
