#!/usr/bin/env node
// Blocks private profile data from entering git. Run by the git hooks:
//   node scripts/check-private.mjs --staged             (pre-commit)
//   node scripts/check-private.mjs --commit-msg <file>  (commit-msg)
//
// It never prints a private value: only file paths, line numbers and field
// labels. Exit code 1 blocks the commit.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PROFILE_FILENAME,
  blockedPaths,
  collectSecrets,
  commitMessageLines,
  findLeaks,
  parseAddedLines,
} from './private-check/lib.mjs';

function git(args) {
  return execFileSync('git', ['-c', 'core.quotePath=false', ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function say(msg) {
  process.stderr.write(`[private-check] ${msg}\n`);
}

/** Returns { secrets } or { error }. Never includes file content in errors. */
function loadSecrets(root) {
  const path = join(root, PROFILE_FILENAME);
  if (!existsSync(path)) return { missing: true, secrets: [] };
  try {
    return { secrets: collectSecrets(JSON.parse(readFileSync(path, 'utf8'))) };
  } catch {
    // Don't print the exception: JSON.parse errors quote part of the input.
    return { error: `${PROFILE_FILENAME} exists but could not be read as JSON.` };
  }
}

function main(argv) {
  const mode = argv[0];
  if (mode !== '--staged' && mode !== '--commit-msg') {
    say('usage: check-private.mjs --staged | --commit-msg <file>');
    return 2;
  }

  const root = git(['rev-parse', '--show-toplevel']).trim();
  let failed = false;

  // 1. The profile file itself, by name. Works even if it's missing locally.
  if (mode === '--staged') {
    const staged = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'])
      .split('\0')
      .filter(Boolean);
    for (const p of blockedPaths(staged)) {
      say(`BLOCKED: ${p} must never be committed. Unstage it: git restore --staged "${p}"`);
      failed = true;
    }
  }

  // 2. Values from the profile, anywhere in what is being committed.
  const loaded = loadSecrets(root);
  if (loaded.error) {
    say(`BLOCKED: ${loaded.error} Fix the file so the check can run.`);
    return 1;
  }
  // Both hooks run on every commit; warn from pre-commit only, so it shows once.
  if (loaded.missing && mode === '--staged') {
    say(`WARNING: ${PROFILE_FILENAME} not found in the repo root, so this check`);
    say('cannot see your email, phone or saved answers. It protects nothing until');
    say('you export your profile there from the options page.');
  }

  let lines;
  if (mode === '--staged') {
    const diff = git([
      'diff', '--cached', '-U0', '--no-color', '--no-ext-diff', '--no-textconv',
      '--diff-filter=ACMR',
    ]);
    // The profile file is already blocked by name above; don't also list
    // every line of it.
    lines = parseAddedLines(diff).filter((l) => blockedPaths([l.file]).length === 0);
  } else {
    lines = commitMessageLines(readFileSync(argv[1], 'utf8'));
  }

  for (const f of findLeaks(lines, loaded.secrets)) {
    say(`BLOCKED: ${f.file}:${f.line} contains your ${f.label} from ${PROFILE_FILENAME}`);
    failed = true;
  }

  if (failed) say('Commit stopped. Nothing private was printed above.');
  return failed ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
