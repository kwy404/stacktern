// The shared corpus for bench/bench.mjs and bench/accuracy.mjs: every fixture
// stack, with expected frames where the fixture has them.
import { readFileSync } from 'node:fs';

const load = (name) => JSON.parse(readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), 'utf8'));
const DEFAULTS = { functionName: null, fileName: null, lineNumber: null, columnNumber: null };

export const node = load('captured-node.json');
export const bun = load('captured-bun.json');
export const hand = load('hand-written.json');

/** @type {{ name: string, group: string, stack: string, frames: any[] | null }[]} */
export const corpus = [
  ...node.fixtures.map((f) => ({ name: f.name, group: `captured ${node.engine}`, stack: f.stack, frames: f.frames })),
  ...bun.fixtures.map((f) => ({ name: f.name, group: `captured ${bun.engine}`, stack: f.stack, frames: null })),
  ...hand.fixtures.map((f) => ({
    name: f.name,
    group: `hand written ${f.engine}`,
    stack: f.stack,
    frames: f.frames.map((x) => ({ ...DEFAULTS, ...x })),
  })),
];

/** Loads a competitor from a scratch install, if one was given. */
export async function loadCompetitors() {
  const dir = process.env.STACKTERN_COMPARE_DIR || process.argv.find((a) => a.startsWith('--compare='))?.slice(10);
  const out = [];
  if (!dir) return out;
  const { createRequire } = await import('node:module');
  const { pathToFileURL } = await import('node:url');
  const req = createRequire(pathToFileURL(dir.replace(/[\\/]?$/, '/')).href);
  try {
    const esp = req('error-stack-parser');
    const version = req('error-stack-parser/package.json').version;
    out.push({
      name: `error-stack-parser ${version}`,
      parse: (stack) =>
        esp.parse({ stack }).map((f) => ({
          functionName: f.functionName ?? null,
          fileName: f.fileName ?? null,
          lineNumber: f.lineNumber ?? null,
          columnNumber: f.columnNumber ?? null,
        })),
    });
  } catch (e) {
    console.error(`error-stack-parser not loaded: ${e.message}`);
  }
  try {
    const sp = req('stacktrace-parser');
    const version = req('stacktrace-parser/package.json').version;
    out.push({
      name: `stacktrace-parser ${version}`,
      parse: (stack) =>
        sp.parse(stack).map((f) => ({
          functionName: f.methodName === '<unknown>' ? null : f.methodName ?? null,
          fileName: f.file ?? null,
          lineNumber: f.lineNumber ?? null,
          columnNumber: f.column ?? null,
        })),
    });
  } catch (e) {
    console.error(`stacktrace-parser not loaded: ${e.message}`);
  }
  return out;
}
