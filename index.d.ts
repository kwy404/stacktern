/**
 * stacktern: parse any JavaScript stack trace, from any runtime.
 * @packageDocumentation
 */

/** Where eval'd code (or code made with `new Function`) was created. */
export interface EvalOrigin {
  /** The function that called eval, or null when the engine printed none (or "<anonymous>"). */
  functionName: string | null;
  /** The script that called eval. null when the origin is itself eval code without a position. */
  fileName: string | null;
  /** 1-based line of the eval call. */
  lineNumber: number | null;
  /** 1-based column of the eval call. SpiderMonkey does not print one. */
  columnNumber: number | null;
  /** The next origin out, for eval inside eval. */
  evalOrigin: EvalOrigin | null;
}

/** One line of a stack trace. */
export interface StackFrame {
  /**
   * The name as the engine printed it, for example "load", "Foo.bar [as baz]",
   * "Object.<anonymous>", "get value", "render/<" or "global code". null when
   * the engine printed none, or printed "<anonymous>". The "async " and "new "
   * prefixes are removed and reported by `isAsync` and `isConstructor`.
   */
  functionName: string | null;
  /**
   * The script URL or path, exactly as printed: "file:///...", "C:\\...",
   * "node:fs", "webpack://...", "blob:...", "data:...". For V8 eval code it is
   * "<anonymous>"; for SpiderMonkey eval code it is the pseudo name such as
   * "https://x/app.js line 7 > eval". null for native frames and unknown locations.
   */
  fileName: string | null;
  /** 1-based line. WebAssembly frames use line 1, like V8's CallSite API. */
  lineNumber: number | null;
  /** 1-based column. WebAssembly frames use the byte offset plus 1. */
  columnNumber: number | null;
  /** Native or built-in code: "native", "[native code]", "(<anonymous>)" with no position, "(index N)". */
  isNative: boolean;
  /** Code run by eval or `new Function` ("eval at", "> eval", "> Function", "eval code"). */
  isEval: boolean;
  /** An async frame ("at async" in V8, an "async*" style cause prefix in SpiderMonkey). */
  isAsync: boolean;
  /** A constructor call ("at new" in V8). */
  isConstructor: boolean;
  /** Where the eval code was created, when the engine says. */
  evalOrigin: EvalOrigin | null;
  /** The original line, without the line break. */
  raw: string;
}

/**
 * Runtime names. "v8" also answers to "node", "chrome", "deno", "edge" and
 * "bun" (Bun prints V8 style lines). "jsc" also answers to "javascriptcore",
 * "safari" and "webkit". "spidermonkey" also answers to "firefox" and "gecko".
 * Names are case insensitive.
 */
export type Runtime =
  | 'v8' | 'node' | 'chrome' | 'deno' | 'edge' | 'bun'
  | 'jsc' | 'javascriptcore' | 'safari' | 'webkit'
  | 'spidermonkey' | 'firefox' | 'gecko';

export interface ParseOptions {
  /** Force a format instead of detecting it. Default "auto". */
  runtime?: Runtime | 'auto';
}

export interface FormatOptions {
  /** Engine style to print. Default "v8". */
  runtime?: Runtime;
  /** A first line, such as "Error: boom". */
  header?: string;
}

/** Fields a resolver may replace. Missing (undefined) fields are kept. */
export interface ResolvedFrame {
  functionName?: string | null;
  fileName?: string | null;
  lineNumber?: number | null;
  columnNumber?: number | null;
}

export type FrameResolver<F extends StackFrame = StackFrame> = (
  frame: F,
  index: number,
) => ResolvedFrame | null | undefined;

export type AsyncFrameResolver<F extends StackFrame = StackFrame> = (
  frame: F,
  index: number,
) => Promise<ResolvedFrame | null | undefined>;

/**
 * Parses a whole stack trace. Lines that are not frames (the message, notes,
 * blank lines) are skipped. In auto mode, a stack with any "    at " line is
 * read as V8 and only those lines count.
 *
 * @param stackOrError an `error.stack` string, or an object (usually an Error)
 *   with a string `stack`. Objects without one give `[]`.
 * @throws {TypeError} when the input is neither a string nor an object.
 * @throws {RangeError} when `options.runtime` is unknown.
 */
export function parse(stackOrError: string | { stack?: unknown }, options?: ParseOptions): StackFrame[];

/**
 * Parses one line, detecting the format from the line itself.
 * @returns null when the line is not a stack frame.
 * @throws {TypeError} when `line` is not a string.
 */
export function parseFrame(line: string): StackFrame | null;

/**
 * Prints frames as a stack trace in one engine's style (V8 by default).
 * Converting between engines is best effort for eval chains and native frames.
 * @throws {TypeError} when frames is not an array of objects or header is not a string.
 * @throws {RangeError} when `options.runtime` is unknown.
 */
export function format(frames: ArrayLike<Partial<StackFrame>>, options?: FormatOptions): string;

/**
 * Rewrites frames through a resolver (for example a source map). Frames are
 * copied, never mutated. Returns a promise when any resolver call returns one.
 * @throws {TypeError} when frames is not an array of objects or resolver is not a function.
 */
export function mapFrames<F extends StackFrame>(frames: F[], resolver: FrameResolver<F>): F[];
export function mapFrames<F extends StackFrame>(frames: F[], resolver: AsyncFrameResolver<F>): Promise<F[]>;
export function mapFrames<F extends StackFrame>(
  frames: F[],
  resolver: (frame: F, index: number) => ResolvedFrame | null | undefined | Promise<ResolvedFrame | null | undefined>,
): F[] | Promise<F[]>;

/** A version 3 source map (ECMA-426), regular or index map. */
export interface SourceMapV3 {
  version: 3;
  file?: string;
  sourceRoot?: string;
  sources?: (string | null)[];
  sourcesContent?: (string | null)[];
  names?: string[];
  mappings?: string;
  sections?: { offset: { line: number; column: number }; map: SourceMapV3 }[];
  [key: string]: unknown;
}

export interface SourceMapResolverOptions {
  /**
   * Which frames the map applies to: a string the fileName ends with, a RegExp
   * tested against it, or a predicate. Default: every frame with a line number.
   */
  match?: string | RegExp | ((fileName: string | null) => boolean);
}

/**
 * Creates a resolver for {@link mapFrames} from a source map. Positions are
 * matched on the same generated line, to the segment with the greatest column
 * not after the frame's column. Function names are not rewritten.
 * @param map the parsed map or its JSON text (an XSSI ")]}'" first line is ignored).
 * @throws {SyntaxError} malformed JSON or mappings.
 * @throws {TypeError} wrong shapes for the map or options.
 * @throws {Error} a version other than 3, or invalid sections.
 */
export function createSourceMapResolver(
  map: SourceMapV3 | string,
  options?: SourceMapResolverOptions,
): (frame: Partial<StackFrame>) => { fileName: string; lineNumber: number; columnNumber: number } | null;
