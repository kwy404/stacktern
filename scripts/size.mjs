// Reports the minified + gzipped size of the ESM entry, and of a parse-only
// import after tree shaking. Minification uses `bun build --minify` when Bun is
// installed (no bundler is a dependency of this package); otherwise the script
// falls back to stripping comments and indentation, which overestimates.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, brotliCompressSync } from 'node:zlib';

const entry = fileURLToPath(new URL('../src/index.js', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'stacktern-size-'));

function minify(file) {
  try {
    const out = join(dir, 'out.js');
    execFileSync('bun', ['build', file, '--minify', '--format=esm', '--outfile', out], { stdio: 'pipe' });
    return { code: readFileSync(out, 'utf8'), tool: 'bun build --minify' };
  } catch {
    const code = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/^\s+/gm, '')
      .replace(/\n+/g, '\n');
    return { code, tool: 'comment and whitespace stripping (Bun not found)' };
  }
}

const report = (label, code) => {
  const raw = Buffer.byteLength(code);
  const gz = gzipSync(code, { level: 9 }).length;
  const br = brotliCompressSync(code).length;
  console.log(`${label}: ${raw} B minified, ${gz} B gzip, ${br} B brotli`);
};

const full = minify(entry);
console.log(`minifier: ${full.tool}`);
report('full entry (all 5 exports)', full.code);
const only = join(dir, 'parse-only.js');
writeFileSync(only, `export { parse, parseFrame } from ${JSON.stringify(entry.replace(/\\/g, '/'))};\n`);
report('parse + parseFrame only', minify(only).code);
rmSync(dir, { recursive: true, force: true });
