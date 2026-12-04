// Writes the banners, the social card and the favicon from assets/logo.svg so
// every image uses the same mascot. Run: node scripts/build-assets.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const logo = readFileSync(new URL('assets/logo.svg', root), 'utf8');
const inner = logo.replace(/^[\s\S]*?<\/title>\s*/, '').replace(/<\/svg>\s*$/, '').trim();

const sans = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const mono = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

const traceLines = [
  'TypeError: Cannot read properties of undefined',
  '    at render (webpack://app/./src/App.jsx:41:19)',
  '    at async load (file:///srv/api.mjs:12:5)',
  'load@https://example.com/js/app.js:10:11',
  'async*handler@https://example.com/js/app.js:14:9',
  'global code@https://example.com/app.js:9:12',
  '    at eval (eval at run (/a.js:4:18), <anonymous>:1:7)',
  '    at new Store (C:\\app\\store.js:14:9)',
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function banner({ width, height, dark, title, tagline, logoSize, padX }) {
  const bg = dark ? '#0b1220' : '#f7f9fc';
  const grid = dark ? '#1b2740' : '#e3e9f2';
  const ink = dark ? '#f4f7fb' : '#0b1726';
  const sub = dark ? '#9fb0c8' : '#475569';
  const faint = dark ? '#2a3a57' : '#d3dce8';
  const logoY = (height - logoSize) / 2;
  const textX = padX + logoSize + 44;
  const lines = traceLines
    .map((l, i) => `<text x="${width - 40}" y="${70 + i * 34}" text-anchor="end">${esc(l)}</text>`)
    .join('\n    ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="t">
  <title id="t">${esc(title)}: ${esc(tagline)}</title>
  <defs>
    <pattern id="g" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M32 0H0V32" fill="none" stroke="${grid}" stroke-width="1"/>
    </pattern>
    <radialGradient id="glow" cx="0.22" cy="0.5" r="0.6">
      <stop offset="0" stop-color="#2ec4b6" stop-opacity="${dark ? 0.22 : 0.16}"/>
      <stop offset="0.55" stop-color="#ff7a59" stop-opacity="${dark ? 0.08 : 0.06}"/>
      <stop offset="1" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fade" x1="0" x2="1">
      <stop offset="0" stop-color="${bg}" stop-opacity="1"/>
      <stop offset="0.55" stop-color="${bg}" stop-opacity="0.4"/>
      <stop offset="1" stop-color="${bg}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="${bg}"/>
  <rect width="${width}" height="${height}" fill="url(#g)"/>
  <g font-family="${mono}" font-size="17" fill="${faint}">
    ${lines}
  </g>
  <rect width="${width}" height="${height}" fill="url(#fade)"/>
  <rect width="${width}" height="${height}" fill="url(#glow)"/>
  <svg x="${padX}" y="${logoY}" width="${logoSize}" height="${logoSize}" viewBox="0 0 64 64">
    ${inner.replace(/\n\s*/g, '\n    ')}
  </svg>
  <text x="${textX}" y="${height / 2 - 6}" font-family="${sans}" font-size="${Math.round(logoSize * 0.46)}" font-weight="800" letter-spacing="-2" fill="${ink}">${esc(title)}</text>
  <text x="${textX + 2}" y="${height / 2 + logoSize * 0.27}" font-family="${sans}" font-size="${Math.round(logoSize * 0.135)}" fill="${sub}">${esc(tagline)}</text>
</svg>
`;
}

const tagline = 'Parse any JavaScript stack trace, from any runtime.';
for (const dark of [false, true]) {
  writeFileSync(
    new URL(`assets/banner-${dark ? 'dark' : 'light'}.svg`, root),
    banner({ width: 1280, height: 400, dark, title: 'stacktern', tagline, logoSize: 200, padX: 90 }),
  );
}
writeFileSync(
  new URL('docs/og.svg', root),
  banner({ width: 1200, height: 630, dark: true, title: 'stacktern', tagline: 'Parse any JavaScript stack trace.', logoSize: 220, padX: 80 }),
);
writeFileSync(new URL('docs/favicon.svg', root), logo);
console.log('wrote assets/banner-light.svg, assets/banner-dark.svg, docs/og.svg, docs/favicon.svg');
