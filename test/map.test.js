import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, mapFrames } from '../src/index.js';

const stack = 'Error: x\n    at a (/dist/app.js:1:100)\n    at b (/dist/app.js:1:200)\n    at Array.map (<anonymous>)';

test('mapFrames replaces the returned fields and keeps the rest', () => {
  const frames = parse(stack);
  const out = mapFrames(frames, (frame, i) =>
    frame.fileName ? { fileName: '/src/app.ts', lineNumber: 10 + i, columnNumber: undefined, extra: 'ignored' } : null,
  );
  assert.equal(out.length, 3);
  assert.deepEqual(
    out.map((f) => [f.functionName, f.fileName, f.lineNumber, f.columnNumber]),
    [
      ['a', '/src/app.ts', 10, 100],
      ['b', '/src/app.ts', 11, 200],
      ['Array.map', null, null, null],
    ],
  );
  assert.equal(out[0].raw, frames[0].raw);
  assert.equal('extra' in out[0], false);
  assert.notEqual(out[2], frames[2], 'frames are copied');
  assert.equal(frames[0].fileName, '/dist/app.js', 'input is not mutated');
});

test('mapFrames can rename functions and set null', () => {
  const out = mapFrames(parse(stack), () => ({ functionName: 'renamed', fileName: null }));
  assert.deepEqual(out.map((f) => [f.functionName, f.fileName]), [['renamed', null], ['renamed', null], ['renamed', null]]);
});

test('mapFrames ignores non object results', () => {
  const frames = parse(stack);
  for (const r of [undefined, null, 1, 'x', true]) {
    assert.deepEqual(mapFrames(frames, () => r), frames);
  }
});

test('mapFrames returns a promise when the resolver is async', async () => {
  const frames = parse(stack);
  const result = mapFrames(frames, async (f) => (f.lineNumber ? { lineNumber: f.lineNumber + 1 } : null));
  assert.ok(result instanceof Promise);
  const out = await result;
  assert.deepEqual(out.map((f) => f.lineNumber), [2, 2, null]);
  const mixed = await mapFrames(frames, (f, i) => (i === 0 ? Promise.resolve({ lineNumber: 99 }) : null));
  assert.deepEqual(mixed.map((f) => f.lineNumber), [99, 1, null]);
  await assert.rejects(mapFrames(frames, () => Promise.reject(new Error('nope'))), /nope/);
});

test('mapFrames on an empty list', () => {
  assert.deepEqual(mapFrames([], () => assert.fail('not called')), []);
});

test('mapFrames argument errors', () => {
  assert.throws(() => mapFrames(null, () => null), { name: 'TypeError', message: 'stacktern: mapFrames() expects an array of frames, got null' });
  assert.throws(() => mapFrames([], 'x'), { name: 'TypeError', message: 'stacktern: mapFrames() expects a resolver function, got string' });
  assert.throws(() => mapFrames(['x'], () => null), { message: 'stacktern: mapFrames() frame 0 must be an object, got string' });
});
