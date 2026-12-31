// Describes the form's controls for the popup. Reads labels and attributes,
// and whether a field already has text, but never sends a field's value.

import type { SiteAdapter } from '../adapters/types';
import type { FieldInfo, FieldKind } from '../fields';
import { labelOf, questionElementOf, questionOf } from './labels';

export type FormControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const NOT_A_FIELD = new Set(['hidden', 'submit', 'button', 'reset', 'image']);

const INPUT_KINDS: Record<string, FieldKind> = {
  text: 'text',
  search: 'text',
  email: 'email',
  tel: 'tel',
  url: 'url',
  checkbox: 'checkbox',
  radio: 'radio',
  file: 'file',
  password: 'password',
};

export function kindOf(el: FormControl): FieldKind {
  if (el instanceof HTMLSelectElement) return 'select';
  if (el.readOnly) return 'other';
  if (el instanceof HTMLTextAreaElement) return 'textarea';

  // Autocomplete widgets (react-select etc.) look like text inputs but only
  // accept a value picked from their list.
  const autocomplete = el.getAttribute('aria-autocomplete');
  if (el.getAttribute('role') === 'combobox' || (autocomplete && autocomplete !== 'none') || el.hasAttribute('list')) {
    return 'combobox';
  }

  return INPUT_KINDS[el.type] ?? 'other';
}

export function hasText(el: FormControl): boolean {
  return el.value.trim() !== '';
}

/** Controls that aren't real questions: hidden inputs, buttons, invisible "required" helpers. */
function isIgnored(el: FormControl): boolean {
  if (el.disabled || el.getAttribute('aria-hidden') === 'true') return true;
  return el instanceof HTMLInputElement && NOT_A_FIELD.has(el.type);
}

/**
 * Checkboxes and radios are never filled, so a group of options ("Man",
 * "Woman", ...) is reported once, under its question, instead of once per
 * option. Returns the key the options share, or null for a lone control.
 */
function choiceGroupKey(el: FormControl, adapter: SiteAdapter): unknown {
  if (!(el instanceof HTMLInputElement) || (el.type !== 'checkbox' && el.type !== 'radio')) return null;
  const question = questionElementOf(el, adapter);
  if (question) return question;
  return el.type === 'radio' && el.name ? `radio:${el.name}` : null;
}

/** Fills `refs` with ref -> element (cleared first) and returns the descriptions. */
export function scanForm(form: HTMLElement, adapter: SiteAdapter, refs: Map<string, FormControl>): FieldInfo[] {
  refs.clear();
  const fields: FieldInfo[] = [];
  const seenGroups = new Set<unknown>();
  for (const el of Array.from(form.querySelectorAll<FormControl>('input, textarea, select'))) {
    if (isIgnored(el)) continue;

    const group = choiceGroupKey(el, adapter);
    if (group !== null) {
      if (seenGroups.has(group)) continue;
      seenGroups.add(group);
    }

    const ref = `f${refs.size}`;
    refs.set(ref, el);
    const section = adapter.sectionOf(el);
    fields.push({
      ref,
      label: (group !== null && questionOf(el, adapter)) || labelOf(el, adapter),
      kind: kindOf(el),
      id: el.id,
      name: el.getAttribute('name') ?? '',
      autocomplete: el.getAttribute('autocomplete') ?? '',
      maxLength: el instanceof HTMLSelectElement ? -1 : el.maxLength,
      hasText: hasText(el),
      ...(section ? { section } : {}),
    });
  }
  return fields;
}
