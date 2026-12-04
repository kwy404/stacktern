// Builds dist/index.cjs (CommonJS) and dist/index.d.cts from the ESM source.
// The source only uses `export function name`, so a text transform is enough.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const src = readFileSync(new URL('src/index.js', root), 'utf8');

const names = [];
const body = src.replace(/^export function (\w+)/gm, (_, name) => {
  names.push(name);
  return `function ${name}`;
});
if (/^\s*(export|import)\b/m.test(body)) throw new Error('build: unexpected import or export left in src/index.js');

const cjs = `'use strict';\n${body}\nmodule.exports = { ${names.join(', ')} };\n`;
mkdirSync(new URL('dist/', root), { recursive: true });
writeFileSync(new URL('dist/index.cjs', root), cjs);
writeFileSync(new URL('dist/index.d.cts', root), readFileSync(new URL('index.d.ts', root), 'utf8'));
console.log(`dist/index.cjs: ${names.join(', ')}`);
