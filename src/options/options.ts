// Wires the options page: load on open, Save, Export, Import, Delete.
// Nothing here logs profile data; messages shown to you name fields only.

import { ext } from '../platform';
import { emptyProfile, parseProfile } from '../profile/schema';
import { deleteProfile, loadProfile, profileFromJson, profileToJson, saveProfile } from '../profile/storage';
import { addAnswerRow, fillForm, getFormParts, readForm } from './form';

const MAX_IMPORT_BYTES = 1024 * 1024;

const area = ext().storage.local;
const parts = getFormParts(document);
const statusEl = document.getElementById('status') as HTMLElement;
const errorsEl = document.getElementById('errors') as HTMLUListElement;
const importInput = document.getElementById('import') as HTMLInputElement;

// After a failed Save, re-check on every edit so an error disappears as soon
// as it's fixed. Before that, don't nag while you're still typing.
let recheckOnInput = false;

function showStatus(message: string, ok = true): void {
  statusEl.textContent = message;
  statusEl.className = ok ? 'ok' : '';
}

function showErrors(errors: string[]): void {
  errorsEl.replaceChildren(
    ...errors.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }),
  );
}

function clearMessages(): void {
  showStatus('');
  showErrors([]);
  recheckOnInput = false;
}

async function init(): Promise<void> {
  const result = await loadProfile(area);
  if (result.ok) {
    fillForm(parts, result.profile);
  } else {
    fillForm(parts, emptyProfile());
    showErrors(['Your saved profile could not be read:', ...result.errors]);
  }
}

parts.form.addEventListener('submit', async (event) => {
  event.preventDefault(); // stay on the page; there is no server to submit to
  clearMessages();
  const result = await saveProfile(area, readForm(parts));
  if (result.ok) {
    fillForm(parts, result.profile); // show the cleaned-up (trimmed) values
    showStatus('Saved.');
  } else {
    showErrors(result.errors);
    showStatus('Not saved. Fix the problems below.', false);
    recheckOnInput = true;
  }
});

parts.form.addEventListener('input', () => {
  showStatus('');
  if (!recheckOnInput) return;
  const result = parseProfile(readForm(parts));
  showErrors(result.ok ? [] : result.errors);
  if (result.ok) recheckOnInput = false;
});

document.getElementById('add-answer')?.addEventListener('click', () => {
  addAnswerRow(parts).querySelector('input')?.focus();
});

document.getElementById('export')?.addEventListener('click', async () => {
  clearMessages();
  const result = await loadProfile(area);
  if (!result.ok) {
    showErrors(result.errors);
    return;
  }
  // A Blob URL lets the page offer a download without the "downloads" permission.
  const blob = new Blob([profileToJson(result.profile)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'profile.local.json';
  document.body.append(link); // Firefox only starts the download for a link in the page
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // give the download time to start
  showStatus('Exported your saved profile (unsaved edits are not included).');
});

importInput.addEventListener('change', async () => {
  clearMessages();
  const file = importInput.files?.[0];
  importInput.value = ''; // allow importing the same file again later
  if (!file) return;
  if (file.size > MAX_IMPORT_BYTES) {
    showErrors(['That file is too large to be a profile.']);
    return;
  }
  const result = profileFromJson(await file.text());
  if (result.ok) {
    fillForm(parts, result.profile);
    showStatus('Imported. Review it, then click Save.');
  } else {
    showErrors(['Not imported:', ...result.errors]);
  }
});

document.getElementById('delete')?.addEventListener('click', async () => {
  if (!confirm('Delete your saved profile from this browser?')) return;
  clearMessages();
  await deleteProfile(area);
  fillForm(parts, emptyProfile());
  showStatus('Deleted.');
});

void init();
