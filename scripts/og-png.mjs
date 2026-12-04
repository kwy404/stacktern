// Renders docs/og.svg to docs/og.png (1200x630) with a Chromium based browser
// that is already installed, in headless mode. Many sites ignore SVG Open
// Graph images, so the page points at the PNG. Nothing is downloaded.
//
//   node scripts/og-png.mjs [path/to/chrome-or-edge]
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, rmSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const candidates = [
  process.argv[2],
  process.env.CHROME_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const browser = candidates.find((p) => existsSync(p));
if (!browser) throw new Error('No Chrome, Chromium or Edge found. Pass its path as the first argument.');

const svg = readFileSync(new URL('../docs/og.svg', import.meta.url), 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'stacktern-og-'));
const page = join(dir, 'og.html');
writeFileSync(page, `<!doctype html><html><head><style>html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#0b1220}</style></head><body>${svg}</body></html>`);
const out = fileURLToPath(new URL('../docs/og.png', import.meta.url));
execFileSync(browser, ['--headless', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${join(dir, 'profile')}`, '--window-size=1200,630', '--default-background-color=0b1220ff', `--screenshot=${out}`, 'file:///' + page.replace(/\\/g, '/')], { stdio: 'ignore', timeout: 60000 });
rmSync(dir, { recursive: true, force: true });
const png = readFileSync(out);
console.log(`wrote docs/og.png, ${png.readUInt32BE(16)}x${png.readUInt32BE(20)}, ${png.length} bytes`);
