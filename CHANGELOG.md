# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## 0.1.0 - 2026-12-04

### Added

- `parse(stackOrError, options)` for V8 (Node, Chrome, Deno, Edge, Bun), SpiderMonkey (Firefox) and JavaScriptCore (Safari) stacks, with async, eval, `new Function`, constructor, native and WebAssembly frames.
- `parseFrame(line)` for a single line.
- `format(frames, { runtime, header })` to print frames in any engine's style.
- `mapFrames(frames, resolver)` with sync or async resolvers.
- `createSourceMapResolver(map, { match })` for version 3 source maps, index maps included.
- A fixture corpus captured from Node 24 and Bun 1.3, checked against V8's CallSite data, plus hand written stacks for other engines.
