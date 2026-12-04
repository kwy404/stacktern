<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/banner-dark.svg">
    <img src="../assets/banner-light.svg" alt="stacktern: あらゆるランタイムの JavaScript スタックトレースを解析" width="880">
  </picture>
</p>

<p align="center">
  <a href="../README.md">English</a> &middot; <a href="README.pt.md">Português (Brasil)</a> &middot; <a href="README.es.md">Español</a> &middot; <b>日本語</b>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/stacktern"><img src="https://img.shields.io/npm/v/stacktern?color=b4432a&label=npm" alt="npm のバージョン"></a>
  <a href="https://bundlephobia.com/package/stacktern"><img src="https://img.shields.io/bundlephobia/minzip/stacktern?color=b4432a&label=min%2Bgzip" alt="バンドルサイズ"></a>
  <a href="https://github.com/kwy404/stacktern/actions/workflows/ci.yml"><img src="https://github.com/kwy404/stacktern/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f2a44" alt="MIT ライセンス"></a>
</p>

**stacktern** は `error.stack` の文字列を構造化されたフレームに変換します。V8 形式 (Node、Chrome、Deno、Edge、そして V8 スタイルの行を出力する Bun)、SpiderMonkey (Firefox)、JavaScriptCore (Safari) に対応し、非同期フレーム、eval や `new Function` のチェーン、コンストラクタ、ネイティブフレーム、WebAssembly、Windows パスと UNC パス、`file://`、`node:`、`webpack://`、`blob:`、`data:` の URL、ポート番号やクエリ文字列、さらに括弧や空白を含む関数名やパスも読み取ります。フレームを任意のエンジンの形式で出力し直すことも、ソースマップ (バージョン 3、インデックスマップを含む) を通してマッピングすることもできます。依存関係はゼロで、すべて含めて 4.6 kB min+gzip、`parse` だけをインポートするなら 2.3 kB です。

パーサーは、Node で取得した実際のスタックに対して V8 自身の構造化された `CallSite` データとフレーム単位で照合しており、CI で実行できないエンジンについては手書きのコーパスで検証しています。

## インストール

```sh
npm install stacktern
```

ESM と CommonJS のビルドがあり、TypeScript の型定義も同梱しています。Node 18 以降、Bun、Deno、ブラウザで動作します。

## クイックスタート

```js
import { parse } from 'stacktern';

try {
  JSON.parse('{');
} catch (error) {
  console.log(parse(error));
}
```

```js
[
  {
    functionName: 'JSON.parse',
    fileName: null,
    lineNumber: null,
    columnNumber: null,
    isNative: true,
    isEval: false,
    isAsync: false,
    isConstructor: false,
    evalOrigin: null,
    raw: '    at JSON.parse (<anonymous>)'
  },
  {
    functionName: null,
    fileName: 'file:///home/ana/app/main.mjs',
    lineNumber: 4,
    columnNumber: 8,
    // ...
  }
]
```

Firefox や Safari のスタックでも、特別なことは何も必要ありません。

```js
parse('load@https://example.com/app.js:10:11\nasync*handler@https://example.com/app.js:14:9');
// [{ functionName: 'load', ... }, { functionName: 'handler', isAsync: true, ... }]
```

本番環境のスタックを元のソースにマッピングし直す例です。

```js
import { parse, mapFrames, createSourceMapResolver } from 'stacktern';

const map = await fetch('/assets/app.js.map').then((r) => r.json());
const frames = mapFrames(parse(error), createSourceMapResolver(map, { match: '/assets/app.js' }));
```

## API

### `parse(stackOrError, options?)`

スタックトレース全体を解析し、スタックの先頭から順に `StackFrame[]` を返します。

- `stackOrError`: `error.stack` の文字列、または文字列の `stack` プロパティを持つ任意のオブジェクト (通常は `Error`)。このプロパティを持たないオブジェクトの場合は `[]` になります。
- `options.runtime`: `"auto"` (デフォルト)、`"v8"`、`"jsc"`、`"spidermonkey"` のいずれか。エイリアスとして、V8 には `node`、`chrome`、`deno`、`edge`、`bun`、JSC には `javascriptcore`、`safari`、`webkit`、SpiderMonkey には `firefox`、`gecko` が使えます。大文字と小文字は区別しません。
- 自動検出: `    at ...` のような行が 1 行でもあれば、スタックは V8 として読み取られ、その形式の行だけが対象になります。そのため、`@` や `:12:3` を含むメッセージがフレームとして扱われることはありません。それ以外の場合は、SpiderMonkey と JavaScriptCore に共通する `name@location` 形式として各行を読み取ります。
- フレームではない行 (メッセージ、`... 3 lines matching cause stack trace ...` のような注記、空行) はスキップされます。
- 入力が文字列でもオブジェクトでもない場合は `TypeError` を、未知のランタイムが指定された場合は `RangeError` をスローします。

### `parseFrame(line)`

1 行を解析し、その行自体から形式を判別します。`StackFrame` を返し、行がフレームでない場合は `null` を返します。`line` が文字列でない場合は `TypeError` をスローします。

### `StackFrame`

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `functionName` | `string \| null` | エンジンが出力したとおりの名前: `load`、`Foo.bar [as baz]`、`Object.<anonymous>`、`get value`、`render/<`、`global code`。名前がない場合や、エンジンが `<anonymous>` と出力した場合は `null`。`async ` と `new ` の接頭辞はフラグに移されます。 |
| `fileName` | `string \| null` | 出力されたとおりの URL またはパス。V8 の eval コードは `<anonymous>` になり、SpiderMonkey の eval コードは `https://x/app.js line 7 > eval` のような疑似名をそのまま保持します。ネイティブフレームや位置が不明な場合は `null`。 |
| `lineNumber` | `number \| null` | 1 始まり。 |
| `columnNumber` | `number \| null` | 1 始まり。 |
| `isNative` | `boolean` | `native`、`[native code]`、位置情報なしで `(<anonymous>)` と出力された組み込み関数、または `Promise.all (index N)`。 |
| `isEval` | `boolean` | `eval` または `new Function` 由来のコード (`eval at`、`> eval`、`> Function`、`eval code`)。 |
| `isAsync` | `boolean` | V8 では `at async`、SpiderMonkey では `async*` や `promise callback*` のような原因の接頭辞。 |
| `isConstructor` | `boolean` | V8 の `at new`。 |
| `evalOrigin` | `EvalOrigin \| null` | eval コードが作成された場所: `{ functionName, fileName, lineNumber, columnNumber, evalOrigin }`。eval の中の eval では入れ子になります。 |
| `raw` | `string` | 元の行。 |

### `format(frames, options?)`

フレームをスタックトレースとして出力し直し、文字列を返します。

- `options.runtime`: `"v8"` (デフォルト)、`"jsc"`、`"spidermonkey"` のいずれか。エイリアスは `parse` と同じです。
- `options.header`: 先頭行。たとえば `"Error: boom"` など。
- フレームは一部のフィールドだけを持つオブジェクトでも構いません。eval チェーンとネイティブフレームは各エンジンで書き方が異なるため、エンジン間の変換はベストエフォートになります。
- `frames` がオブジェクトの配列でない場合や `header` が文字列でない場合は `TypeError` を、未知のランタイムの場合は `RangeError` をスローします。

`parse` が正規化しなかった V8 の行はバイト単位でそのまま出力し直されます。これはキャプチャしたすべての Node の行についてテストで確認しています。

### `mapFrames(frames, resolver)`

各フレームに対して `resolver(frame, index)` を呼び出し、返されたフィールド (`fileName`、`lineNumber`、`columnNumber`、`functionName`) を置き換えた新しいフレームを返します。フレームをそのまま残すには `null` または `undefined` を返してください。フレームはコピーされ、元のオブジェクトが変更されることはありません。いずれかの呼び出しが Promise を返した場合、`mapFrames` も Promise を返します。配列以外や関数でない resolver を渡すと `TypeError` をスローします。

### `createSourceMapResolver(map, options?)`

ソースマップ ([ECMA-426](https://tc39.es/ecma426/)、バージョン 3) から `mapFrames` 用の resolver を作成します。

- `map`: 解析済みのマップ、またはその JSON テキスト。`)]}'` で始まる先頭行 (仕様で認められている XSSI 対策) は無視されます。`sections` を持つインデックスマップは入れ子のものも含めてサポートしていますが、`url` を指すセクションはサポートしていません。
- `options.match`: マップを適用するフレームの指定。`fileName` の末尾に一致する文字列、`RegExp`、または述語関数 `(fileName) => boolean` を指定できます。デフォルトでは行番号を持つすべてのフレームが対象です。
- 検索方法: 同じ生成行の中で、フレームの列を超えない範囲で生成列が最大のセグメントを選びます。これは `source-map` のデフォルトの bias と同じです。列を持たないフレームは、その行で最初にマッピングされたセグメントに対応付けられます。マッピングされていない範囲内の位置は `null` に解決されます。
- `sourceRoot` は相対パスのソースに結合されます。関数名は書き換えません (呼び出し箇所の `names` エントリは呼び出し元ではなく、呼び出し先の名前だからです)。
- JSON や mappings の形式が不正な場合は `SyntaxError`、構造が誤っている場合は `TypeError`、バージョンが 3 以外の場合やセクションが無効な場合は `Error` をスローします。

## 動作に関する注意と参考資料

- V8: [Stack trace API](https://v8.dev/docs/stack-trace-api)。パーサーは `TypeName.method [as alias]`、`new`、`async`、`Promise.all (index N)`、任意の深さで入れ子になった `eval at fn (location), <anonymous>:l:c`、`native`、`<anonymous>`、`unknown location`、そして WebAssembly の位置 `url:wasm-function[i]:0xoffset` を処理します (WebAssembly は行 1、列 offset + 1 として報告され、`CallSite` API が返す値と同じです)。
- 括弧を含む名前とパス: `foo (bar) baz (/dir (copy)/a.js:1:2)` では、位置情報らしく見え、かつ括弧の対応が取れている最も左の括弧部分を位置として扱います。そのため名前もパスも欠けることなく取り出せます。`data:,x(` のような括弧の対応が取れていない data URL も解析できます。
- `http://host:8080:5` はポート 8080、行 5 として読み取ります。
- SpiderMonkey: [MDN の Error.prototype.stack](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Error/stack)。`name@url:line:col`、原因の接頭辞 (`async*`、`promise callback*`、`setTimeout handler*`)、`outer/<` のような無名関数の命名、そして `url line N > eval line M > Function` という eval の疑似名に対応しており、疑似名は `evalOrigin` のチェーンに変換されます。
- JavaScriptCore: `name@url:line:col`、`global code`、`module code`、`eval code`、`[native code]`。
- Bun は JavaScriptCore で動作しますが、V8 スタイルの行を出力します。また `native:1:11`、`unknown`、行番号のみの位置も出力しますが、これらも処理できます。
- React Native (Hermes) の `address at bundle:1:2` 形式の位置にも対応しています。

### フィクスチャのコーパス

| ファイル | 出典 | スタック数 |
| --- | --- | --- |
| `test/fixtures/captured-node.json` | Windows 上の Node 24.16.0 からキャプチャ。V8 の `CallSite` データを期待フレームとして使用 | 27 |
| `test/fixtures/captured-bun.json` | Windows 上の Bun 1.3.14 からキャプチャ | 27 |
| `test/fixtures/hand-written.json` | ドキュメント化された形式をもとに手書き: Chrome、Node、Deno、Edge Legacy、Hermes、Firefox、Safari | 17 |

`npm run capture` (または `bun scripts/capture-fixtures.mjs`) で再取得できます。書き換えられるのはリポジトリのパスだけで、`C:\Users\Dev User\stacktern` に置き換えられます。

## ベンチマーク

`npm run bench`、Node 24.16.0、Windows 10 x64、AMD Ryzen 7 7800X3D、7 回実行の中央値。比較対象のライブラリは一時ディレクトリにインストールし、`--compare=<dir>` で指定しました。

| ワークロード | stacktern | error-stack-parser 2.1.4 | stacktrace-parser 0.1.11 |
| --- | ---: | ---: | ---: |
| Node のスタック 1 つ、5 フレーム | 420.8k ops/s | 105.7k ops/s | 303.6k ops/s |
| V8 コーパス、35 スタック | 11.9k ops/s | 3.3k ops/s | 7.3k ops/s |
| Firefox と Safari のコーパス、7 スタック | 93.8k ops/s | 22.9k ops/s | 27.2k ops/s |
| コーパス全体、71 スタック | 5.9k ops/s | 1.8k ops/s | 3.4k ops/s |

ソースマップの検索 (80,000 セグメントのマップで 1000 回検索、構築時間は含まない):

| stacktern | `node:module` SourceMap (ネイティブ) | source-map-js 1.3.0 |
| ---: | ---: | ---: |
| 68.4k ops/s | 15.5k ops/s | 3.2k ops/s |

`createSourceMapResolver` は最初に `mappings` 文字列全体をデコードするため、作成コストは 1 回の検索より高くなります。resolver は使い回してください。

### 正確性

`node bench/accuracy.mjs --compare=<dir>` は、期待フレームを持つ 44 個のスタック (200 フレーム) について、各パーサーをフィールドごと (`functionName`、`fileName`、`lineNumber`、`columnNumber`) に採点します。採点の前にフレームのリストを揃えるので、取りこぼしたフレームがあってもそのフレーム分しか減点されません。

| パーサー | 全体 | Node 24 (キャプチャ) | Chrome | Node | Deno | Edge Legacy | React Native | Firefox | Safari |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stacktern | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| error-stack-parser 2.1.4 | 83.8% | 87.1% | 67.0% | 90.6% | 87.5% | 100% | 83.3% | 77.3% | 81.3% |
| stacktrace-parser 0.1.11 | 85.0% | 87.7% | 73.8% | 100% | 87.5% | 100% | 91.7% | 77.3% | 73.1% |

この結果は慎重に読んでください。期待値は stacktern の規約に従っており、キャプチャした Node のスタックについては V8 自身の `CallSite` の値になっています。差の一部は誤りではなく規約の違いによるものです。たとえば、どちらのライブラリも V8 の eval フレームを eval コード内の位置ではなく、`eval` の呼び出し箇所として報告します。

## サイズ

`npm run size` (`bun build --minify` の後に zlib) で計測:

| インポート | minify 後 | gzip | brotli |
| --- | ---: | ---: | ---: |
| すべて | 12.0 kB | 4.6 kB | 4.1 kB |
| `parse` と `parseFrame` のみ | 5.6 kB | 2.3 kB | 2.1 kB |

## 互換性

| ランタイム | 状況 |
| --- | --- |
| Node 18, 20, 22, 24 | CI でテスト済み (Linux。24 では Windows と macOS も) |
| Bun | ローカル (1.3.14) と CI で全テストスイートが成功 |
| Deno | CI でテスト済み |
| ブラウザ | ES2019 に対応した任意のブラウザ (Chrome 73、Firefox 67、Safari 12.1 以降)。どこで実行していても、あらゆるエンジンのスタックを解析できます。 |

`sideEffects: false` と名前付きエクスポートを採用しているので、インポートしなかったものはバンドラーが取り除きます。

## ほかのライブラリではなく、これを選ぶ理由

- **[error-stack-parser](https://www.npmjs.com/package/error-stack-parser)** は昔から定番の選択肢で、情報の多い `StackFrame` オブジェクトを返します。バージョン 2.1.4 では、関数名に `async ` と `new ` が残り、`at Array.map (<anonymous>)` や `at async Promise.all (index 1)` のような組み込み関数のフレームが失われ、名前やパスから括弧が取り除かれ (`/home/my app (copy)/a.js` が `/home/my app copy/a.js` になります)、空のスタックで例外をスローし、さらに `name@location` 形式のスタックでは `Error: mail a@b.c` のようなメッセージ行をフレームとして読み取ってしまいます。
- **[stacktrace-parser](https://www.npmjs.com/package/stacktrace-parser)** は非常に小さなライブラリです。バージョン 0.1.11 では、名前に `async ` と `new ` が残り、Firefox の `async*` 接頭辞も残り、`Promise.all (index N)` と WebAssembly のフレームが失われ、ネイティブ、eval、非同期、コンストラクタのフレームを示すフラグがありません。
- どちらもスタックを出力し直す機能やソースマップを適用する機能は持っていません。すでにどちらかを使っていて、扱うスタックに対応できているなら、そのまま使い続けて問題ありません。

これらの挙動は、両パッケージを同じ入力で実行して確認しました (`bench/accuracy.mjs`)。

## よくある質問

**Node で実行しながら Safari のスタックを解析できますか?** はい。形式は現在のランタイムではなく、テキストから判別します。

**eval フレームの `fileName` が `<anonymous>` になるのはなぜですか?** V8 がそう出力し、その `CallSite` API もそう報告するからです。eval が呼び出された場所は `evalOrigin` に入っています。

**`error.cause` や `AggregateError.errors` も読み取りますか?** いいえ、解析するのは 1 つのスタックだけです。必要なエラーそれぞれに対して `parse` を呼び出してください。

**Error.prepareStackTrace の出力に対応していますか?** フックがサポート対象の形式の文字列を返すなら、対応しています。それ以外のものを返す場合、`error.stack` はその返された値になります。

**CallSite API を直接使わないのはなぜですか?** この API は V8 にしか存在せず、同じプロセス内で作成されたエラーにしか使えず、しかもスタックが整形される前にフックを設定しておく必要があります。stacktern は、ログやクラッシュレポート、ほかのエンジンなど、すでに手元にあるテキストを対象に動作します。

## ウェブサイト

[ウェブサイト](https://kwy404.github.io/stacktern/) にはライブのプレイグラウンドがあります。スタックを貼り付けてランタイムを選ぶと、フレームを確認できます。サイトは [Monsoon](https://github.com/kwy404/monsoon)、[Voodoo.js](https://github.com/kwy404/Voodoo.js)、[glyphfox](https://github.com/kwy404/glyphfox) で作られています。

## ライセンス

[MIT](../LICENSE)。作者は [Alexandre Kohler](https://github.com/kwy404) です。
