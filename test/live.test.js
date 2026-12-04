// Cross check against the running engine: throw for real, then compare the
// parsed error.stack with the engine's structured CallSite data
// (Error.prepareStackTrace, https://v8.dev/docs/stack-trace-api). The CallSite
// API is V8 only; on other engines this file checks weaker invariants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parse } from '../src/index.js';
import { scenarios as esm } from '../scripts/capture/scenarios.mjs';
import { truth } from '../scripts/capture/callsite.mjs';

const require = createRequire(import.meta.url);
const { scenarios: cjs } = require('../scripts/capture/scenarios.cjs');
const isV8 = typeof globalThis.Bun === 'undefined' && typeof process !== 'undefined' && !!process.versions.v8;
const all = { ...esm, ...Object.fromEntries(Object.entries(cjs).map(([k, v]) => ['cjs ' + k, v])) };

async function throwFrom(fn) {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  throw new Error('did not throw');
}

for (const [name, fn] of Object.entries(all)) {
  test(`live: ${name}`, async () => {
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 50;
    try {
      const text = (await throwFrom(fn)).stack;
      const frames = parse(text);
      assert.equal(frames.length, text.split('\n').filter((l) => /^\s+at /.test(l)).length);
      if (!isV8) return;
      let sites;
      const prev = Error.prepareStackTrace;
      Error.prepareStackTrace = (err, callSites) => {
        // Array.from: errors thrown inside node:vm contexts hand over arrays from
        // that context's realm.
        sites = Array.from(callSites, (s) => truth(s));
        return String(err) + callSites.map((s) => '\n    at ' + s.toString()).join('');
      };
      try {
        await throwFrom(fn).then((e) => e.stack);
      } finally {
        Error.prepareStackTrace = prev;
      }
      // The two throws happen from different lines of this file, so compare
      // the frames that belong to the scenario itself.
      const keep = (list) => list.filter((f) => !/live\.test\.js|node:internal\/test_runner|node:async_hooks/.test(f.fileName || ''));
      // The data: URL scenario loads a fresh module per call (see scenarios.mjs).
      const same = ({ fileName, ...f }) => ({ ...f, fileName: fileName && fileName.replace(/%2F%2F\d+$/, '') });
      const got = keep(frames).map(({ raw, evalOrigin, ...f }) => same(f));
      const want = keep(sites).map(({ evalOrigin, ...f }) => same(f));
      const n = Math.min(got.length, want.length);
      assert.ok(n > 0);
      assert.deepEqual(got.slice(0, n), want.slice(0, n));
    } finally {
      Error.stackTraceLimit = limit;
    }
  });
}
