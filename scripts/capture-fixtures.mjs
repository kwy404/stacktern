// Records real stack traces from the running engine into test/fixtures.
//
//   node scripts/capture-fixtures.mjs   writes test/fixtures/captured-node.json
//   bun scripts/capture-fixtures.mjs    writes test/fixtures/captured-bun.json
//
// On V8 (Node, Deno) every scenario runs twice from the same call site: once
// with the default formatter, to record the exact error.stack text, and once
// with an Error.prepareStackTrace hook, to record the engine's own structured
// CallSite data as the expected frames. The capture fails if the hook's
// CallSite#toString() lines differ from the default text, so the expected
// frames always describe the recorded text.
//
// The repository path is replaced by a fixed placeholder (with a space in it,
// to keep that case covered). Nothing else is changed.

import { writeFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { scenarios as esm } from './capture/scenarios.mjs';
import { truth } from './capture/callsite.mjs';

const require = createRequire(import.meta.url);
const { scenarios: cjs } = require('./capture/scenarios.cjs');

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const isBun = typeof globalThis.Bun !== 'undefined';
const isWindows = process.platform === 'win32';
const placeholder = isWindows ? 'C:\\Users\\Dev User\\stacktern' : '/home/dev user/stacktern';
const placeholderUrl = pathToFileURL(placeholder).href;

const roots = new Set([root, realpathSync.native(root), realpathSync(root)]);
/** @param {string} text */
function sanitize(text) {
  if (text == null) return text;
  let out = String(text);
  for (const r of roots) {
    out = out.split(pathToFileURL(r).href).join(placeholderUrl);
    out = out.split(r).join(placeholder);
  }
  // The data: URL scenario appends a call counter so each pass loads a fresh
  // module; both passes are written with the first value.
  return out.replace(/%2F%2F\d+(?=:\d|\)|$)/gm, '%2F%2F1');
}

Error.stackTraceLimit = 50;

let sites = null;
/** @param {Error} err @param {any[]} callSites */
function hook(err, callSites) {
  sites = callSites.map((site) => truth(site, sanitize));
  return String(err) + callSites.map((s) => '\n    at ' + s.toString()).join('');
}

/** @param {() => unknown} fn */
async function capture(fn) {
  const out = {};
  for (const pass of isBun ? [0] : [0, 1]) {
    Error.prepareStackTrace = pass ? hook : undefined;
    try {
      await fn();
      throw new Error('scenario did not throw');
    } catch (error) {
      const stack = error.stack;
      if (pass) {
        out.frames = sites;
        if (stack !== out.stack) {
          const a = stack.split('\n').filter((l) => /^\s+at /.test(l)).join('\n');
          const b = out.stack.split('\n').filter((l) => /^\s+at /.test(l)).join('\n');
          if (sanitize(a) !== b) throw new Error(`formatter mismatch:\n${sanitize(a)}\n---\n${b}`);
        }
      } else {
        out.stack = sanitize(stack);
      }
    }
  }
  Error.prepareStackTrace = undefined;
  return out;
}

const engine = isBun ? `Bun ${Bun.version}` : `Node ${process.version.slice(1)}`;
const fixtures = [];
for (const [kind, list] of [['esm', esm], ['cjs', cjs]]) {
  for (const [name, fn] of Object.entries(list)) {
    if (isBun && name === 'wasmImport' && typeof WebAssembly === 'undefined') continue;
    const { stack, frames } = await capture(fn);
    fixtures.push({ name: `${kind}/${name}`, stack, ...(frames ? { frames } : {}) });
  }
}

const file = join(root, 'test', 'fixtures', isBun ? 'captured-bun.json' : 'captured-node.json');
const doc = {
  engine,
  platform: `${process.platform} ${process.arch}`,
  source: 'captured',
  note: `Recorded by scripts/capture-fixtures.mjs. The repository path is replaced by ${JSON.stringify(placeholder)}.` +
    (isBun ? '' : ' "frames" is the engine\'s own CallSite data for each stack.'),
  fixtures,
};
writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
console.log(`wrote ${fixtures.length} stacks from ${engine} to ${file}`);
