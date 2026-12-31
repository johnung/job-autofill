// Puts values into the page, one planned field at a time.
// Never clicks, never submits, never touches a field outside the plan.

import type { SiteAdapter } from '../adapters/types';
import { FILLABLE_KINDS, type FillItem, type FillOutcome } from '../fields';
import { labelOf } from './labels';
import { hasText, kindOf, type FormControl } from './scan';

/**
 * Set a value so React (and similar frameworks) notice it.
 *
 * React replaces `value` on each input with its own setter that records the
 * last value React knows about. Writing `el.value = x` goes through that
 * setter, so when the input event arrives React sees no change and keeps its
 * old state. Calling the browser's original setter from the element's
 * prototype skips React's copy, then the input event makes React read it.
 *
 * Inputs and textareas each have their own setter: the input one throws if
 * called on a textarea.
 */
export function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (!setter) throw new Error('No native value setter');
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function highlight(el: HTMLElement): void {
  el.style.setProperty('outline', '3px solid #2e7d32', 'important');
  el.style.setProperty('outline-offset', '1px', 'important');
  el.dataset.jobAutofill = 'filled';
}

function fillOne(item: FillItem, refs: Map<string, FormControl>, adapter?: SiteAdapter): FillOutcome {
  const skip = (reason: string): FillOutcome => ({ ref: item.ref, filled: false, reason });

  // The page may have re-rendered since the scan. Check again, right before
  // writing, that this is still the same empty field.
  const el = refs.get(item.ref);
  if (!el || !el.isConnected) return skip('Field disappeared after the scan');
  if (el instanceof HTMLSelectElement || !FILLABLE_KINDS.has(kindOf(el))) {
    return skip('Field changed type after the scan');
  }
  if (labelOf(el, adapter) !== item.label) return skip('Field label changed after the scan');
  if (hasText(el)) return skip('Field got text after the scan');

  setNativeValue(el, item.value);
  if (!hasText(el)) return skip('The page did not accept the value');
  highlight(el);
  return { ref: item.ref, filled: true };
}

/** `adapter` must be the one the scan used, so labels are compared the same way. */
export function fillFields(items: FillItem[], refs: Map<string, FormControl>, adapter?: SiteAdapter): FillOutcome[] {
  return items.map((item) => fillOne(item, refs, adapter));
}
