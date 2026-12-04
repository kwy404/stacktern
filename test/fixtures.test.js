// Fixture corpus: real stacks captured from Node and Bun, and hand written
// stacks for engines that cannot run here (Chrome, Deno, Edge Legacy, Hermes,
// Firefox, Safari).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, format } from '../src/index.js';

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const node = load('captured-node.json');
const bun = load('captured-bun.json');
const hand = load('hand-written.json');

const DEFAULTS = {
  functionName: null,
  fileName: null,
  lineNumber: null,
  columnNumber: null,
  isNative: false,
  isEval: false,
  isAsync: false,
  isConstructor: false,
  evalOrigin: null,
};
const strip = ({ raw, ...rest }) => rest;

for (const fx of node.fixtures) {
  test(`captured ${node.engine}: ${fx.name} matches the engine's CallSite data`, () => {
    const frames = parse(fx.stack);
    assert.equal(frames.length, fx.frames.length);
    frames.forEach((frame, i) => {
      const { evalOrigin, ...expected } = fx.frames[i];
      const { evalOrigin: gotOrigin, raw, ...got } = frame;
      assert.deepEqual(got, expected, `frame ${i}: ${raw}`);
      assert.match(raw, /^\s+at /);
      if (evalOrigin === null) {
        assert.equal(gotOrigin, null);
      } else {
        // The eval origin chain, printed back by format(), is the engine's text.
        const line = format([frame]);
        assert.ok(line.includes(`(${evalOrigin}, `), `${line} should contain ${evalOrigin}`);
      }
    });
  });
}

for (const fx of hand.fixtures) {
  test(`hand written ${fx.engine}: ${fx.name}`, () => {
    const frames = parse(fx.stack).map(strip);
    assert.deepEqual(frames, fx.frames.map((f) => ({ ...DEFAULTS, ...f })));
  });
}

const bunExpect = {
  'esm/plain': ['thrower', 'plain', 'capture', null],
  'esm/constructor': ['Widget', 'constructor', 'capture', null],
  'esm/anonymousClass': [null, 'anonymousClass', 'capture', null],
  'esm/privateMethod': ['#open', 'run', 'privateMethod', 'capture', null],
  'esm/nameWithParens': ['render (legacy) view', 'nameWithParens', 'capture', null],
  'esm/symbolName': ['[Symbol.iterator]', 'symbolName', 'capture', null],
  'esm/newFunction': ['anonymous', 'newFunction', 'capture', null],
  'esm/builtinCallback': ['mapper', 'map', 'builtinCallback', 'capture', null],
  'esm/promiseExecutor': [null, 'Promise', 'promiseExecutor', 'capture', null],
  'esm/asyncChain': ['load', 'handler', 'asyncChain', 'capture'],
};

test(`captured ${bun.engine}: every stack parses, frame for frame`, () => {
  for (const fx of bun.fixtures) {
    const atLines = fx.stack.split('\n').filter((l) => /^\s+at /.test(l));
    const frames = parse(fx.stack);
    assert.equal(frames.length, atLines.length, fx.name);
    for (const f of frames) {
      if (f.fileName && /scenarios\.(mjs|cjs)$|capture-fixtures\.mjs$/.test(f.fileName)) {
        assert.ok(Number.isInteger(f.lineNumber), `${fx.name}: ${f.raw}`);
      }
    }
  }
});

test(`captured ${bun.engine}: names, constructors, natives and async frames`, () => {
  const byName = Object.fromEntries(bun.fixtures.map((fx) => [fx.name, parse(fx.stack)]));
  for (const [name, names] of Object.entries(bunExpect)) {
    assert.deepEqual(byName[name].map((f) => f.functionName), names, name);
  }
  assert.equal(byName['esm/constructor'][0].isConstructor, true);
  assert.equal(byName['esm/promiseExecutor'][1].isConstructor, true);
  assert.equal(byName['esm/promiseExecutor'][1].isNative, true);
  assert.equal(byName['esm/builtinCallback'][1].isNative, true);
  assert.deepEqual(byName['esm/asyncChain'].map((f) => f.isAsync), [false, true, true, true]);
  const winPath = byName['cjs/commonjs'][0];
  assert.equal(winPath.fileName, 'C:\\Users\\Dev User\\stacktern\\scripts\\capture\\scenarios.cjs');
  assert.equal(winPath.lineNumber, 9);
  assert.equal(winPath.columnNumber, 17);
  const lineOnly = byName['esm/plain'].at(-1);
  assert.equal(lineOnly.fileName, 'C:\\Users\\Dev User\\stacktern\\scripts\\capture-fixtures.mjs');
  assert.ok(Number.isInteger(lineOnly.lineNumber));
  const vm = byName['cjs/vmNamedScript'];
  assert.equal(vm[0].fileName, 'virtual (vm) script.js');
  assert.equal(vm[1].fileName, 'virtual (vm) script.js');
  const data = byName['esm/dataUrlModule'][0];
  assert.equal(data.functionName, 'boom');
  assert.match(data.fileName, /^data:text\/javascript,export%20function%20boom\(\)/);
});

test('every fixture round trips through format() for its own engine', () => {
  const all = [
    ...node.fixtures.map((f) => [f.stack, 'v8']),
    ...bun.fixtures.map((f) => [f.stack, 'bun']),
    ...hand.fixtures.map((f) => [f.stack, /^(firefox)\//.test(f.name) ? 'firefox' : /^safari\//.test(f.name) ? 'safari' : 'v8']),
  ];
  for (const [stack, runtime] of all) {
    const once = parse(stack).map(strip);
    const twice = parse(format(once, { runtime })).map(strip);
    assert.deepEqual(twice, once, stack);
  }
});

test('captured V8 lines print back byte for byte when nothing was normalized', () => {
  let exact = 0;
  for (const fx of node.fixtures) {
    for (const frame of parse(fx.stack)) {
      const normalized =
        frame.raw.includes('<anonymous>') || frame.raw.includes('(index ') || frame.raw.includes('wasm-function');
      if (!normalized) {
        assert.equal(format([frame]), frame.raw);
        exact++;
      }
    }
  }
  assert.ok(exact > 80, `only ${exact} exact lines`);
});
