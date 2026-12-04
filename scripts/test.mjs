// Runs every test/*.test.{js,cjs,mjs} file with the built-in runner. The
// files are listed here because `node --test` only expands glob patterns
// itself from Node 21, and a shell does not expand them on Windows.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../test/', import.meta.url));
const files = readdirSync(dir)
  .filter((f) => /\.test\.(?:c|m)?js$/.test(f))
  .sort()
  .map((f) => 'test/' + f);

const result = spawnSync(process.execPath, ['--test', ...files], {
  stdio: 'inherit',
  cwd: fileURLToPath(new URL('../', import.meta.url)),
});
process.exit(result.status === null ? 1 : result.status);
