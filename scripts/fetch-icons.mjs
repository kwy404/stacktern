// Copies the glyphfox icons the site uses into site/icons.json, so the built
// page inlines them and never requests icons at runtime. Needs network access
// once; the result is committed. Run: node scripts/fetch-icons.mjs
import { writeFileSync } from 'node:fs';

const VERSION = '1.3.1';
const NAMES = [
  'activity', 'arrow-right', 'book', 'braces', 'brand-github', 'bug', 'check', 'chevron-down', 'chevron-right',
  'circle-check', 'clock', 'code', 'copy', 'cpu', 'external-link', 'feather', 'file-code', 'gauge', 'git-branch',
  'globe', 'layers', 'link', 'list', 'magic-wand', 'map', 'map-pin', 'menu', 'moon', 'package', 'play', 'puzzle',
  'refresh', 'rocket', 'route', 'search', 'shield-check', 'sparkles', 'sun', 'table', 'terminal', 'x', 'zap',
];

const res = await fetch(`https://cdn.jsdelivr.net/npm/glyphfox@${VERSION}/dist/icons.json`);
if (!res.ok) throw new Error(`glyphfox icons.json: HTTP ${res.status}`);
const all = await res.json();
const out = { source: `glyphfox@${VERSION} (MIT), https://github.com/kwy404/glyphfox`, icons: {} };
for (const name of NAMES) {
  if (!all[name]) throw new Error(`glyphfox has no icon named ${name}`);
  out.icons[name] = all[name].body;
}
writeFileSync(new URL('../site/icons.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(`wrote ${NAMES.length} icons from glyphfox@${VERSION}`);
