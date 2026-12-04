// Builds the website in docs/ from site/template.html and site/i18n/*.json.
// The page inlines the library source, the highlighters, the CSS, the
// glyphfox icons and the SVG art, so the only network requests are Monsoon
// and Voodoo.js from jsDelivr and the Google Fonts stylesheet.
//
//   node scripts/build-site.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { highlightJs, highlightStack, esc } from '../site/highlight.js';

const at = (p) => new URL('../' + p, import.meta.url);
const read = (p) => readFileSync(at(p), 'utf8');
const SITE = 'https://kwy404.github.io/stacktern/';
const LANGS = ['en', 'pt', 'es', 'ja'];
const LANG_NAMES = { en: 'English', pt: 'Português', es: 'Español', ja: '日本語' };
const HTML_LANG = { en: 'en', pt: 'pt-BR', es: 'es', ja: 'ja' };
const README = { en: 'README.md', pt: 'README.pt.md', es: 'README.es.md', ja: 'README.ja.md' };
const LASTMOD = process.env.SITE_LASTMOD || new Date().toISOString().slice(0, 10);

const template = read('site/template.html');
const icons = JSON.parse(read('site/icons.json')).icons;
const defs = read('site/art/defs.svg').trim();
const app = read('site/app.js');
const strings = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(read(`site/i18n/${l}.json`))]));

// ---------- CSS: emit the dark block for both the attribute and the OS preference ----------
function buildCss() {
  const css = read('site/styles.css');
  const m = /\/\* DARK START \*\/([\s\S]*?)\/\* DARK END \*\//.exec(css);
  const dark = m[1].trim().replace(/\n\s*/g, '\n  ');
  const block = `:root[data-theme=dark] {\n  ${dark}\n}\n@media (prefers-color-scheme: dark) {\n  :root:not([data-theme=light]) {\n  ${dark}\n  }\n}`;
  return css.replace(m[0], block);
}

// ---------- the page script ----------
function wrapModule(source, names, as) {
  const body = source.replace(/^export /gm, '');
  return `const ${as} = (() => {\n${body}\nreturn { ${names.join(', ')} };\n})();\n`;
}
const lib = wrapModule(read('src/index.js'), ['parse', 'parseFrame', 'format', 'mapFrames', 'createSourceMapResolver'], 'ST');
const hl = wrapModule(read('site/highlight.js'), ['esc', 'highlightJs', 'highlightStack', 'highlightJson'], '{ highlightStack, highlightJson }');
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');

// ---------- samples from the fixture corpus ----------
const hand = JSON.parse(read('test/fixtures/hand-written.json'));
const node = JSON.parse(read('test/fixtures/captured-node.json'));
const bun = JSON.parse(read('test/fixtures/captured-bun.json'));
function samplesFor(t) {
  const out = [];
  const pick = (fx, names, engine, source) => {
    for (const name of names) {
      const f = fx.fixtures.find((x) => x.name === name);
      if (!f) throw new Error(`no fixture ${name}`);
      out.push({ id: name, label: name, engine, source, stack: f.stack });
    }
  };
  pick(node, ['esm/asyncChain', 'esm/nestedEval', 'esm/promiseAll', 'esm/wasmImport', 'cjs/commonjs', 'cjs/vmNamedScript'], 'Node 24', t.pg.captured);
  pick(bun, ['esm/asyncChain', 'esm/builtinCallback'], 'Bun 1.3', t.pg.captured);
  for (const f of hand.fixtures) {
    out.push({ id: 'hw/' + f.name, label: f.name, engine: f.engine.replace(/ \(.*\)$/, ''), source: t.pg.handwritten, stack: f.stack });
  }
  // Start with something every visitor recognises: Chrome with a dev server.
  const first = out.findIndex((s) => s.id === 'hw/chrome/vite-dev-server');
  out.unshift(...out.splice(first, 1));
  return out;
}
function heroSamples() {
  const take = (name, label, engine) => {
    const f = hand.fixtures.find((x) => x.name === name);
    return { id: name, label, engine, stack: f.stack.split('\n').slice(0, 6).join('\n') };
  };
  return [take('chrome/vite-dev-server', 'V8', 'Chrome'), take('firefox/async-and-anonymous', 'SpiderMonkey', 'Firefox'), take('safari/basic', 'JavaScriptCore', 'Safari')];
}

// ---------- numbers (from bench/bench.mjs, bench/accuracy.mjs and scripts/size.mjs, see README) ----------
const SPEED = [
  ['w1', [420.8, 105.7, 303.6]],
  ['w2', [11.9, 3.3, 7.3]],
  ['w3', [93.8, 22.9, 27.2]],
  ['w4', [5.9, 1.8, 3.4]],
];
const LIBS = ['stacktern', 'error-stack-parser 2.1.4', 'stacktrace-parser 0.1.11'];
const ACCURACY = [100, 83.8, 85.0];
const MAPS = [['stacktern', 68.4], ['node:module SourceMap', 15.5], ['source-map-js 1.3.0', 3.2]];

const icon = (name, cls = '') => {
  if (!icons[name]) throw new Error(`missing icon ${name}`);
  return `<svg class="icon icon-${name}${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name]}</svg>`;
};

function bars(rows, unit, maxOf) {
  const max = maxOf ?? Math.max(...rows.map((r) => r[1]));
  return rows
    .map(([lib, v], i) => `<div class="brow${i === 0 ? ' me' : ''}"><span class="lib">${esc(lib)}</span><span class="bar" role="img" aria-label="${esc(lib)}: ${v}${unit}"><i style="--w:${((v / max) * 100).toFixed(1)}%"></i></span><span class="val">${v}${unit}</span></div>`)
    .join('\n');
}

const CODE = [
  ['parse.js', `import { parse } from 'stacktern';

try {
  await loadConfig();
} catch (error) {
  for (const frame of parse(error)) {
    console.log(frame.functionName, frame.fileName, frame.lineNumber);
  }
}

// Strings work too, from any engine:
parse('load@https://app.dev/main.js:12:5');
// [{ functionName: 'load', fileName: 'https://app.dev/main.js',
//    lineNumber: 12, columnNumber: 5, isNative: false, ... }]`],
  ['format.js', `import { parse, format } from 'stacktern';

const frames = parse(firefoxStack);

// Print the same frames the way V8 would.
console.log(format(frames, { runtime: 'v8' }));
//     at load (https://app.dev/main.js:12:5)
//     at async boot (https://app.dev/main.js:40:3)`],
  ['source-maps.js', `import { parse, mapFrames, createSourceMapResolver } from 'stacktern';

const map = JSON.parse(await readFile('dist/app.js.map', 'utf8'));
const resolve = createSourceMapResolver(map);

const frames = mapFrames(parse(error), (frame) =>
  frame.fileName.endsWith('/app.js') ? resolve(frame) : null,
);
// frames[0].fileName is now 'src/app.ts', with the original line and column`],
  ['require.cjs', `const { parse, parseFrame } = require('stacktern');

parseFrame('    at new Store (C:\\\\app (copy)\\\\store.js:3:9)');
// { functionName: 'Store', isConstructor: true,
//   fileName: 'C:\\\\app (copy)\\\\store.js', lineNumber: 3, columnNumber: 9, ... }`],
];

function codeBlocks() {
  const tabs = CODE.map(([name], i) => `          <button type="button" role="tab" id="ct-${i}" aria-controls="cp-${i}" :aria-selected="q.tab === ${i} ? 'true' : 'false'" :tabindex="q.tab === ${i} ? 0 : -1" @click="q.tab = ${i}" @keydown="tabKey($event)">${icon('file-code')}${esc(name)}</button>`).join('\n');
  const panels = CODE.map(([, code], i) => {
    const lines = code.split('\n').length;
    const nums = Array.from({ length: lines }, (_, k) => k + 1).join('\n');
    return `      <div class="code-panel" role="tabpanel" id="cp-${i}" aria-labelledby="ct-${i}" tabindex="0"${i ? ' hidden' : ''} :hidden="q.tab !== ${i}"><pre class="gut" aria-hidden="true">${nums}</pre><pre class="code-pre scroll"><code>${highlightJs(code)}</code></pre></div>`;
  }).join('\n');
  return { tabs, panels };
}

const ENGINES = [
  ['Node', 'V8', 'No', '#3c873a'],
  ['Chrome', 'V8', 'Ch', '#1f6fd6'],
  ['Deno', 'V8', 'De', '#334155'],
  ['Edge', 'V8', 'Ed', '#0f7bbf'],
  ['Bun', 'JSC', 'Bu', '#b45309'],
  ['Safari', 'JSC', 'Sa', '#0a84ff'],
  ['Firefox', 'SpiderMonkey', 'Fx', '#e8532f'],
  ['React Native', 'Hermes', 'RN', '#6246ea'],
];

function compareRows(t) {
  const yes = `<span class="mark yes">${icon('check')}</span><span class="sr-only">yes</span>`;
  const no = `<span class="mark no">${icon('x')}</span><span class="sr-only">no</span>`;
  const part = `<span class="mark part">${esc(t.bn.partial)}</span>`;
  const rows = [
    ['r1', yes, yes, yes],
    ['r2', yes, no, no],
    ['r3', yes, no, part],
    ['r4', yes, no, yes],
    ['r5', yes, part, no],
    ['r6', yes, no, no],
    ['r7', yes, no, no],
    ['r8', yes, no, no],
    ['r9', yes, yes, yes],
    ['r10', '<span class="txt">0</span>', '<span class="txt">1</span>', '<span class="txt">1</span>'],
  ];
  return rows.map(([k, a, b, c]) => `            <tr><th scope="row">${esc(t.bn[k])}</th><td class="hl">${a}</td><td>${b}</td><td>${c}</td></tr>`).join('\n');
}

function sizeTable(t) {
  const rows = [
    [t.sp.everything, 4.6, '12.0 kB min, 4.1 kB brotli'],
    [t.sp.parseOnly, 2.3, '5.6 kB min, 2.1 kB brotli'],
  ];
  return `        <div class="size-table">\n${rows
    .map(([label, gz, sub]) => `          <div class="size-row"><span class="lbl"><span>${esc(label)}</span><b>${gz} kB gzip</b></span><span class="meter"><i style="--w:${((gz / 6) * 100).toFixed(0)}%"></i></span><span class="sub">${sub}</span></div>`)
    .join('\n')}\n        </div>`;
}

function faq(t) {
  const items = [];
  for (let i = 1; t.faq['q' + i]; i++) items.push([t.faq['q' + i], t.faq['a' + i]]);
  const html = items
    .map(
      ([q, a], i) => `      <div class="acc-item" :class="{ open: a.open === ${i} }">
        <h3><button type="button" class="acc-btn" id="fq-${i}" aria-controls="fa-${i}" :aria-expanded="a.open === ${i} ? 'true' : 'false'" aria-expanded="${i === 0}" @click="faqToggle(a, ${i})"><span>${q}</span><span class="chev">${icon('chevron-down')}</span></button></h3>
        <div class="acc-panel" id="fa-${i}" role="region" aria-labelledby="fq-${i}"${i ? ' hidden' : ''} :hidden="a.open !== ${i}"><p>${a}</p></div>
      </div>`,
    )
    .join('\n');
  return { html, items };
}

const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function jsonLd(t, lang, url, faqItems) {
  const graph = [
    {
      '@type': 'SoftwareSourceCode',
      name: 'stacktern',
      description: t.meta.description,
      url,
      codeRepository: 'https://github.com/kwy404/stacktern',
      programmingLanguage: 'JavaScript',
      runtimePlatform: ['Node.js', 'Bun', 'Deno', 'Browsers'],
      license: 'https://opensource.org/licenses/MIT',
      version: '0.1.0',
      inLanguage: HTML_LANG[lang],
      author: { '@type': 'Person', name: 'Alexandre Kohler', url: 'https://github.com/kwy404' },
    },
    {
      '@type': 'FAQPage',
      inLanguage: HTML_LANG[lang],
      mainEntity: faqItems.map(([q, a]) => ({ '@type': 'Question', name: plain(q), acceptedAnswer: { '@type': 'Answer', text: plain(a) } })),
    },
  ];
  if (lang !== 'en') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'stacktern', item: SITE },
        { '@type': 'ListItem', position: 2, name: LANG_NAMES[lang], item: url },
      ],
    });
  }
  return json({ '@context': 'https://schema.org', '@graph': graph });
}

const pageUrl = (lang) => (lang === 'en' ? SITE : `${SITE}${lang}/`);

const emptyArt = `<svg viewBox="0 0 240 150" width="210" height="131" aria-hidden="true" focusable="false">
                <ellipse cx="120" cy="138" rx="90" ry="8" fill="var(--a-line)" opacity=".6"/>
                <rect x="40" y="56" width="160" height="78" rx="14" fill="url(#tg-card)" stroke="var(--a-stroke)"/>
                <rect x="56" y="74" width="90" height="8" rx="4" fill="var(--a-line)"/><rect x="56" y="92" width="122" height="8" rx="4" fill="var(--a-line)" opacity=".7"/><rect x="56" y="110" width="70" height="8" rx="4" fill="var(--a-line)" opacity=".5"/>
                <rect x="40" y="56" width="160" height="78" rx="14" fill="none" stroke="var(--a-bar1)" stroke-dasharray="5 6" opacity=".6"/>
                <use href="#tern" x="98" y="0" width="120" height="70"/>
                <g fill="var(--a-spark)"><circle cx="30" cy="40" r="3"/><circle cx="214" cy="100" r="2.5"/><path d="M60 22 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 z"/></g>
              </svg>`;

const FONTS = (lang) =>
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700' +
  (lang === 'ja' ? '&family=Noto+Sans+JP:wght@400;500;700' : '') +
  '&display=swap';

// On the English root only: on the first visit, send people whose browser
// prefers Portuguese, Spanish or Japanese to their page. A choice made with
// the language menu is remembered and wins.
const REDIRECT = `try {
    var k = 'stacktern-lang', s = localStorage.getItem(k);
    if (!s) {
      var b = ((navigator.languages && navigator.languages[0]) || navigator.language || '').toLowerCase().slice(0, 2);
      s = b === 'pt' || b === 'es' || b === 'ja' ? b : 'en';
      localStorage.setItem(k, s);
    }
    if (s !== 'en' && !/[?&]lang=en/.test(location.search)) location.replace(s + '/' + location.hash);
  } catch (e) {}`;

function getPath(obj, path) {
  const v = path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  if (typeof v !== 'string') throw new Error(`missing string ${path}`);
  return v;
}

function render(tpl, t, vars, x) {
  return tpl.replace(/\{\{(t|h|i|x)\.([\w.-]+)\}\}|\{\{(\w+)\}\}/g, (all, kind, key, name) => {
    if (name) {
      if (!(name in vars)) throw new Error(`missing var ${name}`);
      return vars[name];
    }
    if (kind === 't') return esc(getPath(t, key));
    if (kind === 'h') return getPath(t, key);
    if (kind === 'i') return icon(key);
    if (!(key in x)) throw new Error(`missing block ${key}`);
    return x[key];
  });
}

const css = buildCss();

function buildPage(lang) {
  const t = strings[lang];
  const base = lang === 'en' ? '' : '../';
  const url = pageUrl(lang);
  const f = faq(t);
  const code = codeBlocks();
  const data = {
    strings: { copy: t.ui.copy, copied: t.ui.copied, anonymous: t.ui.anonymous, frames: t.ui.frames },
    samples: samplesFor(t),
    heroSamples: heroSamples(),
    runtimes: [
      { id: 'auto', label: t.pg.auto },
      { id: 'v8', label: 'V8' },
      { id: 'spidermonkey', label: 'SpiderMonkey' },
      { id: 'jsc', label: 'JSC' },
    ],
    printers: [
      { id: 'v8', label: 'V8' },
      { id: 'spidermonkey', label: 'SpiderMonkey' },
      { id: 'jsc', label: 'JSC' },
    ],
  };
  const langHref = (l) => (l === lang ? './' : base + (l === 'en' ? '?lang=en' : l + '/'));
  const x = {
    alternates: [...LANGS.map((l) => `<link rel="alternate" hreflang="${HTML_LANG[l]}" href="${pageUrl(l)}">`), `<link rel="alternate" hreflang="x-default" href="${SITE}">`].join('\n'),
    redirect: lang === 'en' ? REDIRECT : '',
    fonts: FONTS(lang),
    css,
    jsonld: jsonLd(t, lang, url, f.items),
    script: lib + hl + app.replace('const DATA = __DATA__;', () => 'const DATA = ' + json(data) + ';'),
    defs,
    langIndex: String(LANGS.indexOf(lang)),
    langLinks: LANGS.map(
      (l) =>
        `          <li><a href="${langHref(l)}" hreflang="${HTML_LANG[l]}" lang="${HTML_LANG[l]}"${l === lang ? ' aria-current="page"' : ''} @click="rememberLang('${l}')"><span>${LANG_NAMES[l]}</span>${l === lang ? icon('check') : `<span class="code">${l}</span>`}</a></li>`,
    ).join('\n'),
    footerLangs: LANGS.map((l) => `        <li><a href="${langHref(l)}" hreflang="${HTML_LANG[l]}" lang="${HTML_LANG[l]}" @click="rememberLang('${l}')">${LANG_NAMES[l]}</a></li>`).join('\n'),
    engines: ENGINES.map(([name, engine, mark, color]) => `      <li><span class="eng-mark" style="--m:${color}" aria-hidden="true">${mark}</span>${name}<small>${engine}</small></li>`).join('\n'),
    emptyArt,
    codeTabs: code.tabs,
    codePanels: code.panels,
    speedBars: SPEED.map(([k, vals]) => `        <div class="bgroup"><span class="bgroup-title">${esc(t.bn[k])}</span>\n${bars(vals.map((v, i) => [LIBS[i], v]), 'k ops/s')}\n        </div>`).join('\n'),
    accBars: bars(ACCURACY.map((v, i) => [LIBS[i], v]), '%', 100),
    mapBars: bars(MAPS, 'k ops/s'),
    compareRows: compareRows(t),
    sizeTable: sizeTable(t),
    faq: f.html,
    readme: `https://github.com/kwy404/stacktern/blob/main/${README[lang]}`,
  };
  const vars = { lang: HTML_LANG[lang], url, site: SITE, base, home: './' };
  return render(template, t, vars, x);
}

function build404() {
  const t = strings.en;
  const base = '/stacktern/';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found | stacktern</title>
<meta name="robots" content="noindex">
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<script>try { var t = localStorage.getItem('stacktern-theme'); if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t); } catch (e) {}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS('en')}">
<style>
${css}
.nf { min-height: 100vh; display: grid; place-items: center; position: relative; overflow: hidden; isolation: isolate; padding: 40px 0; }
.nf-inner { text-align: center; max-width: 640px; }
.nf-art { width: min(440px, 100%); height: auto; margin: 0 auto 8px; display: block; }
.nf h1 { font-size: clamp(2rem, 5vw, 3.2rem); letter-spacing: -0.035em; line-height: 1.08; margin: 8px 0 14px; }
.nf p { color: var(--ink-2); font-size: 1.1rem; margin: 0 0 28px; }
.nf .code-404 { font: 800 0.9rem/1 var(--f-mono); color: var(--brand); letter-spacing: 0.2em; }
</style>
</head>
<body>
${defs}
<main class="nf">
  <div class="aurora" aria-hidden="true"><i class="a1"></i><i class="a2"></i><i class="a3"></i></div>
  <div class="grain" aria-hidden="true"></div>
  <div class="container nf-inner">
    <svg class="nf-art" viewBox="0 0 440 260" width="440" height="260" role="img" aria-label="A tern looking at a broken stack of lines">
      <circle cx="330" cy="70" r="90" fill="url(#tg-glow)"/>
      <circle cx="330" cy="70" r="40" fill="url(#tg-sun)"/>
      <rect x="40" y="168" width="200" height="16" rx="8" fill="url(#tg-bar)"/>
      <rect x="60" y="194" width="140" height="16" rx="8" fill="url(#tg-bar2)" opacity=".9"/>
      <rect x="214" y="200" width="70" height="16" rx="8" fill="url(#tg-bar2)" opacity=".9" transform="rotate(14 249 208)"/>
      <rect x="40" y="220" width="250" height="16" rx="8" fill="url(#tg-bar)" opacity=".75"/>
      <rect x="300" y="226" width="90" height="16" rx="8" fill="url(#tg-bar)" opacity=".45"/>
      <g transform="translate(250 120)"><rect width="150" height="44" rx="14" fill="url(#tg-card)" stroke="var(--a-stroke)"/><text x="18" y="28" class="svg-file">app.js:?:?</text></g>
      <use href="#tern" x="70" y="30" width="230" height="134"/>
      <g font-family="var(--f-display)" font-weight="800" fill="var(--a-beak1)"><text x="300" y="44" font-size="34">?</text><text x="324" y="24" font-size="22" opacity=".7">?</text></g>
    </svg>
    <p class="code-404">404</p>
    <h1>${esc(t.nf.title)}</h1>
    <p>${esc(t.nf.text)}</p>
    <a class="btn btn-primary btn-lg" href="${base}">${icon('arrow-right')}${esc(t.nf.home)}</a>
  </div>
</main>
</body>
</html>
`;
}

mkdirSync(at('docs'), { recursive: true });
for (const lang of LANGS) {
  const dir = lang === 'en' ? 'docs/' : `docs/${lang}/`;
  mkdirSync(at(dir), { recursive: true });
  const html = buildPage(lang);
  if (/[\u2013\u2014]/.test(html)) throw new Error(`${lang}: page contains an en or em dash`);
  writeFileSync(at(dir + 'index.html'), html);
}
writeFileSync(at('docs/404.html'), build404());
writeFileSync(at('docs/.nojekyll'), '');
writeFileSync(at('docs/robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
const alt = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${HTML_LANG[l]}" href="${pageUrl(l)}"/>`).join('\n') + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}"/>`;
writeFileSync(
  at('docs/sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${LANGS.map((l) => `  <url>\n    <loc>${pageUrl(l)}</loc>\n    <lastmod>${LASTMOD}</lastmod>\n${alt}\n  </url>`).join('\n')}\n</urlset>\n`,
);
console.log(`built ${LANGS.length} pages, 404, sitemap and robots.txt (lastmod ${LASTMOD})`);
