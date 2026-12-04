import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, parseFrame } from '../src/index.js';

const pick = (f, ...keys) => Object.fromEntries(keys.map((k) => [k, f[k]]));

test('parse accepts an Error, an error-like object or a string', () => {
  const err = new Error('boom');
  const frames = parse(err);
  assert.ok(frames.length > 0);
  assert.deepEqual(parse(err.stack), frames);
  assert.deepEqual(parse({ stack: err.stack }), frames);
  const fn = () => {};
  fn.stack = '    at x (a.js:1:2)';
  assert.equal(parse(fn).length, 1);
});

test('parse returns [] when there is no string stack', () => {
  assert.deepEqual(parse({}), []);
  assert.deepEqual(parse({ stack: 42 }), []);
  const e = new Error('x');
  e.stack = undefined;
  assert.deepEqual(parse(e), []);
  assert.deepEqual(parse(''), []);
  assert.deepEqual(parse('Error: only a message'), []);
});

test('parse rejects other inputs with a TypeError', () => {
  for (const bad of [undefined, null, 1, true, Symbol('s'), 10n]) {
    assert.throws(() => parse(bad), { name: 'TypeError', message: /^stacktern: parse\(\) expects a stack string or an Error, got / });
  }
  assert.throws(() => parse(null), { message: /got null$/ });
});

test('runtime option: validation and aliases', () => {
  assert.throws(() => parse('', { runtime: 'netscape' }), { name: 'RangeError', message: /unknown runtime "netscape", expected one of auto, v8, node/ });
  assert.throws(() => parse('', { runtime: 3 }), RangeError);
  assert.throws(() => parse('', 'v8'), { name: 'TypeError', message: 'stacktern: parse() options must be an object, got string' });
  assert.deepEqual(parse('', {}), []);
  assert.deepEqual(parse('', null), []);
  for (const r of ['auto', 'V8', 'node', 'chrome', 'deno', 'edge', 'bun', 'jsc', 'javascriptcore', 'safari', 'webkit', 'spidermonkey', 'firefox', 'gecko']) {
    assert.doesNotThrow(() => parse('', { runtime: r }), r);
  }
});

test('runtime option forces a format', () => {
  const mixed = 'foo@http://a/x.js:1:2\n    at bar (http://a/y.js:3:4)';
  assert.deepEqual(parse(mixed).map((f) => f.functionName), ['bar']);
  assert.deepEqual(parse(mixed, { runtime: 'firefox' }).map((f) => f.functionName), ['foo']);
  assert.deepEqual(parse(mixed, { runtime: 'safari' }).map((f) => f.functionName), ['foo']);
  assert.deepEqual(parse(mixed, { runtime: 'chrome' }).map((f) => f.functionName), ['bar']);
});

test('V8 mode ignores the message even when it looks like a frame', () => {
  const stack = 'Error: mail user@example.com:25 failed\n  multi line @ message\n    at send (/srv/mail.js:10:3)';
  const frames = parse(stack);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].functionName, 'send');
});

test('CRLF line endings and trailing spaces', () => {
  const frames = parse('Error: x\r\n    at a (/x.js:1:2)  \r\n    at b (/y.js:3:4)\r\n');
  assert.deepEqual(frames.map((f) => pick(f, 'functionName', 'fileName', 'lineNumber')), [
    { functionName: 'a', fileName: '/x.js', lineNumber: 1 },
    { functionName: 'b', fileName: '/y.js', lineNumber: 3 },
  ]);
  assert.equal(frames[0].raw, '    at a (/x.js:1:2)  ');
  assert.equal(parseFrame('a@/x.js:1:2\r').fileName, '/x.js');
});

test('Node notes and inspect output lines are skipped', () => {
  const stack = [
    'Error: outer',
    '    at main (/app/index.js:4:9)',
    '    ... 3 lines matching cause stack trace ...',
    '  [cause]: Error: inner',
    '    at node:internal/main/run_main_module:28:49 {',
  ].join('\n');
  const frames = parse(stack);
  assert.equal(frames.length, 2);
  assert.equal(frames[1].fileName, 'node:internal/main/run_main_module:28:49 {');
});

test('V8 prose lines that start with "at" are not frames', () => {
  assert.equal(parseFrame('    at least one item failed'), null);
  assert.equal(parseFrame('    at all'), null);
  assert.equal(parseFrame('    at foo (a(b)'), null);
  assert.equal(parseFrame('    at foo (a) b)'), null);
  assert.equal(parseFrame('    at'), null);
  assert.equal(parseFrame('    attempt (/a.js:1:2)'), null);
  assert.equal(parse('Error: x\n    at least once\n    at f (/a.js:1:2)').length, 1);
  assert.equal(parseFrame('    at /srv/app').fileName, '/srv/app');
  assert.equal(parseFrame('    at C:\\app\\x').fileName, 'C:\\app\\x');
});

test('parseFrame validates its input', () => {
  assert.throws(() => parseFrame(), { name: 'TypeError', message: 'stacktern: parseFrame() expects a string, got undefined' });
  assert.throws(() => parseFrame(['x']), { message: /got array$/ });
  assert.equal(parseFrame(''), null);
  assert.equal(parseFrame('   '), null);
  assert.equal(parseFrame('Error: boom'), null);
});

const v8 = [
  // [line, expected subset]
  ['    at foo (/a.js:1:2)', { functionName: 'foo', fileName: '/a.js', lineNumber: 1, columnNumber: 2 }],
  ['at foo (/a.js:1:2)', { functionName: 'foo', fileName: '/a.js' }],
  ['\tat foo (/a.js:1:2)', { functionName: 'foo' }],
  ['    at /a.js:7', { functionName: null, fileName: '/a.js', lineNumber: 7, columnNumber: null }],
  ['    at foo (/a.js)', { functionName: 'foo', fileName: '/a.js', lineNumber: null }],
  ['    at foo (bar)', { functionName: 'foo', fileName: 'bar' }],
  ['    at (bar)', { functionName: null, fileName: 'bar' }],
  ['    at foo (a) (b)', { functionName: 'foo (a)', fileName: 'b' }],
  ['    at Object.<anonymous> (/a.js:1:2)', { functionName: 'Object.<anonymous>' }],
  ['    at <anonymous> (/a.js:1:2)', { functionName: null, fileName: '/a.js' }],
  ['    at <anonymous>', { functionName: null, fileName: null, isNative: true }],
  ['    at Array.map (native)', { functionName: 'Array.map', isNative: true, fileName: null }],
  ['    at new Promise (native:1:11)', { functionName: 'Promise', isNative: true, isConstructor: true, lineNumber: null }],
  ['    at foo (unknown location)', { functionName: 'foo', fileName: null, isNative: false }],
  ['    at sort (unknown)', { functionName: 'sort', fileName: null, isNative: false }],
  ['    at unknown', { functionName: null, fileName: null, isNative: false }],
  ['    at <parse> (:0)', { functionName: '<parse>', fileName: null, lineNumber: 0 }],
  ['    at async fn (/a.js:1:2)', { functionName: 'fn', isAsync: true }],
  ['    at async /a.js:1:2', { functionName: null, isAsync: true, fileName: '/a.js' }],
  ['    at async (/a.js:1:2)', { functionName: 'async', isAsync: false }],
  ['    at new (/a.js:1:2)', { functionName: 'new', isConstructor: false }],
  ['    at async new Foo (/a.js:1:2)', { functionName: 'Foo', isAsync: true, isConstructor: true }],
  ['    at new <anonymous> (/a.js:1:2)', { functionName: null, isConstructor: true }],
  ['    at (/a.js:1:2)', { functionName: null, fileName: '/a.js', lineNumber: 1 }],
  ['    at Foo.bar [as baz] (/a.js:1:2)', { functionName: 'Foo.bar [as baz]' }],
  ['    at get value (/a.js:1:2)', { functionName: 'get value' }],
  ['    at foo (bar) baz (/a.js:1:2)', { functionName: 'foo (bar) baz', fileName: '/a.js' }],
  ['    at foo (bar (/a.js:1:2)', { functionName: 'foo (bar', fileName: '/a.js' }],
  ['    at foo (bar) (/dir (copy)/a.js:1:2)', { functionName: 'foo (bar)', fileName: '/dir (copy)/a.js' }],
  ['    at f (/dir (1)/a.js:3:4)', { functionName: 'f', fileName: '/dir (1)/a.js', lineNumber: 3 }],
  ['    at /dir (1)/a.js:3:4', { functionName: null, fileName: '/dir (1)/a.js', lineNumber: 3 }],
  ['    at foo (data:,x(:1:1)', { functionName: 'foo', fileName: 'data:,x(' }],
  ['    at foo (data:,f(x):1:1)', { functionName: 'foo', fileName: 'data:,f(x)' }],
  ['    at f (http://localhost:8080/a.js?v=1&t=2:2:3)', { fileName: 'http://localhost:8080/a.js?v=1&t=2', lineNumber: 2, columnNumber: 3 }],
  ['    at f (http://localhost:8080)', { fileName: 'http://localhost:8080', lineNumber: null }],
  ['    at f (http://localhost:8080:5)', { fileName: 'http://localhost:8080', lineNumber: 5 }],
  ['    at f (C:\\a b\\c.js:1:2)', { fileName: 'C:\\a b\\c.js' }],
  ['    at C:\\a\\c.js:1:2', { fileName: 'C:\\a\\c.js', lineNumber: 1 }],
  ['    at f (file:///C:/a%20b/c.mjs:1:2)', { fileName: 'file:///C:/a%20b/c.mjs' }],
  ['    at f (node:internal/timers:1:2)', { fileName: 'node:internal/timers' }],
  ['    at f (address at index.bundle:1:2)', { fileName: 'index.bundle', lineNumber: 1 }],
  ['    at f (wasm://wasm/ab12:wasm-function[0]:0xff)', { fileName: 'wasm://wasm/ab12', lineNumber: 1, columnNumber: 256 }],
  ['    at f (wasm://wasm/ab12:0xff)', { fileName: 'wasm://wasm/ab12:0xff', lineNumber: null }],
  ['    at async Promise.any (index 12)', { functionName: 'Promise.any', isNative: true, isAsync: true }],
  ['   at Anonymous function (http://x/a.js:1:2)', { functionName: 'Anonymous function', fileName: 'http://x/a.js' }],
];

for (const [line, expected] of v8) {
  test(`V8 line: ${line.trim()}`, () => {
    const frame = parseFrame(line);
    assert.ok(frame, 'parsed');
    assert.deepEqual(pick(frame, ...Object.keys(expected)), expected);
    assert.equal(frame.raw, line);
  });
}

test('V8 eval origins, single and nested', () => {
  const one = parseFrame('    at eval (eval at run (/a.js:4:18), <anonymous>:1:7)');
  assert.deepEqual(pick(one, 'functionName', 'fileName', 'lineNumber', 'columnNumber', 'isEval'), {
    functionName: 'eval', fileName: '<anonymous>', lineNumber: 1, columnNumber: 7, isEval: true,
  });
  assert.deepEqual(one.evalOrigin, { functionName: 'run', fileName: '/a.js', lineNumber: 4, columnNumber: 18, evalOrigin: null });

  const nested = parseFrame('    at eval (eval at <anonymous> (eval at run (/a.js:4:18)), <anonymous>:1:7)');
  assert.deepEqual(nested.evalOrigin, {
    functionName: null, fileName: null, lineNumber: null, columnNumber: null,
    evalOrigin: { functionName: 'run', fileName: '/a.js', lineNumber: 4, columnNumber: 18, evalOrigin: null },
  });

  const noPos = parseFrame('    at f (eval at g (/a.js:1:1))');
  assert.equal(noPos.isEval, true);
  assert.equal(noPos.fileName, null);
  assert.equal(noPos.evalOrigin.functionName, 'g');

  const bare = parseFrame('    at f (eval at somewhere)');
  assert.deepEqual(bare.evalOrigin, { functionName: 'somewhere', fileName: null, lineNumber: null, columnNumber: null, evalOrigin: null });

  const parens = parseFrame('    at f (eval at g (/dir (x)/a.js:2:3), <anonymous>:1:1)');
  assert.equal(parens.evalOrigin.fileName, '/dir (x)/a.js');

  const unbalanced = parseFrame('    at f (eval at g (data:,a(:2:3), <anonymous>:1:1)');
  assert.equal(unbalanced.evalOrigin.fileName, 'data:,a(');
  assert.equal(unbalanced.fileName, '<anonymous>');

  const unclosed = parseFrame('    at f (eval at g (/a.js:2:3)');
  assert.equal(unclosed.isEval, true);
  assert.equal(unclosed.evalOrigin.fileName, '/a.js');
});

const at = [
  ['foo@http://x/a.js:1:2', { functionName: 'foo', fileName: 'http://x/a.js', lineNumber: 1, columnNumber: 2 }],
  ['  foo@http://x/a.js:1:2  ', { functionName: 'foo', fileName: 'http://x/a.js' }],
  ['@http://x/a.js:1:2', { functionName: null }],
  ['foo@http://x/a.js:3', { lineNumber: 3, columnNumber: null }],
  ['foo@http://x/a.js', { fileName: 'http://x/a.js', lineNumber: null }],
  ['foo@/abs/path.js:1:2', { fileName: '/abs/path.js' }],
  ['foo@http://x/node_modules/@scope/pkg/a.js:1:2', { fileName: 'http://x/node_modules/@scope/pkg/a.js' }],
  ['foo@http://user@host/a.js:1:2', { fileName: 'http://user@host/a.js' }],
  ['async*foo@/a.js:1:2', { functionName: 'foo', isAsync: true }],
  ['async*@/a.js:1:2', { functionName: null, isAsync: true }],
  ['promise callback*foo@/a.js:1:2', { functionName: 'foo', isAsync: true }],
  ['*foo@/a.js:1:2', { functionName: '*foo', isAsync: false }],
  ['a+b*c@/a.js:1:2', { functionName: 'a+b*c', isAsync: false }],
  ['Foo/this.bar/<@/a.js:1:2', { functionName: 'Foo/this.bar/<' }],
  ['foo@[native code]', { functionName: 'foo', isNative: true, fileName: null }],
  ['[native code]', { functionName: null, isNative: true }],
  ['global code', { functionName: 'global code', isEval: false }],
  ['module code', { functionName: 'module code' }],
  ['eval code', { functionName: 'eval code', isEval: true }],
  ['eval code@', { functionName: 'eval code', isEval: true, fileName: null }],
  ['global code@', { functionName: 'global code', fileName: null }],
  ['foo@', { functionName: 'foo', fileName: null }],
  ['@', { functionName: null, fileName: null }],
  ['foo@debugger eval code:1:1', { fileName: 'debugger eval code', isEval: true }],
  ['foo@/a.js line 3 > injectedScript:1:2', { isEval: true, fileName: '/a.js line 3 > injectedScript' }],
  ['foo@C:/site/a.js:1:2', { fileName: 'C:/site/a.js' }],
];

for (const [line, expected] of at) {
  test(`@ line: ${line.trim()}`, () => {
    const frame = parseFrame(line);
    assert.ok(frame, 'parsed');
    assert.deepEqual(pick(frame, ...Object.keys(expected)), expected);
  });
}

test('@ lines that are not frames return null', () => {
  for (const line of ['Error: write to user@example.com', 'hello world', 'some text@', 'Error: x@y z', 'foo bar@example.com']) {
    assert.equal(parseFrame(line), null, line);
  }
  assert.deepEqual(parse('TypeError: x\nfoo@http://a/b.js:1:2').map((f) => f.functionName), ['foo']);
});

test('hostile input stays fast and bounded', () => {
  const inputs = [
    '    at a' + ' ('.repeat(20000) + ')',
    '    at f (' + 'eval at g ('.repeat(20000) + '/a.js:1:1' + ')'.repeat(20000) + ')',
    'a@x' + ' line 1 > eval'.repeat(20000) + ':1:1',
    '    at f (/a.js:' + '1'.repeat(50000) + ')',
    'x\n'.repeat(100000),
  ];
  for (const input of inputs) {
    const started = performance.now();
    assert.doesNotThrow(() => parse(input));
    assert.ok(performance.now() - started < 1000, input.slice(0, 40));
  }
  let depth = 0;
  for (let o = parseFrame(inputs[2]).evalOrigin; o; o = o.evalOrigin) depth++;
  assert.equal(depth, 32);
  depth = 0;
  for (let o = parseFrame(inputs[1]).evalOrigin; o; o = o.evalOrigin) depth++;
  assert.ok(depth <= 33, String(depth));
});
