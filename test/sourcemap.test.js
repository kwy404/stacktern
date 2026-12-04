// createSourceMapResolver: Source Map Format v3 (ECMA-426).
// https://tc39.es/ecma426/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { createSourceMapResolver, mapFrames, parse } from '../src/index.js';
import { encode, rng, vlq } from './helpers.js';

const at = (lineNumber, columnNumber, fileName = '/dist/app.js') => ({ fileName, lineNumber, columnNumber });

test('VLQ vectors from the spec text (ECMA-426, Base64 VLQ)', () => {
  // A = 0, C = 1, D = -1, gB = 16, 2H = 123, and the 32 bit edges.
  assert.equal(vlq(0), 'A');
  assert.equal(vlq(1), 'C');
  assert.equal(vlq(-1), 'D');
  assert.equal(vlq(16), 'gB');
  assert.equal(vlq(123), '2H');
  const cases = [0, 1, -1, 15, 16, -16, 123, 1000, -1000, 2 ** 20, 2 ** 30 - 1, -(2 ** 30)];
  for (const n of cases) {
    // One segment on line 0: generated column n is not allowed to be negative,
    // so encode the value as the source line delta instead.
    const map = { version: 3, sources: ['s.js'], names: [], mappings: 'AA' + vlq(Math.abs(n)) + 'A' };
    const r = createSourceMapResolver(map);
    assert.equal(r(at(1, 1)).lineNumber, Math.abs(n) + 1, String(n));
  }
});

test('basic lookups: same line, greatest column not after the frame', () => {
  // line 0: col 0 -> a.js 0:0, col 5 -> a.js 1:2, col 9 -> unmapped
  // line 1: col 0 -> b.js 1:2
  const map = { version: 3, sources: ['a.js', 'b.js'], names: [], mappings: 'AAAA,KACE,I;ACAA' };
  const r = createSourceMapResolver(map);
  assert.deepEqual(r(at(1, 1)), { fileName: 'a.js', lineNumber: 1, columnNumber: 1 });
  assert.deepEqual(r(at(1, 4)), { fileName: 'a.js', lineNumber: 1, columnNumber: 1 });
  assert.deepEqual(r(at(1, 6)), { fileName: 'a.js', lineNumber: 2, columnNumber: 3 });
  assert.deepEqual(r(at(1, 9)), { fileName: 'a.js', lineNumber: 2, columnNumber: 3 });
  assert.equal(r(at(1, 10)), null, 'one field segment ends the mapping');
  assert.equal(r(at(1, 500)), null);
  assert.deepEqual(r(at(2, 1)), { fileName: 'b.js', lineNumber: 2, columnNumber: 3 });
  assert.equal(r(at(3, 1)), null, 'line without segments');
  assert.equal(r(at(99, 1)), null);
  assert.deepEqual(r(at(1, null)), { fileName: 'a.js', lineNumber: 1, columnNumber: 1 }, 'no column: first mapped segment');
  assert.deepEqual(r({ lineNumber: 2 }), { fileName: 'b.js', lineNumber: 2, columnNumber: 3 });
});

test('frames that cannot be resolved', () => {
  const r = createSourceMapResolver({ version: 3, sources: ['a.js'], names: [], mappings: 'CAAA' });
  assert.equal(r(at(1, 1)), null, 'before the first segment');
  assert.equal(r(at(null, null)), null);
  assert.equal(r(at(0, 1)), null);
  assert.equal(r({}), null);
  assert.equal(r(null), null);
  const onlyUnmapped = createSourceMapResolver({ version: 3, sources: ['a.js'], names: [], mappings: 'A,C' });
  assert.equal(onlyUnmapped(at(1, null)), null);
  assert.equal(onlyUnmapped(at(1, 5)), null);
});

test('sourceRoot, absolute sources and null sources', () => {
  const base = { version: 3, names: [], mappings: 'AAAA,CCAA,CCAA' };
  const r = createSourceMapResolver({ ...base, sourceRoot: 'webpack://app', sources: ['src/a.ts', 'https://cdn.x/b.js', null] });
  assert.equal(r(at(1, 1)).fileName, 'webpack://app/src/a.ts');
  assert.equal(r(at(1, 2)).fileName, 'https://cdn.x/b.js');
  assert.equal(r(at(1, 3)), null, 'null source');
  const slash = createSourceMapResolver({ ...base, sourceRoot: '/root/', sources: ['a.ts', 'b', 'c'] });
  assert.equal(slash(at(1, 1)).fileName, '/root/a.ts');
  const empty = createSourceMapResolver({ ...base, sourceRoot: '', sources: ['a.ts', 'b', 'c'] });
  assert.equal(empty(at(1, 1)).fileName, 'a.ts');
});

test('5 field segments (names) and unsorted segments', () => {
  const mappings = encode([[[10, 0, 3, 4, 0], [2, 0, 1, 0, 1]]]);
  const r = createSourceMapResolver({ version: 3, sources: ['a.js'], names: ['x', 'y'], mappings });
  assert.deepEqual(r(at(1, 3)), { fileName: 'a.js', lineNumber: 2, columnNumber: 1 });
  assert.deepEqual(r(at(1, 11)), { fileName: 'a.js', lineNumber: 4, columnNumber: 5 });
});

test('JSON text input and the XSSI prefix', () => {
  const json = JSON.stringify({ version: 3, sources: ['a.js'], names: [], mappings: 'AAAA' });
  assert.deepEqual(createSourceMapResolver(json)(at(1, 1)), { fileName: 'a.js', lineNumber: 1, columnNumber: 1 });
  assert.deepEqual(createSourceMapResolver(")]}'\n" + json)(at(1, 1)).fileName, 'a.js');
  assert.deepEqual(createSourceMapResolver(")]}'" + json.replace(/^/, '\n'))(at(1, 1)).fileName, 'a.js');
});

test('index maps with sections', () => {
  const a = { version: 3, sources: ['a.js'], names: [], mappings: 'AAAA,KAAK;AACA' };
  const b = { version: 3, sources: ['b.js'], names: [], mappings: 'AAAA;AACA' };
  const index = {
    version: 3,
    sections: [
      { offset: { line: 0, column: 0 }, map: a },
      { offset: { line: 0, column: 30 }, map: b },
      { offset: { line: 5, column: 0 }, map: { version: 3, sections: [{ offset: { line: 1, column: 2 }, map: a }] } },
    ],
  };
  const r = createSourceMapResolver(index);
  assert.deepEqual(r(at(1, 1)), { fileName: 'a.js', lineNumber: 1, columnNumber: 1 });
  assert.deepEqual(r(at(1, 7)), { fileName: 'a.js', lineNumber: 1, columnNumber: 6 });
  assert.deepEqual(r(at(1, 31)), { fileName: 'b.js', lineNumber: 1, columnNumber: 1 }, 'column is relative on the offset line');
  assert.deepEqual(r(at(2, 1)), { fileName: 'b.js', lineNumber: 2, columnNumber: 1 }, 'later lines keep their column');
  assert.equal(r(at(5, 1)), null);
  assert.deepEqual(r(at(7, 3)), { fileName: 'a.js', lineNumber: 1, columnNumber: 1 }, 'nested index map');
  assert.deepEqual(r(at(1, null)), { fileName: 'a.js', lineNumber: 1, columnNumber: 1 });
  assert.deepEqual(r(at(2, null)), { fileName: 'b.js', lineNumber: 2, columnNumber: 1 });
  const late = createSourceMapResolver({ version: 3, sections: [{ offset: { line: 2, column: 4 }, map: a }] });
  assert.equal(late(at(1, 1)), null);
  assert.equal(late(at(3, 1)), null);
  assert.equal(late(at(3, null)), null);
  assert.deepEqual(late(at(3, 5)), { fileName: 'a.js', lineNumber: 1, columnNumber: 1 });
});

test('match option', () => {
  const map = { version: 3, sources: ['a.ts'], names: [], mappings: 'AAAA' };
  const byString = createSourceMapResolver(map, { match: '/app.js' });
  assert.ok(byString(at(1, 1, 'https://x/app.js')));
  assert.equal(byString(at(1, 1, 'https://x/other.js')), null);
  assert.equal(byString(at(1, 1, null)), null);
  const byRegExp = createSourceMapResolver(map, { match: /app\.js$/g });
  assert.ok(byRegExp(at(1, 1)));
  assert.ok(byRegExp(at(1, 1)), 'lastIndex is reset for global regexps');
  assert.equal(byRegExp(at(1, 1, null)), null);
  const byFn = createSourceMapResolver(map, { match: (name) => name === null });
  assert.ok(byFn({ lineNumber: 1, columnNumber: 1 }));
  assert.equal(byFn(at(1, 1)), null);
  assert.ok(createSourceMapResolver(map, {})(at(1, 1)));
  assert.ok(createSourceMapResolver(map, null)(at(1, 1)));
});

test('works with mapFrames on a parsed stack', () => {
  const map = { version: 3, sources: ['src/app.ts'], sourceRoot: 'webpack://', names: [], mappings: encode([[[99, 0, 41, 6]], [[0, 0, 9, 0]]]) };
  const frames = parse('Error: x\n    at a (https://x/app.js:1:100)\n    at b (https://x/vendor.js:2:1)\n    at Array.map (<anonymous>)');
  const out = mapFrames(frames, createSourceMapResolver(map, { match: '/app.js' }));
  assert.deepEqual(out.map((f) => [f.functionName, f.fileName, f.lineNumber, f.columnNumber]), [
    ['a', 'webpack://src/app.ts', 42, 7],
    ['b', 'https://x/vendor.js', 2, 1],
    ['Array.map', null, null, null],
  ]);
});

test('errors: bad maps and options', () => {
  const ok = { version: 3, sources: ['a.js'], names: [], mappings: 'AAAA' };
  assert.throws(() => createSourceMapResolver('{nope'), { name: 'SyntaxError', message: /^stacktern: source map is not valid JSON/ });
  assert.throws(() => createSourceMapResolver(null), { name: 'TypeError', message: 'stacktern: source map must be an object or a JSON string, got null' });
  assert.throws(() => createSourceMapResolver([]), { name: 'TypeError', message: /got array$/ });
  assert.throws(() => createSourceMapResolver(42), TypeError);
  assert.throws(() => createSourceMapResolver({ ...ok, version: 2 }), { name: 'Error', message: 'stacktern: unsupported source map version 2, expected 3' });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 1 }), { name: 'TypeError', message: 'stacktern: source map "mappings" must be a string' });
  assert.throws(() => createSourceMapResolver({ ...ok, sources: 'a.js' }), { name: 'TypeError', message: 'stacktern: source map "sources" must be an array' });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'A!AA' }), { name: 'SyntaxError', message: 'stacktern: invalid source map mappings, unexpected character "!" at 1' });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'AAAé' }), { name: 'SyntaxError', message: /unexpected character "é" at 3/ });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'AAAg' }), { name: 'SyntaxError', message: 'stacktern: invalid source map mappings, unexpected end of a VLQ value' });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'AA' }), { name: 'SyntaxError', message: 'stacktern: invalid source map mappings, segment with 2 fields' });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'AAA' }), { message: /segment with 3 fields/ });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'AAAAAA' }), { message: /segment with more than 5 fields/ });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'ACAA' }), { message: /source index 1 out of range/ });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'ADAA' }), { message: /source index -1 out of range/ });
  assert.throws(() => createSourceMapResolver({ ...ok, mappings: 'gggggggB' }), { message: /VLQ value too large/ });
  assert.throws(() => createSourceMapResolver(ok, 'x'), { name: 'TypeError', message: 'stacktern: createSourceMapResolver() options must be an object, got string' });
  assert.throws(() => createSourceMapResolver(ok, { match: 1 }), { name: 'TypeError', message: 'stacktern: options.match must be a string, RegExp or function, got number' });
  const sec = (sections) => () => createSourceMapResolver({ version: 3, sections });
  assert.throws(sec([{ map: ok }]), { name: 'TypeError', message: 'stacktern: source map section 0 needs an offset with integer line and column' });
  assert.throws(sec([{ offset: { line: -1, column: 0 }, map: ok }]), TypeError);
  assert.throws(sec([{ offset: { line: 0, column: 1.5 }, map: ok }]), TypeError);
  assert.throws(sec([null]), TypeError);
  assert.throws(sec([{ offset: { line: 2, column: 0 }, map: ok }, { offset: { line: 1, column: 0 }, map: ok }]), { message: 'stacktern: source map section 1 is out of order' });
  assert.throws(sec([{ offset: { line: 1, column: 5 }, map: ok }, { offset: { line: 1, column: 4 }, map: ok }]), { message: /section 1 is out of order/ });
  assert.throws(sec([{ offset: { line: 0, column: 0 }, url: 'a.map' }]), { message: 'stacktern: source map section 0 has no "map" (sections with "url" are not supported)' });
  assert.throws(sec([{ offset: { line: 0, column: 0 }, map: { ...ok, version: 4 } }]), { message: /version 4/ });
  let deep = ok;
  for (let i = 0; i < 10; i++) deep = { version: 3, sections: [{ offset: { line: 0, column: 0 }, map: deep }] };
  assert.throws(() => createSourceMapResolver(deep), { message: 'stacktern: source map sections are nested too deeply' });
});

/** Random maps, checked against a brute force lookup and, when the running Node has it, node:module's SourceMap. */
test('randomized: decoder agrees with brute force and with node:module SourceMap (seed 0x5eed)', () => {
  const random = rng(0x5eed);
  const NodeSourceMap = nodeModule.SourceMap;
  let compared = 0;
  for (let round = 0; round < 60; round++) {
    const sources = Array.from({ length: random.int(1, 4) }, (_, i) => `src/file${i}.ts`);
    const lines = [];
    for (let l = random.int(1, 30); l > 0; l--) {
      const segs = [];
      let col = 0;
      for (let s = random.int(0, 12); s > 0; s--) {
        col += random.int(s === 0 ? 0 : 1, 40);
        const kind = random();
        if (kind < 0.1) segs.push([col]);
        else if (kind < 0.6) segs.push([col, random.int(0, sources.length - 1), random.int(0, 500), random.int(0, 120)]);
        else segs.push([col, random.int(0, sources.length - 1), random.int(0, 500), random.int(0, 120), random.int(0, 9)]);
      }
      lines.push(segs);
    }
    const map = { version: 3, sources, names: Array.from({ length: 10 }, (_, i) => 'n' + i), mappings: encode(lines) };
    const resolve = createSourceMapResolver(map);
    const native = NodeSourceMap ? new NodeSourceMap(map) : null;
    for (let q = 0; q < 80; q++) {
      const line = random.int(0, lines.length);
      const col = random.int(0, 400);
      const segs = lines[line] || [];
      let hit = null;
      for (const s of segs) if (s[0] <= col) hit = s;
      const expected = hit && hit.length >= 4 ? { fileName: sources[hit[1]], lineNumber: hit[2] + 1, columnNumber: hit[3] + 1 } : null;
      const got = resolve(at(line + 1, col + 1));
      assert.deepEqual(got, expected, `round ${round} line ${line} col ${col}`);
      // node:module's SourceMap drops one field segments (unmapped ranges), so
      // it is only compared where the brute force lookup found a mapping.
      if (native && expected) {
        const entry = native.findEntry(line, col);
        if (entry && entry.generatedLine === line && entry.originalSource !== undefined) {
          assert.deepEqual(got, { fileName: entry.originalSource, lineNumber: entry.originalLine + 1, columnNumber: entry.originalColumn + 1 });
          compared++;
        }
      }
    }
  }
  if (NodeSourceMap) assert.ok(compared > 1000, `compared ${compared}`);
});
