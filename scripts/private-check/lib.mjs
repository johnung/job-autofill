// Pure helpers for the private-data check. No file or git access here.
//
// Golden rule for this file: nothing it returns contains a private value.
// A finding is only { file, line, label }, where label is a field name such
// as "email" or "answers[1]". The secret "needles" stay inside this module's
// callers and are never formatted for output.

export const PROFILE_FILENAME = 'profile.local.json';

// Shorter phone digit runs would match ordinary numbers (years, IDs).
const MIN_PHONE_DIGITS = 7;
// Shorter answer fragments ("Yes", "2 weeks") are not private and would
// cause false alarms.
const MIN_ANSWER_CHARS = 20;

/** Lower-case and collapse whitespace so formatting changes don't hide a match. */
export function normalizeText(s) {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Turn a parsed profile into the list of things to look for.
 * Covered: email, phone, saved answers. Deliberately not covered: name,
 * city, public links (they are public, and the name is in LICENSE/README).
 */
export function collectSecrets(profile) {
  const secrets = [];
  if (!profile || typeof profile !== 'object') return secrets;

  if (typeof profile.email === 'string' && profile.email.trim() !== '') {
    secrets.push({ label: 'email', kind: 'text', needle: normalizeText(profile.email) });
  }

  if (typeof profile.phone === 'string') {
    const digits = profile.phone.replace(/\D/g, '');
    // Compare the last 10 digits so "+1 212..." and "(212) ..." both match.
    const national = digits.length > 10 ? digits.slice(-10) : digits;
    if (national.length >= MIN_PHONE_DIGITS) {
      secrets.push({ label: 'phone', kind: 'digits', needle: national });
    }
  }

  if (Array.isArray(profile.answers)) {
    profile.answers.forEach((entry, i) => {
      if (!entry || typeof entry.answer !== 'string') return;
      const label = `answers[${i}]`;
      // Look for the whole answer and for each sentence, so pasting part of
      // an answer is caught too.
      const pieces = [entry.answer, ...entry.answer.split(/[.!?\n]+/)];
      const seen = new Set();
      for (const piece of pieces) {
        const needle = normalizeText(piece);
        if (needle.length < MIN_ANSWER_CHARS || seen.has(needle)) continue;
        seen.add(needle);
        secrets.push({ label, kind: 'text', needle });
      }
    });
  }

  return secrets;
}

// A run of digits that may contain phone punctuation: +1 (212) 555-0199
const PHONE_RUN = /\+?\d[\d\s().\-]{5,}\d/g;

function lineContains(text, secret) {
  if (secret.kind === 'digits') {
    for (const run of text.match(PHONE_RUN) ?? []) {
      if (run.replace(/\D/g, '').includes(secret.needle)) return true;
    }
    return false;
  }
  return normalizeText(text).includes(secret.needle);
}

/**
 * lines: [{ file, line, text }]  ->  findings: [{ file, line, label }]
 * One finding per (file, line, label).
 */
export function findLeaks(lines, secrets) {
  const findings = [];
  const seen = new Set();
  for (const { file, line, text } of lines) {
    for (const secret of secrets) {
      const key = `${file}\0${line}\0${secret.label}`;
      if (seen.has(key) || !lineContains(text, secret)) continue;
      seen.add(key);
      findings.push({ file, line, label: secret.label });
    }
  }
  return findings;
}

/**
 * Parse `git diff --cached -U0` output into the lines being added.
 * "diff --git" at column 0 can only be a header: content lines always start
 * with "+", "-" or " ", so a file that contains that text can't confuse this.
 */
export function parseAddedLines(diff) {
  const out = [];
  let file = null;
  let inHunk = false;
  let lineNo = 0;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('diff --git ')) {
      file = null;
      inHunk = false;
    } else if (!inHunk && raw.startsWith('+++ ')) {
      const target = raw.slice(4);
      file = target === '/dev/null' ? null : target.replace(/^b\//, '');
    } else if (raw.startsWith('@@')) {
      const m = raw.match(/\+(\d+)/);
      lineNo = m ? Number(m[1]) : 0;
      inHunk = true;
    } else if (inHunk && raw.startsWith('+') && file) {
      out.push({ file, line: lineNo, text: raw.slice(1) });
      lineNo += 1;
    }
  }
  return out;
}

/** Commit message lines, minus git's "#" comments and the verbose diff. */
export function commitMessageLines(message) {
  const out = [];
  const lines = message.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    if (text.startsWith('# ------------------------ >8')) break;
    if (text.startsWith('#')) continue;
    out.push({ file: 'commit message', line: i + 1, text });
  }
  return out;
}

/** Staged paths that are the profile file, in any folder. */
export function blockedPaths(paths) {
  return paths.filter((p) => p.split('/').pop() === PROFILE_FILENAME);
}
