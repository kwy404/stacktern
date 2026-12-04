// Writes the README banners, the social card, the logo and the favicon in the
// field journal style. The tern is the same sketch the site uses, read from
// site/art/defs.svg, with the CSS variables swapped for fixed colors.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const R = fileURLToPath(new URL('../', import.meta.url));
const defs = readFileSync(R + 'site/art/defs.svg', 'utf8');
const a = defs.indexOf('<symbol id="tern-sketch"');
const tern = defs.slice(defs.indexOf('>', a) + 1, defs.indexOf('</symbol>', a));

const P = {
  light: { paper: '#f3ead7', hi: '#faf5e9', rule: '#d9ccb0', pen: '#1f2a44', soft: '#43506d', faint: 'rgba(31,42,68,0.28)', rust: '#b4432a', brass: '#b88a2e', body: '#d9d3c4', blue: '#9cb8c9', cap: '#2a2f3a', sand: '#e6cf9f', line: 'rgba(95,135,163,0.18)', margin: 'rgba(180,67,42,0.35)' },
  dark: { paper: '#14110e', hi: '#221d18', rule: '#3a3229', pen: '#ece3cf', soft: '#c9bda3', faint: 'rgba(236,227,207,0.25)', rust: '#e0805f', brass: '#e6b864', body: '#5b5548', blue: '#3e5a6d', cap: '#0b0a08', sand: '#4d4130', line: 'rgba(236,227,207,0.06)', margin: 'rgba(224,128,95,0.3)' },
};
const fill = (s, c) => s
  .replaceAll('var(--pen-faint)', c.faint).replaceAll('var(--pen-soft)', c.soft).replaceAll('var(--pen)', c.pen)
  .replaceAll('var(--wash-body)', c.body).replaceAll('var(--wash-blue)', c.blue).replaceAll('var(--wash-cap)', c.cap)
  .replaceAll('var(--rust)', c.rust).replaceAll('var(--paper-hi)', c.hi);

const filters = `<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="wash" x="-15%" y="-15%" width="130%" height="130%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="11" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.9"/></filter>`;
const SERIF = "Fraunces, Georgia, 'Times New Roman', serif";
const MONO = "'DM Mono', ui-monospace, Consolas, monospace";
const HAND = "Caveat, 'Segoe Print', 'Bradley Hand', cursive";

function lines(w, h, c, step = 34, top = 0) {
  let out = '';
  for (let y = top + step; y < h; y += step) out += `<path d="M0 ${y}H${w}" stroke="${c.line}"/>`;
  return out;
}

function label(x, y, rot, no, name, loc, c) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <rect x="4" y="6" width="210" height="74" fill="#000" opacity=".08"/>
    <rect width="210" height="74" fill="${c.hi}" stroke="${c.rule}"/>
    <text x="14" y="22" font-family="${MONO}" font-size="10" letter-spacing="1.5" fill="${c.soft}">NO. ${no}</text>
    <path d="M14 29H196" stroke="${c.rule}"/>
    <text x="14" y="50" font-family="${SERIF}" font-style="italic" font-weight="600" font-size="19" fill="${c.pen}">${name}</text>
    <text x="14" y="66" font-family="${MONO}" font-size="11" fill="${c.soft}">${loc}</text>
    <circle cx="105" cy="-2" r="6.5" fill="${c.rust}"/><circle cx="103" cy="-4" r="1.8" fill="#fff" opacity=".7"/>
  </g>`;
}

function banner(theme) {
  const c = P[theme];
  const W = 1280, H = 400;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t">
  <title id="t">stacktern: parse any JavaScript stack trace, from any runtime.</title>
  <defs>
    ${filters}
  </defs>
  <rect width="${W}" height="${H}" fill="${c.paper}"/>
  <g stroke-width="1">${lines(W, H, c)}</g>
  <path d="M96 0V${H}" stroke="${c.margin}" stroke-width="1.5"/>
  <text x="128" y="96" font-family="${SERIF}" font-style="italic" font-size="22" fill="${c.rust}">Plate I</text>
  <text x="128" y="120" font-family="${MONO}" font-size="13" letter-spacing="3" fill="${c.soft}">STERNA STACKTRACEA</text>
  <text x="124" y="200" font-family="${SERIF}" font-weight="700" font-size="84" fill="${c.pen}">stacktern</text>
  <path d="M128 222 C 240 212, 360 228, 470 214" fill="none" stroke="${c.rust}" stroke-width="3" stroke-linecap="round" filter="url(#rough)"/>
  <text x="128" y="268" font-family="${SERIF}" font-size="26" fill="${c.pen}">Parse any JavaScript stack trace,</text>
  <text x="128" y="302" font-family="${SERIF}" font-style="italic" font-size="26" fill="${c.rust}">from any runtime.</text>
  <text x="128" y="350" font-family="${MONO}" font-size="15" fill="${c.soft}">V8 / SpiderMonkey / JavaScriptCore / 4.6 kB / 0 deps</text>
  <svg x="770" y="20" width="400" height="255" viewBox="0 0 330 210">${fill(tern, c)}</svg>
  <text x="560" y="262" font-family="${HAND}" font-size="22" fill="${c.soft}">wing span: 4.6 kB</text>
  <path d="M774 252 C 804 250, 830 236, 852 214" fill="none" stroke="${c.soft}" stroke-width="1.4" stroke-linecap="round" filter="url(#rough)"/>
  ${label(770, 286, -2, 1, 'UserCard', 'UserCard.tsx:12:27', c)}
  ${label(1010, 292, 1.6, 2, 'loadUser', 'api.ts:18:20', c)}
</svg>
`;
}

function og() {
  const c = P.light;
  const W = 1200, H = 630;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t">
  <title id="t">stacktern: parse any JavaScript stack trace, from any runtime.</title>
  <defs>
    ${filters}
  </defs>
  <rect width="${W}" height="${H}" fill="#e9dfc6"/>
  <g transform="translate(40 40)">
    <rect x="8" y="12" width="1120" height="550" fill="#000" opacity=".1"/>
    <rect width="1120" height="550" fill="${c.paper}" stroke="${c.rule}"/>
    <g stroke-width="1">${lines(1120, 550, c, 36)}</g>
    <path d="M70 0V550" stroke="${c.margin}" stroke-width="1.5"/>
    <path d="M560 0V550" stroke="${c.rule}" stroke-dasharray="4 6"/>
    <text x="100" y="92" font-family="${SERIF}" font-style="italic" font-size="26" fill="${c.rust}">Plate I</text>
    <text x="100" y="120" font-family="${MONO}" font-size="14" letter-spacing="3" fill="${c.soft}">STERNA STACKTRACEA</text>
    <text x="96" y="222" font-family="${SERIF}" font-weight="700" font-size="92" fill="${c.pen}">stacktern</text>
    <path d="M100 246 C 220 234, 340 252, 470 238" fill="none" stroke="${c.rust}" stroke-width="3.4" stroke-linecap="round" filter="url(#rough)"/>
    <text x="100" y="304" font-family="${SERIF}" font-size="31" fill="${c.pen}">Parse any JavaScript stack</text>
    <text x="100" y="344" font-family="${SERIF}" font-size="31" fill="${c.pen}">trace, <tspan font-style="italic" fill="${c.rust}">from any runtime.</tspan></text>
    <text x="100" y="420" font-family="${MONO}" font-size="17" fill="${c.soft}">V8, SpiderMonkey and JavaScriptCore</text>
    <text x="100" y="450" font-family="${MONO}" font-size="17" fill="${c.soft}">4.6 kB gzip, zero dependencies</text>
    <g transform="translate(100 478) rotate(-3)">
      <rect width="230" height="44" fill="none" stroke="${c.rust}" stroke-width="2.4" filter="url(#rough)"/>
      <text x="115" y="29" text-anchor="middle" font-family="${MONO}" font-size="17" letter-spacing="2" fill="${c.rust}">npm i stacktern</text>
    </g>
    <svg x="590" y="20" width="500" height="318" viewBox="0 0 330 210">${fill(tern, c)}</svg>
    <text x="640" y="352" font-family="${HAND}" font-size="25" fill="${c.soft}">seen in every engine</text>
    <path d="M846 344 C 880 336, 900 318, 906 296" fill="none" stroke="${c.soft}" stroke-width="1.4" stroke-linecap="round" filter="url(#rough)"/>
    ${label(610, 380, -2.2, 1, 'UserCard', 'UserCard.tsx:12:27', c)}
    ${label(860, 392, 1.8, 2, 'loadUser', 'api.ts:18:20', c)}
  </g>
</svg>
`;
}

function mark(c, bg) {
  return `${bg}
  <circle cx="32" cy="32" r="27" fill="none" stroke="${c.pen}" stroke-width="2.6"/>
  <circle cx="32" cy="32" r="22.5" fill="none" stroke="${c.pen}" stroke-width="1" opacity=".55"/>
  <path d="M11 36 C 20 32, 29 29.5, 37 30.8 C 41 31.4, 43.6 33.3, 45 35.3 C 42.4 38.1, 36 39.4, 28 39.1 C 21.4 38.9, 15 37.8, 11 36 Z" fill="${c.pen}"/>
  <path d="M36 32 C 33.4 24, 28 18.6, 16 13.4 C 24 20, 28 25.3, 29.4 32 Z" fill="${c.pen}"/>
  <path d="M45 34.6 L 54.4 36.6 L 45 37.8 Z" fill="${c.rust}"/>
  <path d="M11 36 L 5.6 29.4 M11 36.6 L 5.6 42.6" stroke="${c.pen}" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M17.4 48 L 46.6 48 M21.4 52.6 L 41.4 52.6" stroke="${c.rust}" stroke-width="2.2" stroke-linecap="round"/>`;
}

const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-labelledby="t">
  <title id="t">stacktern logo: a tern stamped over two ruled lines</title>
  ${mark(P.light, `<rect width="64" height="64" rx="12" fill="${P.light.paper}"/>`)}
</svg>
`;
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <style>.p{fill:#1f2a44;stroke:#1f2a44}.r{fill:#b4432a;stroke:#b4432a}.bg{fill:#f3ead7}@media (prefers-color-scheme: dark){.p{fill:#ece3cf;stroke:#ece3cf}.r{fill:#e0805f;stroke:#e0805f}.bg{fill:#14110e}}</style>
  <rect class="bg" width="64" height="64" rx="12"/>
  <circle class="p" cx="32" cy="32" r="27" fill="none" style="fill:none" stroke-width="2.6"/>
  <path class="p" d="M11 36 C 20 32, 29 29.5, 37 30.8 C 41 31.4, 43.6 33.3, 45 35.3 C 42.4 38.1, 36 39.4, 28 39.1 C 21.4 38.9, 15 37.8, 11 36 Z" stroke-width="0"/>
  <path class="p" d="M36 32 C 33.4 24, 28 18.6, 16 13.4 C 24 20, 28 25.3, 29.4 32 Z" stroke-width="0"/>
  <path class="r" d="M45 34.6 L 54.4 36.6 L 45 37.8 Z" stroke-width="0"/>
  <path class="p" d="M11 36 L 5.6 29.4 M11 36.6 L 5.6 42.6" style="fill:none" stroke-width="1.8" stroke-linecap="round"/>
  <path class="r" d="M17.4 48 L 46.6 48 M21.4 52.6 L 41.4 52.6" style="fill:none" stroke-width="2.2" stroke-linecap="round"/>
</svg>
`;

writeFileSync(R + 'assets/banner-light.svg', banner('light'));
writeFileSync(R + 'assets/banner-dark.svg', banner('dark'));
writeFileSync(R + 'assets/logo.svg', logo);
writeFileSync(R + 'docs/og.svg', og());
writeFileSync(R + 'docs/favicon.svg', favicon);
console.log('wrote assets/banner-light.svg, assets/banner-dark.svg, assets/logo.svg, docs/og.svg, docs/favicon.svg');
