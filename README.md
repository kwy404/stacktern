<p align="center"><a href="https://github.com/sponsors/kwy404"><img src="https://img.shields.io/badge/Sponsor-kwy404-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor kwy404 on GitHub"></a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.svg">
    <img src="assets/banner-light.svg" alt="stacktern: parse any JavaScript stack trace, from any runtime" width="880">
  </picture>
</p>

<p align="center">
  <b>English</b> &middot; <a href="i18n/README.pt.md">Português (Brasil)</a> &middot; <a href="i18n/README.es.md">Español</a> &middot; <a href="i18n/README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/stacktern"><img src="https://img.shields.io/npm/v/stacktern?color=b4432a&label=npm" alt="npm version"></a>
  <a href="https://bundlephobia.com/package/stacktern"><img src="https://img.shields.io/bundlephobia/minzip/stacktern?color=b4432a&label=min%2Bgzip" alt="bundle size"></a>
  <a href="https://github.com/kwy404/stacktern/actions/workflows/ci.yml"><img src="https://github.com/kwy404/stacktern/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f2a44" alt="MIT license"></a>
</p>

**stacktern** is a JavaScript stack trace parser: it turns `error.stack` strings into structured frames. It reads the V8 format (Node, Chrome, Deno, Edge, and Bun, which prints V8 style lines), SpiderMonkey (Firefox) and JavaScriptCore (Safari), including async frames, eval and `new Function` chains, constructors, native frames, WebAssembly, Windows and UNC paths, `file://`, `node:`, `webpack://`, `blob:` and `data:` URLs, ports and query strings, and function names or paths that contain parentheses and spaces. It prints frames back in any engine's style and maps them through source maps (version 3, index maps included). No dependencies, 4.6 kB min+gzip for everything, 2.3 kB if you only import `parse`.

The parser is checked frame by frame against V8's own structured `CallSite` data on real stacks captured from Node, and on a hand written corpus for the engines that cannot run in CI.

## Install

```sh
npm install stacktern
```

ESM and CommonJS builds, TypeScript types included. Works in Node 18 and later, Bun, Deno and browsers.

## Quick start

```js
import { parse } from 'stacktern';

try {
  JSON.parse('{');
} catch (error) {
  console.log(parse(error));
}
```

```js
[
  {
    functionName: 'JSON.parse',
    fileName: null,
    lineNumber: null,
    columnNumber: null,
    isNative: true,
    isEval: false,
    isAsync: false,
    isConstructor: false,
    evalOrigin: null,
    raw: '    at JSON.parse (<anonymous>)'
  },
  {
    functionName: null,
    fileName: 'file:///home/ana/app/main.mjs',
    lineNumber: 4,
    columnNumber: 8,
    // ...
  }
]
```

Firefox and Safari stacks need nothing different:

```js
parse('load@https://example.com/app.js:10:11\nasync*handler@https://example.com/app.js:14:9');
// [{ functionName: 'load', ... }, { functionName: 'handler', isAsync: true, ... }]
```

Map a production stack back to your sources:

```js
import { parse, mapFrames, createSourceMapResolver } from 'stacktern';

const map = await fetch('/assets/app.js.map').then((r) => r.json());
const frames = mapFrames(parse(error), createSourceMapResolver(map, { match: '/assets/app.js' }));
```

## API

### `parse(stackOrError, options?)`

Parses a whole stack trace and returns `StackFrame[]`, top of the stack first.

- `stackOrError`: an `error.stack` string, or any object (usually an `Error`) with a string `stack` property. An object without one gives `[]`.
- `options.runtime`: `"auto"` (default), `"v8"`, `"jsc"` or `"spidermonkey"`. Aliases: `node`, `chrome`, `deno`, `edge`, `bun` for V8; `javascriptcore`, `safari`, `webkit` for JSC; `firefox`, `gecko` for SpiderMonkey. Case insensitive.
- Auto detection: if any line looks like `    at ...`, the stack is read as V8 and only those lines count, so a message that contains `@` or `:12:3` never becomes a frame. Otherwise every line is read in the `name@location` form shared by SpiderMonkey and JavaScriptCore.
- Lines that are not frames (the message, notes such as `... 3 lines matching cause stack trace ...`, blank lines) are skipped.
- Throws `TypeError` when the input is neither a string nor an object, and `RangeError` for an unknown runtime.

### `parseFrame(line)`

Parses one line, detecting its format from the line itself. Returns a `StackFrame`, or `null` when the line is not a frame. Throws `TypeError` when `line` is not a string.

### `StackFrame`

| Field | Type | Meaning |
| --- | --- | --- |
| `functionName` | `string \| null` | The name as the engine printed it: `load`, `Foo.bar [as baz]`, `Object.<anonymous>`, `get value`, `render/<`, `global code`. `null` when there is none or the engine printed `<anonymous>`. The `async ` and `new ` prefixes are moved to the flags. |
| `fileName` | `string \| null` | The URL or path exactly as printed. V8 eval code is `<anonymous>`; SpiderMonkey eval code keeps its pseudo name, such as `https://x/app.js line 7 > eval`. `null` for native frames and unknown locations. |
| `lineNumber` | `number \| null` | 1-based. |
| `columnNumber` | `number \| null` | 1-based. |
| `isNative` | `boolean` | `native`, `[native code]`, a builtin printed as `(<anonymous>)` without a position, or `Promise.all (index N)`. |
| `isEval` | `boolean` | Code from `eval` or `new Function` (`eval at`, `> eval`, `> Function`, `eval code`). |
| `isAsync` | `boolean` | `at async` in V8, a cause prefix such as `async*` or `promise callback*` in SpiderMonkey. |
| `isConstructor` | `boolean` | `at new` in V8. |
| `evalOrigin` | `EvalOrigin \| null` | Where the eval code was created: `{ functionName, fileName, lineNumber, columnNumber, evalOrigin }`, nested for eval inside eval. |
| `raw` | `string` | The original line. |

### `format(frames, options?)`

Prints frames back as a stack trace and returns a string.

- `options.runtime`: `"v8"` (default), `"jsc"` or `"spidermonkey"`, with the same aliases as `parse`.
- `options.header`: a first line, such as `"Error: boom"`.
- Frames may be partial objects. Converting between engines is best effort for eval chains and native frames, which each engine writes differently.
- Throws `TypeError` when `frames` is not an array of objects or `header` is not a string, and `RangeError` for an unknown runtime.

V8 lines that `parse` did not normalize print back byte for byte, which the tests check on every captured Node line.

### `mapFrames(frames, resolver)`

Calls `resolver(frame, index)` for every frame and returns new frames with the fields it returned replaced (`fileName`, `lineNumber`, `columnNumber`, `functionName`). Return `null` or `undefined` to keep a frame. Frames are copied, never mutated. If any call returns a promise, `mapFrames` returns a promise. Throws `TypeError` for a non array or a non function resolver.

### `createSourceMapResolver(map, options?)`

Builds a resolver for `mapFrames` from a source map ([ECMA-426](https://tc39.es/ecma426/), version 3).

- `map`: the parsed map or its JSON text. A first line starting with `)]}'` (the XSSI guard the spec allows) is ignored. Index maps with `sections` are supported, nested ones too; sections that point to a `url` are not.
- `options.match`: which frames the map applies to: a string the `fileName` ends with, a `RegExp`, or a predicate `(fileName) => boolean`. By default every frame with a line number.
- Lookup: the segment with the greatest generated column not after the frame's column, on the same generated line, like `source-map`'s default bias. A frame without a column maps to the first mapped segment of its line. A position inside an unmapped range resolves to `null`.
- `sourceRoot` is joined to relative sources. Function names are not rewritten (the `names` entry at a call site is the callee's name, not the caller's).
- Throws `SyntaxError` for malformed JSON or mappings, `TypeError` for wrong shapes, and `Error` for a version other than 3 or invalid sections.

## Behavior notes and references

- V8: [Stack trace API](https://v8.dev/docs/stack-trace-api). The parser handles `TypeName.method [as alias]`, `new`, `async`, `Promise.all (index N)`, `eval at fn (location), <anonymous>:l:c` with any nesting, `native`, `<anonymous>`, `unknown location`, and WebAssembly locations `url:wasm-function[i]:0xoffset` (reported as line 1 and column offset + 1, the same numbers the `CallSite` API returns).
- Names and paths with parentheses: in `foo (bar) baz (/dir (copy)/a.js:1:2)` the location is the leftmost parenthesized part that looks like a location and has balanced parentheses, so both the name and the path come out whole. Unbalanced data URLs such as `data:,x(` still parse.
- `http://host:8080:5` is read as port 8080, line 5.
- SpiderMonkey: [Error.prototype.stack on MDN](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Error/stack). `name@url:line:col`, cause prefixes (`async*`, `promise callback*`, `setTimeout handler*`), anonymous naming such as `outer/<`, and eval pseudo names `url line N > eval line M > Function`, which become an `evalOrigin` chain.
- JavaScriptCore: `name@url:line:col`, `global code`, `module code`, `eval code`, `[native code]`.
- Bun runs JavaScriptCore but prints V8 style lines; it also prints `native:1:11`, `unknown` and line only positions, which are handled.
- React Native (Hermes) `address at bundle:1:2` locations are handled.

### Fixture corpus

| File | Source | Stacks |
| --- | --- | --- |
| `test/fixtures/captured-node.json` | Captured from Node 24.16.0 on Windows, with V8's `CallSite` data as the expected frames | 27 |
| `test/fixtures/captured-bun.json` | Captured from Bun 1.3.14 on Windows | 27 |
| `test/fixtures/hand-written.json` | Hand written from the documented formats: Chrome, Node, Deno, Edge Legacy, Hermes, Firefox, Safari | 17 |

`npm run capture` (or `bun scripts/capture-fixtures.mjs`) records them again. Only the repository path is rewritten, to `C:\Users\Dev User\stacktern`.

## Benchmarks

`npm run bench`, Node 24.16.0, Windows 10 x64, AMD Ryzen 7 7800X3D, median of 7 runs. Competitors were installed in a scratch directory and passed with `--compare=<dir>`.

| Workload | stacktern | error-stack-parser 2.1.4 | stacktrace-parser 0.1.11 |
| --- | ---: | ---: | ---: |
| One Node stack, 5 frames | 420.8k ops/s | 105.7k ops/s | 303.6k ops/s |
| V8 corpus, 35 stacks | 11.9k ops/s | 3.3k ops/s | 7.3k ops/s |
| Firefox and Safari corpus, 7 stacks | 93.8k ops/s | 22.9k ops/s | 27.2k ops/s |
| Whole corpus, 71 stacks | 5.9k ops/s | 1.8k ops/s | 3.4k ops/s |

Source map lookups (1000 lookups in an 80,000 segment map, construction not included):

| stacktern | `node:module` SourceMap (native) | source-map-js 1.3.0 |
| ---: | ---: | ---: |
| 68.4k ops/s | 15.5k ops/s | 3.2k ops/s |

`createSourceMapResolver` decodes the whole `mappings` string up front, so creating one costs more than a lookup; reuse the resolver.

### Accuracy

`node bench/accuracy.mjs --compare=<dir>` scores each parser field by field (`functionName`, `fileName`, `lineNumber`, `columnNumber`) on the 44 stacks with expected frames (200 frames), after aligning the frame lists so a dropped frame only costs itself.

| Parser | All | Node 24 (captured) | Chrome | Node | Deno | Edge Legacy | React Native | Firefox | Safari |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stacktern | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| error-stack-parser 2.1.4 | 83.8% | 87.1% | 67.0% | 90.6% | 87.5% | 100% | 83.3% | 77.3% | 81.3% |
| stacktrace-parser 0.1.11 | 85.0% | 87.7% | 73.8% | 100% | 87.5% | 100% | 91.7% | 77.3% | 73.1% |

Read this with care: the expected values follow stacktern's conventions, which for the captured Node stacks are V8's own `CallSite` values. Part of the gap is convention rather than error; for example both libraries report a V8 eval frame at the `eval` call site instead of the position inside the eval code.

## Size

Measured with `npm run size` (`bun build --minify`, then zlib):

| Import | Minified | gzip | brotli |
| --- | ---: | ---: | ---: |
| Everything | 12.0 kB | 4.6 kB | 4.1 kB |
| `parse` and `parseFrame` only | 5.6 kB | 2.3 kB | 2.1 kB |

## Compatibility

| Runtime | Status |
| --- | --- |
| Node 18, 20, 22, 24 | Tested in CI (Linux; Windows and macOS on 24) |
| Bun | Full test suite passes locally (1.3.14) and in CI |
| Deno | Tested in CI |
| Browsers | Any ES2019 browser (Chrome 73, Firefox 67, Safari 12.1 and later). Parsing works for stacks from any engine, wherever it runs. |

`sideEffects: false` and named exports: bundlers drop what you do not import.

## Why not X

- **[error-stack-parser](https://www.npmjs.com/package/error-stack-parser)** is the long standing choice and returns rich `StackFrame` objects. In version 2.1.4 it keeps `async ` and `new ` in function names, drops builtin frames such as `at Array.map (<anonymous>)` and `at async Promise.all (index 1)`, removes parentheses from names and paths (`/home/my app (copy)/a.js` becomes `/home/my app copy/a.js`), throws on an empty stack, and in `name@location` stacks reads a message line such as `Error: mail a@b.c` as a frame.
- **[stacktrace-parser](https://www.npmjs.com/package/stacktrace-parser)** is very small. In version 0.1.11 it keeps `async ` and `new ` in names, keeps Firefox's `async*` prefix, drops `Promise.all (index N)` and WebAssembly frames, and has no flags for native, eval, async or constructor frames.
- Neither prints stacks back or applies source maps. If you already use one of them and it covers your stacks, it is fine to keep it.

These behaviors were checked by running both packages on the same inputs (`bench/accuracy.mjs`).

## FAQ

**Can I parse a stack from Safari while running in Node?** Yes. The format is detected from the text, not from the current runtime.

**Why is `fileName` `<anonymous>` for eval frames?** That is what V8 prints and what its `CallSite` API reports. The place where eval was called is in `evalOrigin`.

**Does it read `error.cause` or `AggregateError.errors`?** No, it parses one stack. Call `parse` on each error you care about.

**Does it support Error.prepareStackTrace output?** If your hook returns a string in a supported format, yes. If it returns something else, `error.stack` is that something else.

**Why not use the CallSite API directly?** It only exists in V8, only for errors created in the same process, and only if you install the hook before the stack is formatted. stacktern works on the text you already have, from logs, crash reports or other engines.

## Website

The [website](https://kwy404.github.io/stacktern/) has a live playground: paste a stack, pick a runtime and see the frames. It is built with [Monsoon](https://github.com/kwy404/monsoon), [Voodoo.js](https://github.com/kwy404/Voodoo.js) and [glyphfox](https://github.com/kwy404/glyphfox).

## License

[MIT](LICENSE). Made by [Alexandre Kohler](https://github.com/kwy404).
