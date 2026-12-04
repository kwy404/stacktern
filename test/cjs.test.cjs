// The CommonJS build (dist/index.cjs, made by `npm run build`) exposes the same API.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const cjs = require('../dist/index.cjs');
const pkg = require('stacktern');

test('require() loads the CommonJS build with every export', () => {
  assert.deepEqual(Object.keys(cjs).sort(), ['createSourceMapResolver', 'format', 'mapFrames', 'parse', 'parseFrame']);
  assert.equal(pkg.parse, cjs.parse, 'the package exports map points require at dist/index.cjs');
});

test('the CommonJS build parses and formats', () => {
  const frames = cjs.parse('Error: x\n    at run (C:\\app\\index.js:3:9)');
  assert.equal(frames[0].functionName, 'run');
  assert.equal(frames[0].fileName, 'C:\\app\\index.js');
  assert.equal(cjs.format(frames), '    at run (C:\\app\\index.js:3:9)');
});

test('ESM and CommonJS builds agree', async () => {
  const esm = await import('../src/index.js');
  const stack = new Error('same').stack;
  assert.deepEqual(cjs.parse(stack), esm.parse(stack));
});
