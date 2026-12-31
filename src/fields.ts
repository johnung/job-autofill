// Types shared by the popup (extension side) and the content script (page
// side). Everything here crosses between the two, so it must be plain data:
// strings, numbers, booleans. No DOM elements.

export type FieldKind =
  | 'text'
  | 'email'
  | 'tel'
  | 'url'
  | 'textarea'
  | 'combobox'
  | 'select'
  | 'checkbox'
  | 'radio'
  | 'file'
  | 'password'
  | 'other';

/** The only kinds we ever type into. Dropdowns, checkboxes and files are left to you. */
export const FILLABLE_KINDS: ReadonlySet<FieldKind> = new Set(['text', 'email', 'tel', 'url', 'textarea']);

export type FieldSection = 'self-identification';

/**
 * What the page tells the popup about one form control. It describes the
 * field but never carries its value, only whether it already has text.
 */
export interface FieldInfo {
  ref: string; // our handle for the element, e.g. "f3"
  label: string;
  kind: FieldKind;
  id: string;
  name: string;
  autocomplete: string;
  maxLength: number; // -1 means no limit
  hasText: boolean;
  section?: FieldSection;
}

export type ScanResult = { ok: true; fields: FieldInfo[] } | { ok: false; error: string };

/** One value to fill. This is the only profile data that ever reaches the page. */
export interface FillItem {
  ref: string;
  label: string; // the label seen at scan time, re-checked before filling
  value: string;
}

/** What the page reports back after filling. No values. */
export interface FillOutcome {
  ref: string;
  filled: boolean;
  reason?: string;
}

/** What content.js puts on the content script's global object. */
export interface ContentApi {
  scan(adapterId: string): ScanResult;
  fill(items: FillItem[]): FillOutcome[];
}

declare global {
  // `var` is required to declare a property of globalThis.
  var __jobAutofill: ContentApi | undefined;
}
