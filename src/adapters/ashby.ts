// Ashby-hosted application pages, e.g.
//   https://jobs.ashbyhq.com/<company>/<job uuid>/application
// The job's overview page (same URL without /application) is accepted too;
// Fill then says to open the application tab. Forms embedded on a company's
// own site (in an iframe) are not covered.
//
// Ashby renders the form with React and no <form> element. Text fields are
// labelled normally; location pickers, Yes/No buttons and option groups are
// not, so questionElement finds their question from the surrounding block.

import type { SiteAdapter } from './types';

const HOST = 'jobs.ashbyhq.com';
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const JOB_PATH = new RegExp(`^/[^/]+/${UUID}(/application)?/?$`, 'i');

export const ashby: SiteAdapter = {
  id: 'ashby',
  name: 'Ashby',

  matchesUrl(url) {
    return url.protocol === 'https:' && url.hostname === HOST && JOB_PATH.test(url.pathname);
  },

  findForm(doc) {
    // #form holds the questions, the optional survey and the Submit button.
    const container = doc.querySelector<HTMLElement>('.ashby-application-form-container');
    if (!container) return null;
    return container.closest<HTMLElement>('#form') ?? container;
  },

  sectionOf(el) {
    // The optional diversity survey.
    return el.closest('.ashby-survey-form-container') ? 'self-identification' : undefined;
  },

  questionElement(el) {
    const autofill = el.closest('.ashby-application-form-autofill-input-root');
    if (autofill) return autofill.querySelector('.ashby-application-form-autofill-input-title');
    return (
      el
        .closest('fieldset, .ashby-application-form-field-entry')
        ?.querySelector('.ashby-application-form-question-title') ?? null
    );
  },
};
