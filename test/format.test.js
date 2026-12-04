import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, parseFrame, format } from '../src/index.js';

const f = (over) => ({
  functionName: null,
  fileName: null,
  lineNumber: null,
  columnNumber: null,
  isNative: false,
  isEval: false,
  isAsync: false,
  isConstructor: false,
  evalOrigin: null,
  raw: '',
  ...over,
});

test('format writes V8 lines by default', () => {
  const frames = [
    f({ functionName: 'load', fileName: '/app/a.js', lineNumber: 3, columnNumber: 9 }),
    f({ fileName: '/app/b.js', lineNumber: 7, columnNumber: 1 }),
    f({ functionName: 'Widget', fileName: '/app/c.js', lineNumber: 1, columnNumber: 2, isConstructor: true }),
    f({ fileName: '/app/c.js', lineNumber: 1, columnNumber: 2, isConstructor: true }),
    f({ functionName: 'main', fileName: '/app/d.js', lineNumber: 4, columnNumber: 5, isAsync: true }),
    f({ fileName: '/app/d.js', lineNumber: 4, isAsync: true }),
    f({ functionName: 'Array.map', isNative: true }),
    f({ functionName: 'mystery' }),
    f({ functionName: 'onlyFile', fileName: '/app/e.js' }),
  ];
  assert.equal(
    format(frames),
    [
      '    at load (/app/a.js:3:9)',
      '    at /app/b.js:7:1',
      '    at new Widget (/app/c.js:1:2)',
      '    at new <anonymous> (/app/c.js:1:2)',
      '    at async main (/app/d.js:4:5)',
      '    at async /app/d.js:4',
      '    at Array.map (native)',
      '    at mystery (unknown location)',
      '    at onlyFile (/app/e.js)',
    ].join('\n'),
  );
});

test('format writes V8 eval origins, nested ones included', () => {
  const line = '    at eval (eval at <anonymous> (eval at run (/a.js:4:18)), <anonymous>:1:7)';
  assert.equal(format([parseFrame(line)]), line);
  const sm = parseFrame('@https://x/app.js line 7 > eval:1:1');
  assert.equal(format([sm]), '    at eval at <anonymous> (https://x/app.js:7), https://x/app.js line 7 > eval:1:1');
  const noFile = f({ functionName: 'g', isEval: true, evalOrigin: { functionName: null, fileName: null, lineNumber: null, columnNumber: null, evalOrigin: null } });
  assert.equal(format([noFile]), '    at g (eval at <anonymous> (<anonymous>))');
});

test('header option and empty input', () => {
  assert.equal(format([], { header: 'Error: boom' }), 'Error: boom');
  assert.equal(format([]), '');
  assert.equal(format([f({ fileName: '/a.js', lineNumber: 1, columnNumber: 1 })], { header: 'TypeError: x' }), 'TypeError: x\n    at /a.js:1:1');
});

test('format writes SpiderMonkey lines', () => {
  const frames = [
    f({ functionName: 'load', fileName: 'https://x/app.js', lineNumber: 10, columnNumber: 11 }),
    f({ functionName: 'handler', fileName: 'https://x/app.js', lineNumber: 14, columnNumber: 9, isAsync: true }),
    f({ fileName: 'https://x/app.js', lineNumber: 21 }),
    f({ functionName: 'forEach', isNative: true }),
    parseFrame('@https://x/app.js line 7 > eval line 1 > eval:1:1'),
    parseFrame('    at inner (eval at run (https://x/app.js:9:19), <anonymous>:1:26)'),
    parseFrame('    at eval (eval at <anonymous> (eval at run (https://x/app.js:10:25)), <anonymous>:1:7)'),
    f({ functionName: 'loose', isEval: true, evalOrigin: { functionName: null, fileName: 'https://x/app.js', lineNumber: null, columnNumber: null, evalOrigin: null }, lineNumber: 1, columnNumber: 1 }),
  ];
  assert.equal(
    format(frames, { runtime: 'firefox' }),
    [
      'load@https://x/app.js:10:11',
      'async*handler@https://x/app.js:14:9',
      '@https://x/app.js:21',
      'forEach@',
      '@https://x/app.js line 7 > eval line 1 > eval:1:1',
      'inner@https://x/app.js line 9 > eval:1:26',
      'eval@https://x/app.js line 10 > eval > eval:1:7',
      'loose@https://x/app.js > eval:1:1',
    ].join('\n'),
  );
});

test('format writes JavaScriptCore lines', () => {
  const frames = [
    f({ functionName: 'fetchUser', fileName: 'https://x/api.js', lineNumber: 22, columnNumber: 24, isAsync: true }),
    f({ fileName: 'https://x/app.js', lineNumber: 5, columnNumber: 30 }),
    f({ functionName: 'forEach', isNative: true }),
    f({ isNative: true }),
    f({ functionName: 'global code', fileName: 'https://x/app.js', lineNumber: 9, columnNumber: 12 }),
  ];
  assert.equal(
    format(frames, { runtime: 'jsc' }),
    ['fetchUser@https://x/api.js:22:24', '@https://x/app.js:5:30', 'forEach@[native code]', '@[native code]', 'global code@https://x/app.js:9:12'].join('\n'),
  );
  assert.equal(format(frames, { runtime: 'safari' }), format(frames, { runtime: 'webkit' }));
});

test('format accepts partial frames', () => {
  assert.equal(format([{ fileName: '/a.js', lineNumber: 2 }]), '    at /a.js:2');
  assert.equal(format([{}]), '    at unknown location');
  assert.equal(format([{}], { runtime: 'firefox' }), '@');
});

test('format argument errors', () => {
  assert.throws(() => format('x'), { name: 'TypeError', message: 'stacktern: format() expects an array of frames, got string' });
  assert.throws(() => format([null]), { name: 'TypeError', message: 'stacktern: format() frame 0 must be an object, got null' });
  assert.throws(() => format([1]), { message: /frame 0 must be an object, got number/ });
  assert.throws(() => format([], { runtime: 'auto' }), { name: 'RangeError', message: /unknown runtime "auto", expected one of v8, node/ });
  assert.throws(() => format([], { header: 1 }), { name: 'TypeError', message: 'stacktern: format() header must be a string, got number' });
  assert.throws(() => format([], 'v8'), { name: 'TypeError', message: 'stacktern: format() options must be an object, got string' });
});

test('converting a real stack between engines keeps names and positions', () => {
  const frames = parse(new Error('x'));
  for (const runtime of ['v8', 'jsc', 'spidermonkey']) {
    const again = parse(format(frames, { runtime }));
    assert.deepEqual(
      again.map((g) => [g.functionName, g.fileName, g.lineNumber, g.columnNumber]),
      frames.map((g) => [g.functionName, g.fileName, g.lineNumber, g.columnNumber]),
      runtime,
    );
  }
});
