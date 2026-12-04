# Contributing

Thanks for helping. Issues and pull requests are welcome.

## Setup

```sh
git clone https://github.com/kwy404/stacktern.git
cd stacktern
npm test          # builds dist/ and runs every test with node:test
npm run coverage  # line, branch and function coverage of src/
npm run bench     # speed (pass --compare=<dir> to include other libraries)
npm run size      # minified and compressed size
npm run site      # rebuilds docs/ from site/ and src/
```

There are no runtime dependencies and no dev dependencies.

## A stack that parses wrong

That is the most useful report. Please include the exact `error.stack` text (paths can be anonymized), the engine and its version, and the frame you expected.

For a fix:

1. Add the stack to `test/fixtures/hand-written.json` with the frames you expect, or to `test/parse.test.js` for a single line.
2. If the engine runs locally (Node, Bun, Deno), prefer a captured stack: add a scenario to `scripts/capture/scenarios.mjs` and run `npm run capture` (and `bun scripts/capture-fixtures.mjs`). On V8 the expected frames come from the engine's CallSite API.
3. Keep `src/index.js` free of dependencies and keep coverage at 100 percent of lines.

## Style

- Plain modern JavaScript with JSDoc, ESM in `src/`. `index.d.ts` is written by hand: update it with the code.
- Prose in comments, docs and commits: plain sentences, no em or en dashes, no emoji.
- The site is generated: edit `site/template.html` and `site/i18n/*.json`, then run `npm run site`.
