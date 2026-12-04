// Page logic. The build wraps this file in a module script together with the
// library (as ST) and the highlighters, and replaces the __DATA__ marker with
// the per language strings and the samples taken from the test fixtures.
const DATA = __DATA__;
const T = DATA.strings;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- parsing helpers used by the islands ----------

const cache = new Map();
function result(input, runtime) {
  const key = runtime + '\u0000' + input;
  let hit = cache.get(key);
  if (!hit) {
    const t = performance.now();
    let frames = [];
    try {
      frames = ST.parse(input || '', { runtime });
    } catch {
      frames = [];
    }
    hit = { frames, ms: Math.max(0.01, performance.now() - t).toFixed(2) };
    if (cache.size > 200) cache.clear();
    cache.set(key, hit);
  }
  return hit;
}

function flags(f) {
  const out = [];
  if (f.isAsync) out.push('async');
  if (f.isConstructor) out.push('new');
  if (f.isEval) out.push('eval');
  if (f.isNative) out.push('native');
  return out;
}

function position(o) {
  if (o.lineNumber === null || o.lineNumber === undefined) return '';
  return ':' + o.lineNumber + (o.columnNumber === null || o.columnNumber === undefined ? '' : ':' + o.columnNumber);
}

function shortLoc(f) {
  if (!f.fileName) return f.isNative ? 'native' : '';
  const name = f.fileName.replace(/[?#].*$/, '').split(/[\\/]/).filter(Boolean).pop() || f.fileName;
  return name + position(f);
}

function originText(f) {
  const parts = [];
  for (let o = f.evalOrigin, n = 0; o && n < 8; o = o.evalOrigin, n++) {
    parts.push((o.functionName || T.anonymous) + (o.fileName ? ' (' + o.fileName + position(o) + ')' : ''));
  }
  return parts.join(', ');
}

function hiJson(input, runtime) {
  return highlightJson(result(input, runtime).frames);
}

function hiFormat(input, runtime, out) {
  const frames = result(input, runtime).frames;
  if (!frames.length) return '';
  return highlightStack(ST.format(frames, { runtime: out }));
}

const DEMO = 'Error: boom\n    at async load (https://app.dev/js/app.js:12:5)\n    at new Store (https://app.dev/js/store.js:3:9)\n    at Array.map (<anonymous>)';
function demoFormat(out) {
  return highlightStack(ST.format(ST.parse(DEMO), { runtime: out }));
}

function lineCount(input) {
  return input ? input.split('\n').length : 0;
}

function gutter(input) {
  const n = Math.max(1, lineCount(input));
  let s = '';
  for (let i = 1; i <= n; i++) s += i + '\n';
  return s;
}

// Highlights the sample, and marks the line of the specimen card under the pointer.
function hiEditor(input, runtime, hover) {
  const text = input || '';
  if (hover === undefined || hover < 0) return highlightStack(text) + '\n';
  const frame = result(text, runtime).frames[hover];
  const lines = text.split('\n');
  const at = frame ? lines.indexOf(frame.raw) : -1;
  return lines.map((line, i) => (i === at ? '<span class="hl-line">' + highlightStack(line) + '</span>' : highlightStack(line))).join('\n') + '\n';
}

// A small, stable tilt for each pinned card, so the table looks hand arranged.
function tilt(i) {
  return [-1.2, 0.8, -0.4, 1.1, -0.9, 0.5][i % 6];
}

function syncScroll(e) {
  const ta = e.target;
  const wrap = ta.closest('.editor');
  const hl = wrap.querySelector('.ed-hl');
  const gut = wrap.querySelector('.ed-gutter');
  hl.scrollTop = ta.scrollTop;
  hl.scrollLeft = ta.scrollLeft;
  gut.scrollTop = ta.scrollTop;
}

// Throws inside a couple of named functions so the stack shows this browser's format.
function captureHere(p) {
  function innerFrame() {
    return new Error('captured in this browser');
  }
  function outerFrame() {
    return [0].map(() => innerFrame())[0];
  }
  const error = outerFrame();
  let stack = String(error.stack || '');
  if (!/^\w*Error/.test(stack)) stack = 'Error: captured in this browser\n' + stack;
  p.input = stack.replace(/\n+$/, '');
  p.rt = 'auto';
  p.captured = true;
}

// ---------- hero window ----------

const heroCache = [];
function heroFrames(k) {
  return heroCache[k] || (heroCache[k] = ST.parse(DATA.heroSamples[k].stack));
}

function heroPick(h, i) {
  h.k = i;
  h.auto = false;
  h.stamp++;
}

function heroStart(h) {
  if (reduced.matches) return;
  setInterval(() => {
    if (h.auto && !document.hidden) h.k = (h.k + 1) % DATA.heroSamples.length;
  }, 4200);
}

// ---------- small widgets ----------

function copy(text, c) {
  const done = () => {
    c.done = true;
    setTimeout(() => (c.done = false), 1600);
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}

function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    done();
  } catch {
    // Nothing else to try; the command stays visible for manual copying.
  }
  ta.remove();
}

// Arrow key movement shared by radio groups and tab lists (roving tabindex).
function roving(e, groupSel, itemSel) {
  const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 'first', End: 'last' };
  if (!(e.key in keys)) return;
  const items = [...e.currentTarget.closest(groupSel).querySelectorAll(itemSel)];
  const at = items.indexOf(e.currentTarget);
  const step = keys[e.key];
  const next = step === 'first' ? 0 : step === 'last' ? items.length - 1 : (at + step + items.length) % items.length;
  e.preventDefault();
  items[next].focus();
  items[next].click();
}
const radioKey = (e) => roving(e, '[role=radiogroup]', '[role=radio]');
const tabKey = (e) => roving(e, '[role=tablist]', '[role=tab]');

function faqToggle(a, i) {
  a.open = a.open === i ? -1 : i;
}

// Select-only listbox: the button opens a listbox that takes focus and uses
// aria-activedescendant, following the WAI-ARIA listbox pattern.
function listOf(el) {
  return el.closest('.listbox').querySelector('[role=listbox]');
}
function showActive(list, p) {
  requestAnimationFrame(() => {
    const opt = list.querySelector('#opt-' + p.active);
    if (opt) opt.scrollIntoView({ block: 'nearest' });
  });
}
function openList(p, el) {
  p.open = true;
  p.active = p.sample;
  const list = listOf(el);
  requestAnimationFrame(() => {
    list.focus();
    showActive(list, p);
  });
}
function lbToggle(p) {
  if (p.open) p.open = false;
  else openList(p, document.activeElement && document.activeElement.closest('.listbox') ? document.activeElement : document.getElementById('sample-btn'));
}
function pick(p, i) {
  p.sample = i;
  p.input = DATA.samples[i].stack;
  p.rt = 'auto';
  p.captured = false;
  p.open = false;
  const btn = document.getElementById('sample-btn');
  if (btn) btn.focus();
}
function lbKey(e, p) {
  const onButton = e.currentTarget.getAttribute('role') !== 'listbox';
  const n = DATA.samples.length;
  if (onButton) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      openList(p, e.currentTarget);
    }
    return;
  }
  const list = e.currentTarget;
  const move = (to) => {
    e.preventDefault();
    p.active = Math.max(0, Math.min(n - 1, to));
    showActive(list, p);
  };
  if (e.key === 'ArrowDown') move(p.active + 1);
  else if (e.key === 'ArrowUp') move(p.active - 1);
  else if (e.key === 'Home') move(0);
  else if (e.key === 'End') move(n - 1);
  else if (e.key === 'PageDown') move(p.active + 5);
  else if (e.key === 'PageUp') move(p.active - 5);
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    pick(p, p.active);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    p.open = false;
    document.getElementById('sample-btn').focus();
  } else if (e.key === 'Tab') {
    p.open = false;
  } else if (e.key.length === 1 && /\S/.test(e.key)) {
    const ch = e.key.toLowerCase();
    for (let k = 1; k <= n; k++) {
      const i = (p.active + k) % n;
      if ((DATA.samples[i].engine + ' ' + DATA.samples[i].label).toLowerCase().startsWith(ch)) {
        move(i);
        break;
      }
    }
  }
}

// Language switcher: a disclosure button with a list of links.
function langKey(e, nav) {
  const root = e.currentTarget.closest('.lang');
  const links = [...root.querySelectorAll('a')];
  const btn = root.querySelector('button');
  const at = links.indexOf(document.activeElement);
  if (e.currentTarget === btn) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      nav.lang = true;
      requestAnimationFrame(() => links[e.key === 'ArrowDown' ? 0 : links.length - 1].focus());
    }
    return;
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const next = (at + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
    links[next].focus();
  } else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    links[e.key === 'Home' ? 0 : links.length - 1].focus();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    nav.lang = false;
    btn.focus();
  }
}
function navKey(e, nav) {
  if (e.key === 'Escape') {
    nav.menu = false;
    nav.lang = false;
  }
}
function rememberLang(code) {
  try {
    localStorage.setItem('stacktern-lang', code);
  } catch {
    // Storage can be blocked; the choice then only lasts for this page.
  }
}

V.data({
  T,
  samples: DATA.samples,
  heroSamples: DATA.heroSamples,
  runtimes: DATA.runtimes,
  printers: DATA.printers,
  result, flags, tilt, shortLoc, originText, hiJson, hiFormat, demoFormat, lineCount, gutter, hiEditor, syncScroll, captureHere,
  hiStack: highlightStack, heroFrames, heroPick, heroStart,
  copy, radioKey, tabKey, faqToggle, lbToggle, lbKey, pick, langKey, navKey, rememberLang,
});

// ---------- page glue: theme, header, reveal, counters, parallax ----------

const root = document.documentElement;
const themeMeta = document.querySelector('meta[name=theme-color]');
const dark = matchMedia('(prefers-color-scheme: dark)');
function currentTheme() {
  return root.getAttribute('data-theme') || (dark.matches ? 'dark' : 'light');
}
function syncThemeUi() {
  const t = currentTheme();
  themeMeta.setAttribute('content', t === 'dark' ? '#14110e' : '#f3ead7');
  for (const b of document.querySelectorAll('[data-theme-toggle]')) b.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
}
for (const b of document.querySelectorAll('[data-theme-toggle]')) {
  b.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('stacktern-theme', next);
    } catch {
      // Storage can be blocked; the theme still applies to this page.
    }
    syncThemeUi();
  });
}
dark.addEventListener('change', syncThemeUi);
syncThemeUi();

const header = document.querySelector('.site-header');
const onScroll = () => header.classList.toggle('condensed', scrollY > 16);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

function countUp(el) {
  const target = parseFloat(el.dataset.count);
  const decimals = +el.dataset.decimals || 0;
  if (reduced.matches) return;
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / 1200);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = (target * eased).toFixed(decimals);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

if ('IntersectionObserver' in window && !reduced.matches) {
  root.classList.add('motion');
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        entry.target.querySelectorAll('[data-count]').forEach(countUp);
        io.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  document.querySelectorAll('.reveal').forEach((el) => {
    const siblings = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
    el.style.setProperty('--d', Math.min(siblings.indexOf(el), 6) * 80 + 'ms');
    io.observe(el);
  });
} else {
  document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
}

// The night archive is lit by a desk lamp that follows the pointer.
if (!reduced.matches && matchMedia('(pointer: fine)').matches) {
  let frame = 0;
  addEventListener(
    'pointermove',
    (e) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root.style.setProperty('--lx', e.clientX + 'px');
        root.style.setProperty('--ly', e.clientY + 'px');
      });
    },
    { passive: true },
  );
}
const visual = document.querySelector('[data-parallax]');
if (visual && !reduced.matches && matchMedia('(pointer: fine)').matches) {
  const hero = visual.closest('.hero');
  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    visual.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    visual.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  });
  hero.addEventListener('pointerleave', () => {
    visual.style.setProperty('--px', 0);
    visual.style.setProperty('--py', 0);
  });
}
