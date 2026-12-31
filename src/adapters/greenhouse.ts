// Greenhouse-hosted application pages, e.g.
//   https://job-boards.greenhouse.io/<company>/jobs/<id>
//   https://boards.greenhouse.io/<company>/jobs/<id>   (older boards)
// Forms embedded on a company's own site (in an iframe) are not covered.

import type { SiteAdapter } from './types';

const HOSTS = new Set([
  'job-boards.greenhouse.io',
  'boards.greenhouse.io',
  'job-boards.eu.greenhouse.io',
  'boards.eu.greenhouse.io',
]);

const JOB_PATH = /^\/[^/]+\/jobs\/\d+\/?$/;

export const greenhouse: SiteAdapter = {
  id: 'greenhouse',
  name: 'Greenhouse',

  matchesUrl(url) {
    return url.protocol === 'https:' && HOSTS.has(url.hostname) && JOB_PATH.test(url.pathname);
  },

  findForm(doc) {
    // New boards use #application-form, older ones #application_form.
    return doc.querySelector<HTMLElement>('form#application-form, form#application_form');
  },

  sectionOf(el) {
    // The voluntary self-identification (EEOC) survey.
    return el.closest('.eeoc__container, #eeoc_fields') ? 'self-identification' : undefined;
  },
};
