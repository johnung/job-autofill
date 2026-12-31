// Project rules turned into tests: if one fails, a "never" rule was broken.
import * as esbuild from 'esbuild';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.ts'))
    .map((e) => relative(root, join(e.parentPath, e.name)));
}

/** Code lines only: comments may mention a forbidden API to explain why it's absent. */
function codeLines(file: string): { line: number; text: string }[] {
  return readFileSync(join(root, file), 'utf8')
    .split('\n')
    .map((text, i) => ({ line: i + 1, text }))
    .filter(({ text }) => !/^\s*(\/\/|\*|\/\*)/.test(text));
}

function offenders(files: string[], patterns: RegExp[]): string[] {
  return files.flatMap((file) =>
    codeLines(file)
      .filter(({ text }) => patterns.some((p) => p.test(text)))
      .map(({ line, text }) => `${file}:${line}: ${text.trim()}`),
  );
}

describe('no network requests', () => {
  it('src/ uses no network APIs', () => {
    const NETWORK = [
      /\bfetch\s*\(/,
      /\bXMLHttpRequest\b/,
      /\bWebSocket\b/,
      /\bEventSource\b/,
      /\bsendBeacon\b/,
      /\bRTCPeerConnection\b/,
      /\bnew\s+Image\s*\(/,
      /\.src\s*=/,
      /\bimportScripts\b/,
      /\bimport\s*\(/, // dynamic import could load remote code
    ];
    expect(offenders(sourceFiles('src'), NETWORK)).toEqual([]);
  });

  it('the manifest CSP blocks network connections from extension pages', () => {
    const base = JSON.parse(readFileSync(join(root, 'manifest/base.json'), 'utf8'));
    expect(base.content_security_policy.extension_pages).toMatch(/connect-src 'none'/);
  });
});

describe('no logging', () => {
  it('src/ never calls console.*', () => {
    expect(offenders(sourceFiles('src'), [/\bconsole\./])).toEqual([]);
  });
});

describe('never submits or navigates', () => {
  it('page-side code never clicks, submits or fakes key presses', () => {
    const files = [...sourceFiles('src/content'), ...sourceFiles('src/adapters'), ...sourceFiles('src/match')];
    const ACTIONS = [
      /\.click\s*\(/,
      /\.submit\s*\(/,
      /\.requestSubmit\s*\(/,
      /new\s+(MouseEvent|PointerEvent|KeyboardEvent|SubmitEvent)\b/,
      /\blocation\s*(\.|=)/,
      /\.focus\s*\(/,
    ];
    expect(offenders(files, ACTIONS)).toEqual([]);
  });
});

describe('the content script never contains profile code', () => {
  it('content.js bundles nothing from profile/, match/, popup/ or platform', async () => {
    const result = await esbuild.build({
      entryPoints: [join(root, 'src/content/index.ts')],
      bundle: true,
      write: false,
      metafile: true,
      logLevel: 'silent',
    });
    const inputs = Object.keys(result.metafile.inputs);
    expect(inputs.length).toBeGreaterThan(0);
    expect(inputs.filter((p) => /src\/(profile|match|popup|options)\/|src\/platform\.ts/.test(p))).toEqual([]);
  });
});

describe('manifest stays minimal', () => {
  const base = JSON.parse(readFileSync(join(root, 'manifest/base.json'), 'utf8'));
  const firefox = JSON.parse(readFileSync(join(root, 'manifest/firefox.json'), 'utf8'));

  it('asks only for storage, activeTab and scripting', () => {
    expect([...base.permissions].sort()).toEqual(['activeTab', 'scripting', 'storage']);
  });

  it('has no host permissions, always-on content scripts or background script', () => {
    for (const m of [base, firefox]) {
      for (const key of ['host_permissions', 'optional_host_permissions', 'content_scripts', 'background']) {
        expect(m).not.toHaveProperty(key);
      }
    }
  });

  it('declares that it collects no data', () => {
    expect(firefox.browser_specific_settings.gecko.data_collection_permissions).toEqual({ required: ['none'] });
  });
});
