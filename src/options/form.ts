// Moves data between the options form and a profile object. No storage, no
// browser APIs, so it can be tested against the real options.html in jsdom.
//
// Values are only ever written with .value and .textContent, never innerHTML,
// so text from an imported file can't turn into markup.

import { LINK_KEYS, PROFILE_VERSION, TEXT_FIELDS, type Profile, type SavedAnswer } from '../profile/schema';

export interface FormParts {
  form: HTMLFormElement;
  answers: HTMLOListElement;
  rowTemplate: HTMLTemplateElement;
}

function byId<T extends HTMLElement>(doc: Document, id: string, type: new () => T): T {
  const el = doc.getElementById(id);
  if (!(el instanceof type)) throw new Error(`options.html is missing #${id}`);
  return el;
}

export function getFormParts(doc: Document): FormParts {
  return {
    form: byId(doc, 'profile-form', HTMLFormElement),
    answers: byId(doc, 'answers', HTMLOListElement),
    rowTemplate: byId(doc, 'answer-row', HTMLTemplateElement),
  };
}

function field(form: HTMLFormElement, name: string): HTMLInputElement {
  const el = form.elements.namedItem(name);
  if (!(el instanceof HTMLInputElement)) throw new Error(`options.html is missing input "${name}"`);
  return el;
}

function rowParts(row: Element): { question: HTMLInputElement; answer: HTMLTextAreaElement } {
  const question = row.querySelector('input.question');
  const answer = row.querySelector('textarea.answer-text');
  if (!(question instanceof HTMLInputElement) || !(answer instanceof HTMLTextAreaElement)) {
    throw new Error('answer row template is incomplete');
  }
  return { question, answer };
}

export function addAnswerRow(parts: FormParts, saved: SavedAnswer = { question: '', answer: '' }): HTMLLIElement {
  const row = parts.rowTemplate.content.firstElementChild?.cloneNode(true);
  if (!(row instanceof HTMLLIElement)) throw new Error('answer row template is incomplete');
  const { question, answer } = rowParts(row);
  question.value = saved.question;
  answer.value = saved.answer;
  row.querySelector('button.remove')?.addEventListener('click', () => {
    row.remove();
    // Removing a row changes the form like typing does; tell listeners.
    parts.form.dispatchEvent(new Event('input'));
  });
  parts.answers.append(row);
  return row;
}

export function fillForm(parts: FormParts, profile: Profile): void {
  for (const name of TEXT_FIELDS) field(parts.form, name).value = profile[name];
  for (const key of LINK_KEYS) field(parts.form, `links.${key}`).value = profile.links[key];
  parts.answers.replaceChildren();
  for (const saved of profile.answers) addAnswerRow(parts, saved);
}

/**
 * Returns what the form holds, unvalidated: saveProfile() validates it.
 * Answer rows left completely blank are dropped so a stray "Add answer"
 * doesn't block saving.
 */
export function readForm(parts: FormParts): unknown {
  const answers: SavedAnswer[] = [];
  for (const row of Array.from(parts.answers.children)) {
    const { question, answer } = rowParts(row);
    if (question.value.trim() === '' && answer.value.trim() === '') continue;
    answers.push({ question: question.value, answer: answer.value });
  }
  return {
    version: PROFILE_VERSION,
    ...Object.fromEntries(TEXT_FIELDS.map((name) => [name, field(parts.form, name).value])),
    links: Object.fromEntries(LINK_KEYS.map((key) => [key, field(parts.form, `links.${key}`).value])),
    answers,
  };
}
