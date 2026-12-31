# Plan

Stop after each milestone for manual testing on a real form, a plain-English
walkthrough of the key decisions, and 2–3 check-your-understanding questions.

## Decisions

- Permissions: `storage`, `activeTab`, `scripting`. No `host_permissions`.
  The adapter registry refuses any site that isn't Greenhouse, Ashby or Lever.
- No background script for now. The popup does the work.
- Browser API access only through `src/platform.ts`.
- Never filled: dropdowns/comboboxes (including Greenhouse's city field and
  the phone country picker), checkboxes, radios, files. You choose those
  yourself. Save your phone number without a country code, since the
  country picker supplies it.
- Profile lives in `storage.local` only (never `storage.sync`).
- The page receives only the values being filled. Matching runs in the popup.

## Milestones

- [x] **M0 – Guardrails.** `.gitignore`, `profile.example.json`, private-data
      hooks with tests, TypeScript + Vitest setup.
- [x] **M1a – Profile.** Options page, `storage.local`, JSON import/export.
      Tested in Firefox.
- [x] **M1b – Greenhouse in Firefox.** Popup, scan, match, fill, report;
      temporary-load steps. (Built; waiting on a test on a real form.)
  - Never-fill "address" must not block "Email address".
  - Name matching must not catch "Company name", "School name",
    "Reference name" or a referrer's name.
  - Re-check right before setting each value: field still in the DOM, same
    label, still empty. Otherwise skip and report it.
  - Use the value setter that matches the element (`HTMLInputElement` vs
    `HTMLTextAreaElement`). Test both.
  - Tests for every rule above, against fake HTML forms.
  - Extension pages' CSP has `connect-src 'none'`; a guardrail test fails on
    network APIs, `console.*`, clicks/submits in page code, or profile code
    in the content script.
- [ ] **M2 – Ashby adapter.**
- [ ] **M3 – Lever adapter.**
- [ ] **M4 – Mozilla signing (unlisted).** First read Mozilla's *current*
      signing docs, including whether the manifest must declare data
      collection permissions. (M1a added `data_collection_permissions:
      { required: ["none"] }` because `web-ext lint` flagged it as required
      for new add-ons. Confirm against the docs in M4.)
- [ ] **M5 – Chrome build + final README.**

## Later (not now)

- "Save this job": send only job details to the tracker API. Will need an
  optional host permission for the tracker and an adapter `extractJob()`.

## Private-data check: known limits

- Covers email, phone and saved answers (whole answer or a whole sentence of
  one, 20+ characters). Name, city and public links are deliberately skipped.
- Only works if `profile.local.json` exists in the repo root (it warns otherwise).
- `git commit --no-verify` skips it. Binary files aren't scanned.
- A reworded or partial sentence of an answer is not caught.
