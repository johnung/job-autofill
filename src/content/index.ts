// Entry point for content.js, injected into the job page when you click Fill.
//
// It runs in the content script's "isolated world": it shares the page's DOM
// but not its JavaScript variables, so the page can't call these functions.
// It never sees your profile, only the FillItems the popup sends it.

import { adapterById } from '../adapters';
import type { SiteAdapter } from '../adapters/types';
import type { ContentApi } from '../fields';
import { fillFields } from './fill';
import { scanForm, type FormControl } from './scan';

// ref ("f3") -> element, from the latest scan. Lives only as long as this page.
const refs = new Map<string, FormControl>();
let scannedWith: SiteAdapter | undefined;

const api: ContentApi = {
  scan(adapterId) {
    const adapter = adapterById(adapterId);
    if (!adapter) return { ok: false, error: 'Unknown site adapter' };
    const form = adapter.findForm(document);
    if (!form) {
      return { ok: false, error: 'No application form found on this page. Open the application form and try again.' };
    }
    scannedWith = adapter;
    return { ok: true, fields: scanForm(form, adapter, refs) };
  },
  fill(items) {
    return fillFields(items, refs, scannedWith);
  },
};

globalThis.__jobAutofill = api;
