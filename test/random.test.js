// Property style round trips with a fixed seed: random frames are printed with
// format() for each engine and parsed back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { format, parse } from '../src/index.js';
import { rng } from './helpers.js';

const random = rng(20261204);

const names = [
  'run', 'Foo.bar', 'Object.<anonymous>', 'get value', 'Foo.bar [as baz]', 'render (legacy) view', 'a(b',
  'x)y', '[Symbol.iterator]', '#private', 'Module._compile', 'HTMLButtonElement.<anonymous>', '$wasm_fn',
  'Anonymous function', 'foo/<', 'Foo/this.bar/<', 'f\u00e9e', '\u95a2\u6570', 'value.then',
];
const files = [
  () => `/home/ana/app/src/file${random.int(0, 99)}.js`,
  () => `/home/ana/my app (copy)/lib/x${random.int(0, 9)}.mjs`,
  () => `C:\\Users\\Ana Maria\\proj\\file${random.int(0, 9)}.cjs`,
  () => `\\\\server\\share\\a.js`,
  () => `file:///C:/a%20b/c${random.int(0, 9)}.mjs`,
  () => `http://localhost:${random.int(1000, 9999)}/src/main.ts?t=${random.int(1, 1e9)}`,
  () => `https://cdn.example.com/npm/@scope/pkg@1.2.3/dist/index.js`,
  () => `webpack://app/./src/App.jsx?${random.int(1000, 9999).toString(16)}`,
  () => `webpack-internal:///./src/index.js`,
  () => `blob:https://example.com/${random.int(1e8, 1e9 - 1)}-aaaa-bbbb`,
  () => `node:internal/modules/cjs/loader`,
  () => `ext:deno_fs/30_fs.js`,
  () => `data:text/javascript,boom()`,
  () => `moz-extension://abc/popup.js`,
];

function randomFrame(runtime) {
  // SpiderMonkey has no native marker, so no native frames there.
  const native = runtime !== 'spidermonkey' && random() < 0.08;
  const frame = {
    functionName: random() < 0.2 ? null : random.pick(names),
    fileName: native ? null : random.pick(files)(),
    lineNumber: native ? null : random.int(1, 50000),
    columnNumber: native ? null : random() < 0.1 ? null : random.int(1, 500),
    isNative: native,
    isEval: false,
    isAsync: runtime !== 'jsc' && random() < 0.2,
    isConstructor: runtime === 'v8' && random() < 0.1,
    evalOrigin: null,
  };
  if (runtime !== 'v8' && frame.functionName && /[@*]/.test(frame.functionName)) frame.functionName = 'safe';
  if (runtime === 'jsc' && frame.isNative && !frame.functionName) frame.functionName = 'forEach';
  return frame;
}

for (const runtime of ['v8', 'jsc', 'spidermonkey']) {
  test(`random frames round trip through ${runtime} text (seed 20261204)`, () => {
    for (let round = 0; round < 300; round++) {
      const frames = Array.from({ length: random.int(1, 12) }, () => randomFrame(runtime));
      const text = format(frames, { runtime, header: runtime === 'v8' ? 'Error: random' : undefined });
      const back = parse(text, { runtime }).map(({ raw, ...f }) => f);
      assert.deepEqual(back, frames, text);
      assert.deepEqual(parse(text).map(({ raw, ...f }) => f), frames, 'auto detection');
    }
  });
}

test('random V8 eval chains round trip', () => {
  for (let round = 0; round < 200; round++) {
    let origin = null;
    for (let depth = random.int(1, 3); depth > 0; depth--) {
      const innermost = origin === null;
      origin = {
        functionName: random() < 0.5 ? null : random.pick(['run', 'Foo.bar', 'compile']),
        fileName: innermost ? random.pick(files)() : null,
        lineNumber: innermost ? random.int(1, 999) : null,
        columnNumber: innermost ? random.int(1, 99) : null,
        evalOrigin: origin,
      };
    }
    const frame = {
      functionName: random.pick(['eval', 'inner', null]),
      fileName: '<anonymous>',
      lineNumber: random.int(1, 30),
      columnNumber: random.int(1, 80),
      isNative: false,
      isEval: true,
      isAsync: false,
      isConstructor: false,
      evalOrigin: origin,
    };
    const text = format([frame]);
    assert.deepEqual(parse(text).map(({ raw, ...f }) => f), [frame], text);
  }
});

test('random garbage never throws and only yields well formed frames', () => {
  const alphabet = ' at()@:*/\\.<>[]{}0123456789abcxyz\n\r\t,;eval line > native code';
  for (let round = 0; round < 2000; round++) {
    let text = '';
    for (let n = random.int(0, 120); n > 0; n--) text += alphabet[random.int(0, alphabet.length - 1)];
    for (const runtime of ['auto', 'v8', 'jsc']) {
      for (const f of parse(text, { runtime })) {
        assert.equal(typeof f.raw, 'string');
        for (const k of ['lineNumber', 'columnNumber']) assert.ok(f[k] === null || Number.isInteger(f[k]));
        for (const k of ['functionName', 'fileName']) assert.ok(f[k] === null || (typeof f[k] === 'string' && f[k] !== ''));
        for (const k of ['isNative', 'isEval', 'isAsync', 'isConstructor']) assert.equal(typeof f[k], 'boolean');
      }
    }
  }
});
