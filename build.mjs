// Builds the extension into dist/<target>/.
//   node build.mjs            -> dist/firefox
//   node build.mjs --watch    -> rebuild on every change
// A Chrome target is added in M5: it only needs manifest/chrome.json.

import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const target = 'firefox';
const outdir = `dist/${target}`;
const watch = process.argv.includes('--watch');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function writeManifest() {
  // Top-level merge: each browser file only adds or replaces whole keys.
  const manifest = {
    ...readJson('manifest/base.json'),
    ...readJson(`manifest/${target}.json`),
    version: readJson('package.json').version,
  };
  writeFileSync(`${outdir}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
}

function copyStatic() {
  for (const file of ['options/options.html', 'options/options.css', 'popup/popup.html', 'popup/popup.css']) {
    cpSync(`src/${file}`, `${outdir}/${file.split('/').pop()}`);
  }
}

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });
writeManifest();
copyStatic();

const options = {
  entryPoints: {
    options: 'src/options/options.ts',
    popup: 'src/popup/popup.ts',
    content: 'src/content/index.ts',
  },
  outdir,
  bundle: true, // inline our imports: extension pages can't load bare npm imports
  format: 'iife', // one self-contained script per page
  target: 'firefox140',
  sourcemap: 'linked',
  logLevel: 'info',
  plugins: [
    {
      // Recopy the manifest and HTML/CSS after every rebuild. esbuild only
      // watches files our TypeScript imports, so in watch mode an HTML-only
      // edit shows up after the next TypeScript save (or a fresh build).
      name: 'static-files',
      setup(build) {
        build.onEnd(() => {
          writeManifest();
          copyStatic();
        });
      },
    },
  ],
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
