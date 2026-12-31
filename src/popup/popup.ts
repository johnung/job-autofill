// The toolbar popup. Opening it does nothing to the page; only Fill does.

import { adapterForUrl, supportedSiteNames } from '../adapters';
import type { SiteAdapter } from '../adapters/types';
import { ext } from '../platform';
import { loadProfile } from '../profile/storage';
import { runFill, type ReportRow } from './run';

const api = ext();

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const siteEl = el<HTMLParagraphElement>('site');
const fillButton = el<HTMLButtonElement>('fill');
const messageEl = el<HTMLParagraphElement>('message');
const resultsEl = el<HTMLElement>('results');

const MAX_LABEL = 90; // long questions are cut short in the list

function shorten(text: string): string {
  return text.length > MAX_LABEL ? `${text.slice(0, MAX_LABEL - 1)}…` : text;
}

function renderList(listId: string, countId: string, rows: ReportRow[]): void {
  el(countId).textContent = String(rows.length);
  el(listId).replaceChildren(
    ...rows.map((row) => {
      const li = document.createElement('li');
      li.textContent = shorten(row.label || '(no label)');
      const detail = document.createElement('span');
      detail.className = 'detail';
      detail.textContent = row.detail;
      li.append(detail);
      return li;
    }),
  );
}

function render(rows: ReportRow[]): void {
  renderList('filled', 'filled-count', rows.filter((r) => r.filled));
  renderList('skipped', 'skipped-count', rows.filter((r) => !r.filled));
  resultsEl.hidden = false;
}

async function onFill(tabId: number, adapter: SiteAdapter): Promise<void> {
  fillButton.disabled = true;
  messageEl.textContent = '';
  try {
    const loaded = await loadProfile(api.storage.local);
    if (!loaded.ok) {
      messageEl.textContent = 'Your saved profile could not be read. Open "Edit profile" to fix it.';
      return;
    }
    const result = await runFill(api.scripting, tabId, adapter, loaded.profile);
    if (result.ok) render(result.rows);
    else messageEl.textContent = result.message;
  } catch {
    // Deliberately no details: errors here could mention page content.
    messageEl.textContent = 'Firefox did not let the extension run on this page. Reload the page and try again.';
  } finally {
    fillButton.disabled = false;
  }
}

async function init(): Promise<void> {
  el('options').addEventListener('click', () => void api.runtime.openOptionsPage());

  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const adapter = tab?.url ? adapterForUrl(tab.url) : undefined;
  if (tab?.id === undefined || !adapter) {
    siteEl.textContent = `Open a job application on ${supportedSiteNames()} to use Fill.`;
    return;
  }
  const tabId = tab.id;
  siteEl.textContent = `${adapter.name} application page.`;
  fillButton.hidden = false;
  fillButton.addEventListener('click', () => void onFill(tabId, adapter));
}

void init();
