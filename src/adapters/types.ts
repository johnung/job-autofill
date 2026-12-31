// The shared interface every job site implements. An adapter only knows
// where things are on its site; all matching rules live in src/match/.

import type { FieldSection } from '../fields';

export type AdapterId = 'greenhouse' | 'ashby';

export interface SiteAdapter {
  id: AdapterId;
  name: string; // shown in the popup

  /** Is this URL an application page this adapter handles? */
  matchesUrl(url: URL): boolean;

  /** The application form, or null if this page doesn't have one. */
  findForm(doc: Document): HTMLElement | null;

  /** A special section the field is in, such as the voluntary self-identification survey. */
  sectionOf(el: Element): FieldSection | undefined;

  /**
   * Optional. The element holding the question for a control the page doesn't
   * label properly (no matching <label for>, no ARIA). Used for the report,
   * for comparing labels again before filling, and to group checkbox and
   * radio options under one question.
   */
  questionElement?(el: Element): Element | null;

  // Room for the later "Save this job" feature:
  // extractJob?(doc: Document): { title: string; company: string; url: string };
}
