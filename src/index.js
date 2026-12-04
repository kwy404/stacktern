/**
 * stacktern: parse any JavaScript stack trace, from any runtime.
 *
 * Supported formats:
 * - V8 (Node, Chrome, Deno, Edge) and Bun, which prints V8 style lines:
 *   "    at name (location)" and "    at location".
 *   Reference: https://v8.dev/docs/stack-trace-api
 * - SpiderMonkey (Firefox): "name@location", with "async*" style cause
 *   prefixes and "file line N > eval" pseudo file names.
 *   Reference: https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Error/stack
 * - JavaScriptCore (Safari): "name@location", "global code@...", "[native code]".
 *
 * @module stacktern
 */

/**
 * @typedef {object} EvalOrigin
 * @property {string | null} functionName
 * @property {string | null} fileName
 * @property {number | null} lineNumber
 * @property {number | null} columnNumber
 * @property {EvalOrigin | null} evalOrigin
 */

/**
 * @typedef {object} StackFrame
 * @property {string | null} functionName
 * @property {string | null} fileName
 * @property {number | null} lineNumber
 * @property {number | null} columnNumber
 * @property {boolean} isNative
 * @property {boolean} isEval
 * @property {boolean} isAsync
 * @property {boolean} isConstructor
 * @property {EvalOrigin | null} evalOrigin
 * @property {string} raw
 */

const V8_ANY = /^\s*at\s+\S/m;
const WASM = /:wasm-function\[\d+\]:0x([\da-f]+)$/i;
const HOST_ONLY = /^[a-z][\w+.-]*:\/\/[^/]*$/i;
const SCHEME = /^[a-z][\w+.-]*:/i;
const SM_EVAL = /^ line (\d+) > ([^>]+)$/;
const SM_EVAL_END = / line \d+ > [^>]+$/;
/** Upper bound on eval nesting and name candidates, so hostile input stays linear. */
const MAX_DEPTH = 32;
const SM_CAUSE = /^[a-z][\w .]*$/i;
const JSC_BARE = /^(?:global|eval|module) code$/;

const RUNTIMES = {
  auto: 'auto',
  v8: 'v8',
  node: 'v8',
  chrome: 'v8',
  deno: 'v8',
  edge: 'v8',
  bun: 'v8',
  jsc: 'jsc',
  javascriptcore: 'jsc',
  safari: 'jsc',
  webkit: 'jsc',
  spidermonkey: 'spidermonkey',
  firefox: 'spidermonkey',
  gecko: 'spidermonkey',
};

/** @param {number} c */
const isSpace = (c) => c === 32 || (c >= 9 && c <= 13) || c === 160;
/** @param {number} c */
const isDigit = (c) => c >= 48 && c <= 57;

/**
 * Finds a trailing ":line" or ":line:column" without a regular expression
 * (this runs once or more per frame).
 * @param {string} text
 * @returns {[number, number, number] | null} [index of the first ":", line, column or -1]
 */
function tail(text) {
  const end = text.length;
  let i = end;
  while (i > 0 && isDigit(text.charCodeAt(i - 1))) i--;
  if (i === end || i === 0 || text.charCodeAt(i - 1) !== 58) return null;
  const last = +text.slice(i, end);
  const j = i - 1;
  let k = j;
  while (k > 0 && isDigit(text.charCodeAt(k - 1))) k--;
  if (k < j && k > 0 && text.charCodeAt(k - 1) === 58) return [k - 1, +text.slice(k, j), last];
  return [j, last, -1];
}

/**
 * Returns the text after "at " in a V8 frame line, trimmed, or null when the
 * line is not one.
 * @param {string} line
 */
function v8Body(line) {
  const n = line.length;
  let i = 0;
  while (i < n && isSpace(line.charCodeAt(i))) i++;
  if (line.charCodeAt(i) !== 97 || line.charCodeAt(i + 1) !== 116) return null;
  i += 2;
  const gap = i;
  while (i < n && isSpace(line.charCodeAt(i))) i++;
  if (i === gap || i === n) return null;
  let e = n;
  while (isSpace(line.charCodeAt(e - 1))) e--;
  return line.slice(i, e);
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function describe(value) {
  return value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
}

/**
 * @param {unknown} options
 * @param {string} fallback
 * @param {string} fn
 * @returns {string}
 */
function readRuntime(options, fallback, fn) {
  if (options === undefined || options === null) return fallback;
  if (typeof options !== 'object') {
    throw new TypeError(`stacktern: ${fn}() options must be an object, got ${describe(options)}`);
  }
  const name = /** @type {{ runtime?: unknown }} */ (options).runtime;
  if (name === undefined) return fallback;
  const key = typeof name === 'string' ? name.toLowerCase() : '';
  const runtime = Object.prototype.hasOwnProperty.call(RUNTIMES, key) ? RUNTIMES[key] : '';
  if (!runtime || (runtime === 'auto' && fn !== 'parse')) {
    throw new RangeError(
      `stacktern: unknown runtime ${JSON.stringify(name)}, expected one of ` +
        Object.keys(RUNTIMES)
          .filter((k) => fn === 'parse' || k !== 'auto')
          .join(', '),
    );
  }
  return runtime;
}

/**
 * @param {string} raw
 * @returns {StackFrame}
 */
function blank(raw) {
  return {
    functionName: null,
    fileName: null,
    lineNumber: null,
    columnNumber: null,
    isNative: false,
    isEval: false,
    isAsync: false,
    isConstructor: false,
    evalOrigin: null,
    raw,
  };
}

/**
 * True when every ")" in `text` closes a "(" opened before it, and all are closed.
 * @param {string} text
 */
function balanced(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 40) depth++;
    else if (c === 41 && --depth < 0) return false;
  }
  return depth === 0;
}

/**
 * Whether a V8 location string (the part inside the final parentheses) is plausible.
 * @param {string} loc
 */
function isV8Location(loc) {
  return (
    tail(loc) !== null ||
    WASM.test(loc) ||
    loc.startsWith('eval at ') ||
    loc === 'native' ||
    loc === '<anonymous>' ||
    loc === 'unknown location' ||
    loc === 'unknown' ||
    /^index \d+$/.test(loc)
  );
}

/**
 * Finds where the location starts in "name (location)". Returns the index of
 * the opening parenthesis, or -1. The leftmost candidate whose content is a
 * plausible, balanced location wins, which handles names such as
 * "foo (bar)" and paths such as "/dir (copy)/a.js".
 * @param {string} body text ending with ")"
 */
function locationStart(body) {
  let plausible = -1;
  let other = -1;
  const first = body.indexOf(' (');
  let open = body.charCodeAt(0) === 40 ? 0 : first < 0 ? -1 : first + 1;
  // Real frames have a handful of candidates; the cap keeps hostile input linear.
  for (let tries = 0; open >= 0 && tries < MAX_DEPTH; tries++) {
    const loc = body.slice(open + 1, -1);
    if (loc.startsWith('eval at ')) return open;
    if (isV8Location(loc)) {
      if (balanced(loc)) return open;
      if (plausible < 0) plausible = open;
    } else if (other < 0 && balanced(loc)) {
      other = open;
    }
    const next = body.indexOf(' (', open);
    open = next < 0 ? -1 : next + 1;
  }
  return plausible >= 0 ? plausible : other;
}

/**
 * Splits "path:line:col" (or "path:line") into parts. WebAssembly locations
 * ("url:wasm-function[i]:0xoffset") become line 1 and column offset + 1, the
 * same numbers V8's CallSite API reports.
 * @param {string} loc
 * @param {{ fileName: string | null, lineNumber: number | null, columnNumber: number | null }} into
 */
function setPosition(loc, into) {
  const t = tail(loc);
  let m;
  if (t && loc.includes('://') && HOST_ONLY.test(loc.slice(0, t[0]))) {
    // "http://host:8080" or "http://host:8080:5": the first number is a port.
    if (t[2] >= 0) into.lineNumber = t[2];
    loc = loc.slice(0, t[0]) + ':' + t[1];
  } else if (t) {
    into.lineNumber = t[1];
    if (t[2] >= 0) into.columnNumber = t[2];
    loc = loc.slice(0, t[0]);
  } else if ((m = WASM.exec(loc))) {
    into.lineNumber = 1;
    into.columnNumber = parseInt(m[1], 16) + 1;
    loc = loc.slice(0, m.index);
  }
  into.fileName = loc || null;
}

/**
 * Parses "eval at NAME (LOCATION)[, REST]" as printed by V8.
 * @param {string} text starts with "eval at "
 * @returns {{ origin: EvalOrigin, rest: string }}
 */
function parseV8EvalOrigin(text, depth) {
  const open = text.indexOf(' (', 8);
  /** @type {EvalOrigin} */
  const origin = { functionName: null, fileName: null, lineNumber: null, columnNumber: null, evalOrigin: null };
  if (open < 0) {
    origin.functionName = text.slice(8) || null;
    return { origin, rest: '' };
  }
  let close = -1;
  for (let i = open + 1, depth = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 40) depth++;
    else if (c === 41 && --depth === 0) {
      close = i;
      break;
    }
  }
  const comma = text.lastIndexOf('), ');
  if (close < 0 || (comma > close && !balanced(text.slice(open + 2, close)))) close = comma < 0 ? text.length : comma;
  const name = text.slice(8, open);
  origin.functionName = name === '<anonymous>' || name === '' ? null : name;
  const inner = text.slice(open + 2, close);
  const rest = text.slice(close + 1).replace(/^, /, '');
  v8Location(inner, origin, depth + 1);
  return { origin, rest };
}

/**
 * Fills fileName, positions and eval data from a V8 location.
 * @param {string} loc
 * @param {any} into a StackFrame or EvalOrigin
 * @param {number} [depth] eval nesting so far
 * @returns {boolean} whether the location denotes native code
 */
function v8Location(loc, into, depth = 0) {
  if (loc.startsWith('eval at ') && depth < MAX_DEPTH) {
    const { origin, rest } = parseV8EvalOrigin(loc, depth);
    into.evalOrigin = origin;
    if ('isEval' in into) into.isEval = true;
    loc = rest;
  }
  if (loc.startsWith('address at ')) loc = loc.slice(11);
  if (loc === 'native' || loc === '<anonymous>' || /^index \d+$/.test(loc) || /^native(?::\d+)+$/.test(loc)) {
    return true;
  }
  if (loc === 'unknown location' || loc === 'unknown' || loc === '') return false;
  setPosition(loc, into);
  return false;
}

/**
 * @param {string} line
 * @returns {StackFrame | null}
 */
function parseV8(line) {
  let body = v8Body(line);
  if (body === null) return null;
  const frame = blank(line);
  if (body.startsWith('async ') && body.charCodeAt(6) !== 40) {
    frame.isAsync = true;
    body = body.slice(6);
  }
  if (body.startsWith('new ') && body.charCodeAt(4) !== 40) {
    frame.isConstructor = true;
    body = body.slice(4);
  }
  let loc = body;
  if (body.charCodeAt(body.length - 1) === 41) {
    const open = locationStart(body);
    if (open >= 0) {
      const name = body.slice(0, open).trimEnd();
      frame.functionName = name === '<anonymous>' || name === '' ? null : name;
      loc = body.slice(open + 1, -1);
    }
  }
  if (loc === body && !isV8Location(loc) && !SCHEME.test(loc) && !/[/\\]/.test(loc)) {
    // Prose such as "    at least one item" inside a message is not a frame.
    return null;
  }
  frame.isNative = v8Location(loc, frame);
  return frame;
}

/**
 * Builds the eval origin chain from a SpiderMonkey pseudo file name such as
 * "https://x/a.js line 2 > eval line 1 > Function".
 * @param {string} fileName
 * @returns {EvalOrigin | null}
 */
function smEvalOrigin(fileName) {
  /** @type {EvalOrigin | null} */
  let first = null;
  /** @type {EvalOrigin | null} */
  let last = null;
  let name = fileName;
  for (let depth = 0; depth < MAX_DEPTH; depth++) {
    const at = name.lastIndexOf(' line ');
    const m = at < 0 ? null : SM_EVAL.exec(name.slice(at));
    if (!m) break;
    const base = name.slice(0, at);
    /** @type {EvalOrigin} */
    const origin = { functionName: null, fileName: base || null, lineNumber: +m[1], columnNumber: null, evalOrigin: null };
    if (last) last.evalOrigin = origin;
    else first = origin;
    last = origin;
    name = base;
  }
  return first;
}

/**
 * Whether the text after "@" can be a SpiderMonkey or JavaScriptCore location.
 * @param {string} loc
 */
function isAtLocation(loc) {
  return loc === '[native code]' || tail(loc) !== null || SCHEME.test(loc) || loc.charCodeAt(0) === 47 || SM_EVAL_END.test(loc);
}

/**
 * @param {string} line
 * @returns {StackFrame | null}
 */
function parseAt(line) {
  const text = line.trim();
  if (!text) return null;
  const frame = blank(line);
  const at = text.indexOf('@');
  if (at < 0) {
    if (text === '[native code]') {
      frame.isNative = true;
      return frame;
    }
    if (!JSC_BARE.test(text)) return null;
    frame.functionName = text;
    frame.isEval = text === 'eval code';
    return frame;
  }
  let name = text.slice(0, at);
  const loc = text.slice(at + 1);
  if (loc ? !isAtLocation(loc) : name.includes(' ') && !JSC_BARE.test(name)) return null;
  const star = name.indexOf('*');
  if (star > 0 && SM_CAUSE.test(name.slice(0, star))) {
    frame.isAsync = true;
    name = name.slice(star + 1);
  }
  frame.functionName = name || null;
  if (name === 'eval code') frame.isEval = true;
  if (loc === '[native code]') {
    frame.isNative = true;
    return frame;
  }
  setPosition(loc, frame);
  const origin = frame.fileName && smEvalOrigin(frame.fileName);
  if (origin) {
    frame.isEval = true;
    frame.evalOrigin = origin;
  } else if (frame.fileName === 'debugger eval code') {
    frame.isEval = true;
  }
  return frame;
}

/**
 * Parses a whole stack trace.
 *
 * @param {string | { stack?: unknown }} stackOrError an `error.stack` string, or
 *   any object (usually an Error) with a string `stack` property.
 * @param {{ runtime?: string }} [options] `runtime` forces a format: "v8"
 *   (also "node", "chrome", "deno", "edge", "bun"), "jsc" (also "safari",
 *   "webkit"), "spidermonkey" (also "firefox", "gecko") or "auto" (default).
 * @returns {StackFrame[]} the frames, top of the stack first. Lines that are not
 *   frames (the message, blank lines, notes) are skipped.
 * @throws {TypeError} when the input is neither a string nor an object.
 * @throws {RangeError} when `options.runtime` is unknown.
 */
export function parse(stackOrError, options) {
  /** @type {string} */
  let stack;
  if (typeof stackOrError === 'string') {
    stack = stackOrError;
  } else if (stackOrError !== null && (typeof stackOrError === 'object' || typeof stackOrError === 'function')) {
    const value = /** @type {{ stack?: unknown }} */ (stackOrError).stack;
    if (typeof value !== 'string') return [];
    stack = value;
  } else {
    throw new TypeError(
      `stacktern: parse() expects a stack string or an Error, got ${describe(stackOrError)}`,
    );
  }
  let runtime = readRuntime(options, 'auto', 'parse');
  if (runtime === 'auto') runtime = V8_ANY.test(stack) ? 'v8' : 'at';
  const lines = stack.split('\n');
  /** @type {StackFrame[]} */
  const frames = [];
  const one = runtime === 'v8' ? parseV8 : parseAt;
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (line.charCodeAt(line.length - 1) === 13) line = line.slice(0, -1);
    const frame = one(line);
    if (frame) frames.push(frame);
  }
  return frames;
}

/**
 * Parses one line of a stack trace, detecting the format from the line itself.
 *
 * @param {string} line
 * @returns {StackFrame | null} null when the line is not a stack frame.
 * @throws {TypeError} when `line` is not a string.
 */
export function parseFrame(line) {
  if (typeof line !== 'string') {
    throw new TypeError(`stacktern: parseFrame() expects a string, got ${describe(line)}`);
  }
  if (line.charCodeAt(line.length - 1) === 13) line = line.slice(0, -1);
  return v8Body(line) !== null ? parseV8(line) : parseAt(line);
}

/**
 * @param {unknown} frames
 * @param {string} fn
 * @returns {asserts frames is any[]}
 */
function assertFrames(frames, fn) {
  if (!Array.isArray(frames)) {
    throw new TypeError(`stacktern: ${fn}() expects an array of frames, got ${describe(frames)}`);
  }
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f === null || typeof f !== 'object') {
      throw new TypeError(`stacktern: ${fn}() frame ${i} must be an object, got ${describe(f)}`);
    }
  }
}

/**
 * @param {{ fileName?: string | null, lineNumber?: number | null, columnNumber?: number | null }} f
 */
function position(f) {
  let out = f.fileName || '';
  if (f.lineNumber != null) {
    out += ':' + f.lineNumber;
    if (f.columnNumber != null) out += ':' + f.columnNumber;
  }
  return out;
}

/**
 * @param {EvalOrigin} origin
 * @returns {string}
 */
function v8Origin(origin) {
  const where = origin.evalOrigin ? v8Origin(origin.evalOrigin) : position(origin) || '<anonymous>';
  return `eval at ${origin.functionName || '<anonymous>'} (${where})`;
}

/**
 * @param {EvalOrigin} origin
 * @returns {string}
 */
function smOriginName(origin) {
  const base = origin.evalOrigin ? smOriginName(origin.evalOrigin) : origin.fileName || '';
  return origin.lineNumber != null ? `${base} line ${origin.lineNumber} > eval` : base;
}

/**
 * @param {any} f
 * @returns {string}
 */
function v8Line(f) {
  let loc;
  if (f.isNative && !f.fileName) {
    loc = 'native';
  } else {
    loc = position(f);
    if (f.isEval && f.evalOrigin) loc = v8Origin(f.evalOrigin) + (loc ? ', ' + loc : '');
    else if (!loc) loc = 'unknown location';
  }
  let name = f.functionName || (f.isConstructor ? '<anonymous>' : '');
  if (f.isConstructor) name = 'new ' + name;
  const body = name ? `${name} (${loc})` : loc;
  return '    at ' + (f.isAsync ? 'async ' : '') + body;
}

/**
 * @param {any} f
 * @param {boolean} gecko
 * @returns {string}
 */
function atLine(f, gecko) {
  let loc;
  if (f.isNative && !f.fileName) {
    loc = gecko ? '' : '[native code]';
  } else {
    let file = f.fileName || '';
    if (gecko && f.isEval && f.evalOrigin && !SM_EVAL_END.test(file)) file = smOriginName(f.evalOrigin) + (f.evalOrigin.lineNumber != null ? '' : ' > eval');
    loc = position({ fileName: file, lineNumber: f.lineNumber, columnNumber: f.columnNumber });
  }
  const name = f.functionName || '';
  return (gecko && f.isAsync ? 'async*' : '') + name + '@' + loc;
}

/**
 * Prints frames back as a stack trace in the style of one engine. Converting
 * between engines is best effort: eval chains and native frames are written
 * in the closest form the target engine uses.
 *
 * @param {ArrayLike<Partial<StackFrame>>} frames
 * @param {{ runtime?: string, header?: string }} [options] `runtime` defaults to
 *   "v8"; `header` is written as the first line (for example "Error: boom").
 * @returns {string}
 * @throws {TypeError} when frames is not an array of objects or header is not a string.
 * @throws {RangeError} when `options.runtime` is unknown.
 */
export function format(frames, options) {
  assertFrames(frames, 'format');
  const runtime = readRuntime(options, 'v8', 'format');
  const header = options ? /** @type {{ header?: unknown }} */ (options).header : undefined;
  if (header !== undefined && typeof header !== 'string') {
    throw new TypeError(`stacktern: format() header must be a string, got ${describe(header)}`);
  }
  const out = header !== undefined ? [header] : [];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    out.push(runtime === 'v8' ? v8Line(f) : atLine(f, runtime === 'spidermonkey'));
  }
  return out.join('\n');
}

const MAPPED = ['functionName', 'fileName', 'lineNumber', 'columnNumber'];

/**
 * @param {StackFrame} frame
 * @param {any} result
 * @returns {StackFrame}
 */
function merge(frame, result) {
  const out = { ...frame };
  if (result !== null && typeof result === 'object') {
    for (const key of MAPPED) if (result[key] !== undefined) /** @type {any} */ (out)[key] = result[key];
  }
  return out;
}

/**
 * Rewrites frames through a resolver, for example to apply source maps. The
 * resolver is called once per frame with `(frame, index)` and returns the
 * fields to replace (`fileName`, `lineNumber`, `columnNumber`,
 * `functionName`), or null to keep the frame as it is. Frames are copied, never
 * mutated. If any call returns a promise, the result is a promise.
 *
 * @template {StackFrame} F
 * @param {F[]} frames
 * @param {(frame: F, index: number) => any} resolver
 * @returns {F[] | Promise<F[]>}
 * @throws {TypeError} when frames is not an array of objects or resolver is not a function.
 */
export function mapFrames(frames, resolver) {
  assertFrames(frames, 'mapFrames');
  if (typeof resolver !== 'function') {
    throw new TypeError(`stacktern: mapFrames() expects a resolver function, got ${describe(resolver)}`);
  }
  const results = new Array(frames.length);
  let async = false;
  for (let i = 0; i < frames.length; i++) {
    const r = resolver(frames[i], i);
    if (r !== null && typeof r === 'object' && typeof r.then === 'function') async = true;
    results[i] = r;
  }
  if (!async) return /** @type {F[]} */ (frames.map((f, i) => merge(f, results[i])));
  return Promise.all(results).then((rs) => /** @type {F[]} */ (frames.map((f, i) => merge(f, rs[i]))));
}

/* Source maps (ECMA-426, Source Map Format v3). */

const B64 = new Int8Array(128).fill(-1);
'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  .split('')
  .forEach((c, i) => (B64[c.charCodeAt(0)] = i));

/**
 * Decodes the "mappings" string into one flat array per generated line:
 * [column, source, line, sourceColumn, ...], with source -1 for segments that
 * map to nothing.
 * @param {string} mappings
 * @param {number} sourceCount
 * @returns {number[][]}
 */
function decodeMappings(mappings, sourceCount) {
  /** @type {number[][]} */
  const lines = [];
  let line = [];
  let sorted = true;
  let col = 0;
  let src = 0;
  let srcLine = 0;
  let srcCol = 0;
  let i = 0;
  const n = mappings.length;
  const fields = [0, 0, 0, 0, 0];
  const finishLine = () => {
    if (!sorted) {
      const segs = [];
      for (let k = 0; k < line.length; k += 4) segs.push(line.slice(k, k + 4));
      segs.sort((a, b) => a[0] - b[0]);
      line = segs.flat();
    }
    lines.push(line);
    line = [];
    sorted = true;
    col = 0;
  };
  while (i <= n) {
    const c = i < n ? mappings.charCodeAt(i) : 59;
    if (c === 59) {
      finishLine();
      i++;
      continue;
    }
    if (c === 44) {
      i++;
      continue;
    }
    let count = 0;
    while (i < n) {
      const ch = mappings.charCodeAt(i);
      if (ch === 44 || ch === 59) break;
      let value = 0;
      let shift = 0;
      let digit;
      do {
        const code = i < n ? mappings.charCodeAt(i++) : -1;
        digit = code >= 0 && code < 128 ? B64[code] : -1;
        if (digit < 0) {
          throw new SyntaxError(
            code < 0
              ? 'stacktern: invalid source map mappings, unexpected end of a VLQ value'
              : `stacktern: invalid source map mappings, unexpected character ${JSON.stringify(String.fromCharCode(code))} at ${i - 1}`,
          );
        }
        if (shift > 30) throw new SyntaxError('stacktern: invalid source map mappings, VLQ value too large');
        value += (digit & 31) * 2 ** shift;
        shift += 5;
      } while (digit & 32);
      const half = Math.floor(value / 2);
      if (count === 5) throw new SyntaxError('stacktern: invalid source map mappings, segment with more than 5 fields');
      fields[count++] = value % 2 ? -half : half;
    }
    if (count === 2 || count === 3) {
      throw new SyntaxError(`stacktern: invalid source map mappings, segment with ${count} fields`);
    }
    col += fields[0];
    const last = line.length ? line[line.length - 4] : -1;
    if (col < last) sorted = false;
    if (count >= 4) {
      src += fields[1];
      srcLine += fields[2];
      srcCol += fields[3];
      if (src < 0 || src >= sourceCount) {
        throw new SyntaxError(`stacktern: invalid source map mappings, source index ${src} out of range`);
      }
      line.push(col, src, srcLine, srcCol);
    } else {
      line.push(col, -1, 0, 0);
    }
  }
  return lines;
}

/**
 * @typedef {{ line: number, column: number, source: string | null, sourceIndex: number }} Original
 * @typedef {(line: number, column: number | null) => Original | null} Lookup
 */

/**
 * @param {unknown} input
 * @param {number} depth
 * @returns {Lookup}
 */
function compileMap(input, depth) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError(`stacktern: source map must be an object or a JSON string, got ${describe(input)}`);
  }
  const map = /** @type {any} */ (input);
  if (map.version !== 3) throw new Error(`stacktern: unsupported source map version ${JSON.stringify(map.version)}, expected 3`);
  if (Array.isArray(map.sections)) return compileSections(map.sections, depth);
  if (typeof map.mappings !== 'string') throw new TypeError('stacktern: source map "mappings" must be a string');
  if (!Array.isArray(map.sources)) throw new TypeError('stacktern: source map "sources" must be an array');
  const root = typeof map.sourceRoot === 'string' ? map.sourceRoot : '';
  /** @type {(string | null)[]} */
  const sources = map.sources.map((/** @type {unknown} */ s) => {
    if (typeof s !== 'string') return null;
    if (!root || SCHEME.test(s)) return s;
    return root.endsWith('/') ? root + s : root + '/' + s;
  });
  const lines = decodeMappings(map.mappings, sources.length);
  return (line, column) => {
    const segs = lines[line];
    if (!segs || !segs.length) return null;
    let k;
    if (column === null) {
      for (k = 0; k < segs.length && segs[k + 1] < 0; k += 4);
      if (k >= segs.length) return null;
    } else {
      let lo = 0;
      let hi = segs.length / 4 - 1;
      k = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (segs[mid * 4] <= column) {
          k = mid * 4;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      if (k < 0 || segs[k + 1] < 0) return null;
    }
    return { line: segs[k + 2], column: segs[k + 3], source: sources[segs[k + 1]], sourceIndex: segs[k + 1] };
  };
}

/**
 * Index maps (ECMA-426 section "Index source map").
 * @param {any[]} sections
 * @param {number} depth
 * @returns {Lookup}
 */
function compileSections(sections, depth) {
  if (depth > 8) throw new Error('stacktern: source map sections are nested too deeply');
  let prevLine = -1;
  let prevCol = -1;
  const parts = sections.map((s, i) => {
    const off = s && s.offset;
    if (!off || !Number.isInteger(off.line) || !Number.isInteger(off.column) || off.line < 0 || off.column < 0) {
      throw new TypeError(`stacktern: source map section ${i} needs an offset with integer line and column`);
    }
    if (off.line < prevLine || (off.line === prevLine && off.column < prevCol)) {
      throw new Error(`stacktern: source map section ${i} is out of order`);
    }
    if (s.map === undefined) {
      throw new Error(`stacktern: source map section ${i} has no "map" (sections with "url" are not supported)`);
    }
    prevLine = off.line;
    prevCol = off.column;
    return { line: off.line, column: off.column, lookup: compileMap(s.map, depth + 1) };
  });
  return (line, column) => {
    let found = null;
    for (const p of parts) {
      if (p.line < line || (p.line === line && (column === null ? p.column === 0 : p.column <= column))) found = p;
      else break;
    }
    if (!found) return null;
    const rel = line - found.line;
    return found.lookup(rel, column === null ? null : rel === 0 ? column - found.column : column);
  };
}

/**
 * Creates a resolver for {@link mapFrames} from a version 3 source map
 * (ECMA-426), including index maps with "sections". Frame positions are
 * 1-based and are converted to the 0-based positions source maps use. A frame
 * maps to the segment with the greatest generated column not after its column
 * on the same line; a frame without a column maps to the first mapped segment
 * of its line.
 *
 * @param {object | string} map the parsed source map, or its JSON text (an
 *   XSSI prefix line starting with ")]}'" is ignored).
 * @param {{ match?: string | RegExp | ((fileName: string | null) => boolean) }} [options]
 *   `match` limits the resolver to frames whose fileName ends with the string,
 *   matches the RegExp, or passes the function. By default every frame with a
 *   line number is resolved.
 * @returns {(frame: Partial<StackFrame>) => { fileName: string, lineNumber: number, columnNumber: number } | null}
 * @throws {SyntaxError} when the JSON or the mappings are malformed.
 * @throws {TypeError} when the map or options have the wrong shape.
 * @throws {Error} when the version is not 3 or sections are invalid.
 */
export function createSourceMapResolver(map, options) {
  let input = map;
  if (typeof input === 'string') {
    let text = input;
    if (text.startsWith(")]}'")) text = text.slice(text.indexOf('\n') + 1);
    try {
      input = JSON.parse(text);
    } catch (e) {
      throw new SyntaxError(`stacktern: source map is not valid JSON (${/** @type {Error} */ (e).message})`);
    }
  }
  const lookup = compileMap(input, 0);
  const match = options == null ? undefined : /** @type {any} */ (options).match;
  if (options != null && typeof options !== 'object') {
    throw new TypeError(`stacktern: createSourceMapResolver() options must be an object, got ${describe(options)}`);
  }
  /** @type {(name: string | null) => boolean} */
  let test;
  if (match === undefined) test = () => true;
  else if (typeof match === 'string') test = (name) => name !== null && name.endsWith(match);
  else if (match instanceof RegExp) test = (name) => name !== null && (match.lastIndex = 0, match.test(name));
  else if (typeof match === 'function') test = (name) => !!match(name);
  else throw new TypeError(`stacktern: options.match must be a string, RegExp or function, got ${describe(match)}`);
  return (frame) => {
    if (!frame || typeof frame.lineNumber !== 'number' || frame.lineNumber < 1) return null;
    if (!test(frame.fileName == null ? null : frame.fileName)) return null;
    const col = typeof frame.columnNumber === 'number' && frame.columnNumber >= 1 ? frame.columnNumber - 1 : null;
    const hit = lookup(frame.lineNumber - 1, col);
    if (!hit || hit.source === null) return null;
    return { fileName: hit.source, lineNumber: hit.line + 1, columnNumber: hit.column + 1 };
  };
}
