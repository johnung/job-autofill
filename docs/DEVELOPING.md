# Developing

Requires Node 26 (see `.nvmrc`) and Firefox 140 or newer.

```sh
npm install          # also points git at .githooks (the private-data check)
npm test             # unit tests (fake data only)
npm run typecheck
npm run build        # -> dist/firefox/
npm run lint:firefox # build, then Mozilla's add-on linter
```

## Load it temporarily in Firefox

Temporary add-ons stay loaded until Firefox quits.

**Option A: your normal Firefox profile**

1. `npm run build`
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and pick `dist/firefox/manifest.json`.
4. After rebuilding, click **Reload** on the add-on's card.

The add-on has a fixed ID, so what you save in the options page survives
**Reload** and Firefox restarts. Firefox deletes it when the add-on is
**removed**, so export a copy first.

**Option B: a throwaway profile, reloaded automatically**

```sh
npm run watch   # terminal 1: rebuilds on every change
npm start       # terminal 2: opens a clean Firefox with the add-on loaded
```

`web-ext run` uses a fresh temporary profile every time, so saved data is
gone when you close it. It's good for testing, not for daily use.

## Open the options page

`about:addons` → **Job Autofill** → **Options** (or the **…** menu → *Manage*,
then the *Options* tab). Option A's `about:debugging` card has no options
link, so use `about:addons`.

## Keep the private-data check armed

Export your profile from the options page and move the file to the repo root
as `profile.local.json` (it is gitignored). Without it, the pre-commit check
can only block the file by name and warns on every commit.

## Try Fill on a Greenhouse or Ashby application

1. `npm run build`, then **Reload** the add-on in `about:debugging`.
2. Open an application form:
   - Greenhouse: `https://job-boards.greenhouse.io/<company>/jobs/<id>`, then
     scroll to the form.
   - Ashby: `https://jobs.ashbyhq.com/<company>/<job id>/application` (the
     **Application** tab of a job).
3. Click the toolbar button (puzzle-piece menu → **Job Autofill** if it isn't
   pinned), then **Fill**.
4. Filled fields get a green outline. The popup lists what was filled (and
   from which profile field) and what was left for you, with the reason.
5. Nothing is submitted. Check the form, then fill the rest by hand.

No site permission is needed: clicking the toolbar button grants the
extension one-time access to that tab (`activeTab`). Other sites are refused.

If something looks wrong: `about:debugging` → **Inspect** shows errors from
the popup; the page's own devtools console shows errors from `content.js`.
The extension never logs profile values, so neither shows your data.
