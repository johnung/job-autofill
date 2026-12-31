// Tests for the private-data guard. Every value here is fake.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  blockedPaths,
  collectSecrets,
  commitMessageLines,
  findLeaks,
  parseAddedLines,
} from '../scripts/private-check/lib.mjs';

const FAKE = {
  version: 1,
  firstName: 'Testy',
  lastName: 'McFakerson',
  email: 'Testy.Fake@example.org',
  phone: '+1 (212) 555-0142',
  city: 'Faketown',
  links: { github: 'https://github.com/testy-fake' },
  answers: [
    { question: 'Why us?', answer: 'I admire the fake widget team. Also the purple office walls!' },
    { question: 'Notice?', answer: 'Two weeks' },
  ],
};

const line = (text: string) => [{ file: 'a.txt', line: 1, text }];
const secrets = collectSecrets(FAKE);
const labelsFor = (text: string) => findLeaks(line(text), secrets).map((f) => f.label);

describe('collectSecrets / findLeaks', () => {
  it('catches the email regardless of case', () => {
    expect(labelsFor('contact: testy.fake@EXAMPLE.org')).toEqual(['email']);
  });

  it('catches the phone in other formats', () => {
    expect(labelsFor('call 212.555.0142')).toEqual(['phone']);
    expect(labelsFor('tel:+12125550142')).toEqual(['phone']);
    expect(labelsFor('(212) 555 0142')).toEqual(['phone']);
  });

  it('does not flag unrelated numbers', () => {
    expect(labelsFor('2125 is a year, 555 is a number, 0142 too')).toEqual([]);
  });

  it('catches a whole saved answer and a single sentence of it', () => {
    expect(labelsFor('I admire the fake widget team. Also the purple office walls!')).toEqual([
      'answers[0]',
    ]);
    expect(labelsFor('// also the   PURPLE office walls')).toEqual(['answers[0]']);
  });

  it('ignores short answers, name, city and public links by design', () => {
    expect(labelsFor('Two weeks')).toEqual([]);
    expect(labelsFor('Testy McFakerson of Faketown')).toEqual([]);
    expect(labelsFor('https://github.com/testy-fake')).toEqual([]);
  });

  it('tolerates a partial or malformed profile', () => {
    expect(collectSecrets(null)).toEqual([]);
    expect(collectSecrets({ answers: [null, { answer: 5 }], phone: '12' })).toEqual([]);
  });

  it('never puts a secret value in a finding', () => {
    const findings = findLeaks(line(`${FAKE.email} ${FAKE.phone}`), secrets);
    expect(JSON.stringify(findings)).not.toMatch(/testy\.fake|555/i);
  });
});

describe('parseAddedLines', () => {
  it('reports added lines with their new line numbers and skips removals', () => {
    const diff = [
      'diff --git a/x.ts b/x.ts',
      '--- a/x.ts',
      '+++ b/x.ts',
      '@@ -3,0 +4,2 @@',
      '+first',
      '+second',
      '@@ -9 +10 @@',
      '-old',
      '+new',
      'diff --git a/gone.ts b/gone.ts',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-bye',
    ].join('\n');
    expect(parseAddedLines(diff)).toEqual([
      { file: 'x.ts', line: 4, text: 'first' },
      { file: 'x.ts', line: 5, text: 'second' },
      { file: 'x.ts', line: 10, text: 'new' },
    ]);
  });

  it('treats a "++ " content line inside a hunk as content, not a header', () => {
    const diff = ['diff --git a/n.md b/n.md', '+++ b/n.md', '@@ -0,0 +1 @@', '+++ b/evil'].join('\n');
    expect(parseAddedLines(diff)).toEqual([{ file: 'n.md', line: 1, text: '++ b/evil' }]);
  });
});

describe('commitMessageLines / blockedPaths', () => {
  it('drops git comments and everything below the scissors line', () => {
    const msg = 'Subject\n# a comment\nbody\n# ------------------------ >8 ------------------------\n+diff';
    expect(commitMessageLines(msg).map((l) => l.text)).toEqual(['Subject', 'body']);
  });

  it('blocks the profile file in any folder, and only that name', () => {
    expect(blockedPaths(['profile.local.json', 'a/b/profile.local.json', 'profile.example.json'])).toEqual([
      'profile.local.json',
      'a/b/profile.local.json',
    ]);
  });
});

// End to end: a throwaway repo using this project's real hooks.
describe('git hooks (integration)', () => {
  const hooksDir = resolve(__dirname, '../.githooks');
  let repo: string;

  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: repo,
      encoding: 'utf8',
    });

  const commit = (message: string) => {
    const r = spawnSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '-m', message],
      { cwd: repo, encoding: 'utf8' },
    );
    return { status: r.status, output: `${r.stdout}${r.stderr}` };
  };

  const expectNoSecretsIn = (output: string) => {
    expect(output.toLowerCase()).not.toContain(FAKE.email.toLowerCase());
    expect(output).not.toMatch(/555.?0142/);
    expect(output.toLowerCase()).not.toContain('purple office');
  };

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'private-check-'));
    git('init', '-q');
    git('config', 'core.hooksPath', hooksDir);
    writeFileSync(join(repo, 'profile.local.json'), JSON.stringify(FAKE));
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('allows a clean commit', () => {
    writeFileSync(join(repo, 'ok.txt'), 'nothing private here\n');
    git('add', 'ok.txt');
    expect(commit('Add ok file').status).toBe(0);
  });

  it('blocks a force-added profile.local.json', () => {
    git('add', '-f', 'profile.local.json');
    const r = commit('oops');
    expect(r.status).not.toBe(0);
    expect(r.output).toContain('profile.local.json must never be committed');
    expectNoSecretsIn(r.output);
  });

  it('blocks a file containing the email, phone or an answer, naming only the field', () => {
    writeFileSync(join(repo, 'notes.md'), `hi\nmail ${FAKE.email}\n212-555-0142\nquote: Also the purple office walls!\n`);
    git('add', 'notes.md');
    const r = commit('Add notes');
    expect(r.status).not.toBe(0);
    expect(r.output).toContain('notes.md:2 contains your email');
    expect(r.output).toContain('notes.md:3 contains your phone');
    expect(r.output).toContain('notes.md:4 contains your answers[0]');
    expectNoSecretsIn(r.output);
  });

  it('blocks a private value in the commit message', () => {
    writeFileSync(join(repo, 'ok.txt'), 'fine\n');
    git('add', 'ok.txt');
    const r = commit(`Fix form for ${FAKE.email}`);
    expect(r.status).not.toBe(0);
    expect(r.output).toContain('commit message:1 contains your email');
    expectNoSecretsIn(r.output);
  });

  it('warns, but allows the commit, when profile.local.json is missing', () => {
    rmSync(join(repo, 'profile.local.json'));
    writeFileSync(join(repo, 'ok.txt'), 'fine\n');
    git('add', 'ok.txt');
    const r = commit('Add ok');
    expect(r.status).toBe(0);
    // Once, not once per hook.
    expect(r.output.match(/WARNING: profile\.local\.json not found/g)).toHaveLength(1);
  });

  it('fails closed on an unreadable profile without echoing its content', () => {
    writeFileSync(join(repo, 'profile.local.json'), `{"email": "${FAKE.email}", oops`);
    writeFileSync(join(repo, 'ok.txt'), 'fine\n');
    git('add', 'ok.txt');
    const r = commit('Add ok');
    expect(r.status).not.toBe(0);
    expect(r.output).toContain('could not be read as JSON');
    expectNoSecretsIn(r.output);
  });
});
