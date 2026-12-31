// Works out the label a person sees for a form control, the way a screen
// reader does: aria-labelledby first, then <label>, then aria-label. When
// the page labels a control badly, the site adapter can point at its
// question instead.

import type { SiteAdapter } from '../adapters/types';

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function visibleText(node: Element): string {
  const copy = node.cloneNode(true) as Element;
  // Required-field markers like <span aria-hidden="true">*</span> aren't
  // part of the question.
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  return copy.textContent ?? '';
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/[\s*]+$/, '').trim();
}

// For these, the question is usually on the surrounding group ("Resume/CV")
// and the control's own label is generic ("Attach", "Yes"). They are never
// filled; the question just makes the report readable.
const GROUPED_TYPES = new Set(['file', 'checkbox', 'radio']);

const isGrouped = (el: Control) => el instanceof HTMLInputElement && GROUPED_TYPES.has(el.type);

export function labelOf(el: Control, adapter?: SiteAdapter): string {
  const own = ownLabel(el);
  if (!own) return adapterQuestion(el, adapter);
  if (!isGrouped(el)) return own;

  const question = questionOf(el, adapter);
  return question && question !== own ? clean(`${question}: ${own}`) : own;
}

/**
 * The question a file, checkbox or radio belongs to: its ARIA group's name,
 * or what the site adapter finds. Empty if neither says.
 */
export function questionOf(el: Control, adapter?: SiteAdapter): string {
  return ariaGroupName(el) || adapterQuestion(el, adapter);
}

/** The element a checkbox or radio's question comes from, used to put a group's options in one row. */
export function questionElementOf(el: Control, adapter?: SiteAdapter): Element | null {
  return (
    el.closest('[role="group"][aria-labelledby], [role="radiogroup"][aria-labelledby]') ??
    adapter?.questionElement?.(el) ??
    null
  );
}

function ariaGroupName(el: Control): string {
  const ids = el
    .closest('[role="group"][aria-labelledby], [role="radiogroup"][aria-labelledby]')
    ?.getAttribute('aria-labelledby');
  return ids ? textOfIds(el.ownerDocument, ids) : '';
}

function adapterQuestion(el: Control, adapter?: SiteAdapter): string {
  const node = adapter?.questionElement?.(el);
  return node ? clean(visibleText(node)) : '';
}

function textOfIds(doc: Document, ids: string): string {
  return clean(
    ids
      .split(/\s+/)
      .map((id) => doc.getElementById(id))
      .filter((n): n is HTMLElement => n !== null)
      .map(visibleText)
      .join(' '),
  );
}

function ownLabel(el: Control): string {
  const doc = el.ownerDocument;

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = textOfIds(doc, labelledBy);
    if (text) return text;
  }

  const label = el.labels?.[0];
  if (label && clean(visibleText(label))) return clean(visibleText(label));

  return clean(el.getAttribute('aria-label') ?? '');
}
