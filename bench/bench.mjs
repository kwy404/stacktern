// Speed benchmarks. Plain node script: warm up, then several timed runs, and
// report the median.
//
//   node bench/bench.mjs [--compare=/scratch/dir/with/node_modules]
//
// Competitors are never dependencies of this package: install them in a
// scratch directory (npm i error-stack-parser stacktrace-parser source-map-js)
// and pass its path.
import * as nodeModule from 'node:module';
import { createSourceMapResolver, parse } from '../src/index.js';
import { corpus, loadCompetitors } from './corpus.mjs';

const RUNS = 7;
const MIN_MS = 300;

function measure(fn) {
  // Warm up, and find an iteration count that takes about MIN_MS.
  let iterations = 1;
  for (;;) {
    const t = performance.now();
    for (let i = 0; i < iterations; i++) fn();
    if (performance.now() - t > MIN_MS / 4) break;
    iterations *= 2;
  }
  const rates = [];
  for (let r = 0; r < RUNS; r++) {
    const t = performance.now();
    for (let i = 0; i < iterations; i++) fn();
    rates.push(iterations / ((performance.now() - t) / 1000));
  }
  rates.sort((a, b) => a - b);
  return rates[RUNS >> 1];
}

const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : n.toFixed(0));
function table(title, rows) {
  const best = Math.max(...rows.map((r) => r[1]));
  console.log(`\n${title}\n`);
  console.log('| library | ops/s | relative |');
  console.log('| --- | ---: | ---: |');
  for (const [name, ops] of rows) console.log(`| ${name} | ${fmt(ops)} | ${(ops / best).toFixed(2)}x |`);
}

const competitors = await loadCompetitors();
const all = corpus.map((c) => c.stack);
const v8 = corpus.filter((c) => /Node|Chrome|Deno/.test(c.group)).map((c) => c.stack);
const node = corpus.find((c) => c.name === 'esm/asyncChain').stack;
const at = corpus.filter((c) => /Firefox|Safari/.test(c.group)).map((c) => c.stack);

const parsers = [['stacktern', (s) => parse(s)], ...competitors.map((c) => [c.name, c.parse])];
const tryAll = (fn, list) => () => {
  for (const s of list) {
    try {
      fn(s);
    } catch {
      // Count the attempt even if a parser throws (error-stack-parser throws on an empty stack).
    }
  }
};

console.log(`Node ${process.version}, ${process.platform} ${process.arch}, ${(await import('node:os')).cpus()[0].model.trim()}`);
table(`One Node stack (${node.split('\n').length - 1} frames)`, parsers.map(([n, f]) => [n, measure(() => f(node))]));
table(`V8 corpus (${v8.length} stacks, Node, Chrome and Deno)`, parsers.map(([n, f]) => [n, measure(tryAll(f, v8))]));
table(`Firefox and Safari corpus (${at.length} stacks)`, parsers.map(([n, f]) => [n, measure(tryAll(f, at))]));
table(`Whole corpus (${all.length} stacks)`, parsers.map(([n, f]) => [n, measure(tryAll(f, all))]));

// Source map lookups against node:module's native SourceMap and source-map-js.
const segs = [];
for (let line = 0; line < 2000; line++) {
  const row = [];
  for (let c = 0; c < 40; c++) row.push(c === 0 ? 'AAAA' : 'IACA');
  segs.push(row.join(','));
}
const map = { version: 3, sources: ['src/app.ts'], names: [], mappings: segs.join(';') };
const queries = Array.from({ length: 1000 }, (_, i) => ({ lineNumber: 1 + ((i * 37) % 2000), columnNumber: 1 + ((i * 13) % 160) }));
const resolve = createSourceMapResolver(map);
const lookups = [['stacktern createSourceMapResolver', () => queries.forEach((q) => resolve(q))]];
if (nodeModule.SourceMap) {
  const sm = new nodeModule.SourceMap(map);
  lookups.push(['node:module SourceMap (native)', () => queries.forEach((q) => sm.findEntry(q.lineNumber - 1, q.columnNumber - 1))]);
}
const dir = process.env.STACKTERN_COMPARE_DIR || process.argv.find((a) => a.startsWith('--compare='))?.slice(10);
if (dir) {
  try {
    const req = nodeModule.createRequire(dir.replace(/[\\/]?$/, '/'));
    const { SourceMapConsumer } = req('source-map-js');
    const version = req('source-map-js/package.json').version;
    const consumer = new SourceMapConsumer(map);
    lookups.push([`source-map-js ${version}`, () => queries.forEach((q) => consumer.originalPositionFor({ line: q.lineNumber, column: q.columnNumber - 1 }))]);
  } catch (e) {
    console.error(`source-map-js not loaded: ${e.message}`);
  }
}
table('Source map: 1000 lookups in an 80,000 segment map', lookups.map(([n, f]) => [n, measure(f)]));
