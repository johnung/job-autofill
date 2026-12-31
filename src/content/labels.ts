// Works out the label a person sees for a form control, the way a screen
// reader does: aria-labelledby first, then <label>, then aria-label.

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
// filled; the group name just makes the report readable.
const GROUPED_TYPES = new Set(['file', 'checkbox', 'radio']);

export function labelOf(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
  const own = ownLabel(el);
  if (!(el instanceof HTMLInputElement) || !GROUPED_TYPES.has(el.type)) return own;

  const groupIds = el.closest('[role="group"][aria-labelledby], [role="radiogroup"][aria-labelledby]')?.getAttribute('aria-labelledby');
  const group = groupIds ? textOfIds(el.ownerDocument, groupIds) : '';
  return group && group !== own ? clean(`${group}: ${own}`) : own;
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

function ownLabel(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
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
