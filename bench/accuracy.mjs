// Field accuracy on the fixtures that have expected frames (Node captures,
// checked against V8's CallSite data, and the hand written corpus).
//
//   node bench/accuracy.mjs --compare=/path/to/scratch/node_modules/..
//
// A frame counts as correct for a field when the value is identical. The two
// frame lists are aligned first; missing or extra frames count as wrong for
// every field. A parser that throws on a stack gets all of its fields wrong.
import { parse } from '../src/index.js';
import { corpus, loadCompetitors } from './corpus.mjs';

const FIELDS = ['functionName', 'fileName', 'lineNumber', 'columnNumber'];
const ours = {
  name: 'stacktern',
  parse: (stack) => parse(stack).map((f) => Object.fromEntries(FIELDS.map((k) => [k, f[k]]))),
};
const parsers = [ours, ...(await loadCompetitors())];
const cases = corpus.filter((c) => c.frames);
const groups = [...new Set(cases.map((c) => c.group.replace(/^(captured|hand written) /, '').replace(/ \(.*\)$/, '')))];

/**
 * Pairs expected and parsed frames with a longest common subsequence on any
 * matching field, so one dropped frame does not shift every frame after it.
 * Unpaired frames on either side are returned with a missing partner.
 */
function align(want, have) {
  const same = (a, b) => FIELDS.every((k) => a[k] === b[k]) || FIELDS.some((k) => a[k] !== null && a[k] === b[k]);
  const n = want.length;
  const m = have.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = same(want[i], have[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && same(want[i], have[j]) && dp[i][j] === dp[i + 1][j + 1] + 1) out.push([want[i++], have[j++]]);
    else if (j < m && (i === n || dp[i][j + 1] >= dp[i + 1][j])) out.push([null, have[j++]]);
    else out.push([want[i++], null]);
  }
  return out;
}

const rows = [];
for (const p of parsers) {
  const score = { all: [0, 0] };
  for (const c of cases) {
    let got;
    try {
      got = p.parse(c.stack);
    } catch {
      got = [];
    }
    const key = c.group.replace(/^(captured|hand written) /, '').replace(/ \(.*\)$/, '');
    score[key] ??= [0, 0];
    const pairs = align(c.frames, got);
    for (const [want, have] of pairs) {
      for (const k of FIELDS) {
        const ok = want && have && have[k] === want[k];
        score.all[0] += ok ? 1 : 0;
        score.all[1]++;
        score[key][0] += ok ? 1 : 0;
        score[key][1]++;
      }
    }
  }
  rows.push([p.name, ...['all', ...groups].map((g) => (score[g] ? ((100 * score[g][0]) / score[g][1]).toFixed(1) + '%' : '-'))]);
}

const header = ['parser', 'all fields', ...groups];
console.log(`| ${header.join(' | ')} |`);
console.log(`| ${header.map(() => '---').join(' | ')} |`);
for (const r of rows) console.log(`| ${r.join(' | ')} |`);
console.log(`\n${cases.length} stacks, ${cases.reduce((n, c) => n + c.frames.length, 0)} frames, fields: ${FIELDS.join(', ')}`);
