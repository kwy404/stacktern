<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/banner-dark.svg">
    <img src="../assets/banner-light.svg" alt="stacktern: interprete qualquer stack trace de JavaScript, de qualquer runtime" width="880">
  </picture>
</p>

<p align="center">
  <a href="../README.md">English</a> &middot; <b>Português (Brasil)</b> &middot; <a href="README.es.md">Español</a> &middot; <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/stacktern"><img src="https://img.shields.io/npm/v/stacktern?color=b4432a&label=npm" alt="versão no npm"></a>
  <a href="https://bundlephobia.com/package/stacktern"><img src="https://img.shields.io/bundlephobia/minzip/stacktern?color=b4432a&label=min%2Bgzip" alt="tamanho do bundle"></a>
  <a href="https://github.com/kwy404/stacktern/actions/workflows/ci.yml"><img src="https://github.com/kwy404/stacktern/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f2a44" alt="licença MIT"></a>
</p>

**stacktern** transforma strings de `error.stack` em frames estruturados. Ele lê o formato do V8 (Node, Chrome, Deno, Edge e Bun, que imprime linhas no estilo V8), do SpiderMonkey (Firefox) e do JavaScriptCore (Safari), incluindo frames assíncronos, cadeias de eval e `new Function`, construtores, frames nativos, WebAssembly, caminhos do Windows e UNC, URLs `file://`, `node:`, `webpack://`, `blob:` e `data:`, portas e query strings, além de nomes de função ou caminhos que contêm parênteses e espaços. Ele também imprime os frames de volta no estilo de qualquer engine e os mapeia por source maps (versão 3, incluindo index maps). Sem dependências, 4.6 kB min+gzip para tudo, 2.3 kB se você importar só o `parse`.

O parser é verificado frame a frame contra os próprios dados estruturados de `CallSite` do V8, em stacks reais capturadas no Node, e contra um corpus escrito à mão para as engines que não rodam no CI.

## Instalação

```sh
npm install stacktern
```

Builds ESM e CommonJS, com tipos do TypeScript incluídos. Funciona no Node 18 ou superior, no Bun, no Deno e em navegadores.

## Primeiros passos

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

Stacks do Firefox e do Safari não exigem nada de diferente:

```js
parse('load@https://example.com/app.js:10:11\nasync*handler@https://example.com/app.js:14:9');
// [{ functionName: 'load', ... }, { functionName: 'handler', isAsync: true, ... }]
```

Mapeie uma stack de produção de volta para o seu código-fonte:

```js
import { parse, mapFrames, createSourceMapResolver } from 'stacktern';

const map = await fetch('/assets/app.js.map').then((r) => r.json());
const frames = mapFrames(parse(error), createSourceMapResolver(map, { match: '/assets/app.js' }));
```

## API

### `parse(stackOrError, options?)`

Interpreta um stack trace inteiro e retorna `StackFrame[]`, com o topo da stack primeiro.

- `stackOrError`: uma string de `error.stack`, ou qualquer objeto (normalmente um `Error`) com uma propriedade `stack` do tipo string. Um objeto sem essa propriedade resulta em `[]`.
- `options.runtime`: `"auto"` (padrão), `"v8"`, `"jsc"` ou `"spidermonkey"`. Apelidos: `node`, `chrome`, `deno`, `edge`, `bun` para V8; `javascriptcore`, `safari`, `webkit` para JSC; `firefox`, `gecko` para SpiderMonkey. Não diferencia maiúsculas de minúsculas.
- Detecção automática: se alguma linha se parece com `    at ...`, a stack é lida como V8 e só essas linhas contam, então uma mensagem que contenha `@` ou `:12:3` nunca vira um frame. Caso contrário, cada linha é lida no formato `name@location`, comum ao SpiderMonkey e ao JavaScriptCore.
- Linhas que não são frames (a mensagem, notas como `... 3 lines matching cause stack trace ...`, linhas em branco) são ignoradas.
- Lança `TypeError` quando a entrada não é nem string nem objeto, e `RangeError` para um runtime desconhecido.

### `parseFrame(line)`

Interpreta uma única linha, detectando o formato a partir da própria linha. Retorna um `StackFrame`, ou `null` quando a linha não é um frame. Lança `TypeError` quando `line` não é uma string.

### `StackFrame`

| Campo | Tipo | Significado |
| --- | --- | --- |
| `functionName` | `string \| null` | O nome do jeito que a engine imprimiu: `load`, `Foo.bar [as baz]`, `Object.<anonymous>`, `get value`, `render/<`, `global code`. `null` quando não há nome ou quando a engine imprimiu `<anonymous>`. Os prefixos `async ` e `new ` são movidos para as flags. |
| `fileName` | `string \| null` | A URL ou o caminho exatamente como foi impresso. Código de eval no V8 é `<anonymous>`; código de eval no SpiderMonkey mantém seu pseudonome, como `https://x/app.js line 7 > eval`. `null` para frames nativos e locais desconhecidos. |
| `lineNumber` | `number \| null` | Começa em 1. |
| `columnNumber` | `number \| null` | Começa em 1. |
| `isNative` | `boolean` | `native`, `[native code]`, um builtin impresso como `(<anonymous>)` sem posição, ou `Promise.all (index N)`. |
| `isEval` | `boolean` | Código vindo de `eval` ou `new Function` (`eval at`, `> eval`, `> Function`, `eval code`). |
| `isAsync` | `boolean` | `at async` no V8, ou um prefixo de causa como `async*` ou `promise callback*` no SpiderMonkey. |
| `isConstructor` | `boolean` | `at new` no V8. |
| `evalOrigin` | `EvalOrigin \| null` | Onde o código de eval foi criado: `{ functionName, fileName, lineNumber, columnNumber, evalOrigin }`, aninhado quando há eval dentro de eval. |
| `raw` | `string` | A linha original. |

### `format(frames, options?)`

Imprime os frames de volta como um stack trace e retorna uma string.

- `options.runtime`: `"v8"` (padrão), `"jsc"` ou `"spidermonkey"`, com os mesmos apelidos de `parse`.
- `options.header`: uma primeira linha, como `"Error: boom"`.
- Os frames podem ser objetos parciais. A conversão entre engines é feita no melhor esforço para cadeias de eval e frames nativos, que cada engine escreve de um jeito.
- Lança `TypeError` quando `frames` não é um array de objetos ou `header` não é uma string, e `RangeError` para um runtime desconhecido.

Linhas do V8 que o `parse` não normalizou são impressas de volta byte a byte, o que os testes verificam em cada linha capturada do Node.

### `mapFrames(frames, resolver)`

Chama `resolver(frame, index)` para cada frame e retorna novos frames com os campos retornados substituídos (`fileName`, `lineNumber`, `columnNumber`, `functionName`). Retorne `null` ou `undefined` para manter um frame como está. Os frames são copiados, nunca modificados. Se alguma chamada retornar uma promise, `mapFrames` retorna uma promise. Lança `TypeError` quando recebe algo que não é array ou um resolver que não é função.

### `createSourceMapResolver(map, options?)`

Cria um resolver para `mapFrames` a partir de um source map ([ECMA-426](https://tc39.es/ecma426/), versão 3).

- `map`: o map já interpretado ou o seu texto JSON. Uma primeira linha que começa com `)]}'` (a proteção contra XSSI que a especificação permite) é ignorada. Index maps com `sections` são suportados, inclusive os aninhados; seções que apontam para uma `url` não são.
- `options.match`: a quais frames o map se aplica: uma string com que o `fileName` termina, uma `RegExp` ou um predicado `(fileName) => boolean`. Por padrão, todo frame que tenha número de linha.
- Busca: o segmento com a maior coluna gerada que não passe da coluna do frame, na mesma linha gerada, como o bias padrão do `source-map`. Um frame sem coluna é mapeado para o primeiro segmento mapeado da sua linha. Uma posição dentro de um intervalo não mapeado resolve para `null`.
- `sourceRoot` é unido às fontes relativas. Os nomes de função não são reescritos (a entrada de `names` em um ponto de chamada é o nome da função chamada, não o de quem chama).
- Lança `SyntaxError` para JSON ou mappings malformados, `TypeError` para formatos errados e `Error` para uma versão diferente de 3 ou seções inválidas.

## Notas de comportamento e referências

- V8: [Stack trace API](https://v8.dev/docs/stack-trace-api). O parser lida com `TypeName.method [as alias]`, `new`, `async`, `Promise.all (index N)`, `eval at fn (location), <anonymous>:l:c` com qualquer nível de aninhamento, `native`, `<anonymous>`, `unknown location` e locais de WebAssembly `url:wasm-function[i]:0xoffset` (informados como linha 1 e coluna offset + 1, os mesmos números que a API `CallSite` retorna).
- Nomes e caminhos com parênteses: em `foo (bar) baz (/dir (copy)/a.js:1:2)` o local é a parte entre parênteses mais à esquerda que se parece com um local e tem parênteses balanceados, então tanto o nome quanto o caminho saem inteiros. Data URLs desbalanceadas como `data:,x(` continuam sendo interpretadas.
- `http://host:8080:5` é lido como porta 8080, linha 5.
- SpiderMonkey: [Error.prototype.stack no MDN](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Error/stack). `name@url:line:col`, prefixos de causa (`async*`, `promise callback*`, `setTimeout handler*`), nomes anônimos como `outer/<` e pseudonomes de eval `url line N > eval line M > Function`, que viram uma cadeia de `evalOrigin`.
- JavaScriptCore: `name@url:line:col`, `global code`, `module code`, `eval code`, `[native code]`.
- O Bun roda JavaScriptCore, mas imprime linhas no estilo V8; ele também imprime `native:1:11`, `unknown` e posições só com linha, que são tratados.
- Locais do React Native (Hermes) no formato `address at bundle:1:2` são tratados.

### Corpus de fixtures

| Arquivo | Origem | Stacks |
| --- | --- | --- |
| `test/fixtures/captured-node.json` | Capturado do Node 24.16.0 no Windows, com os dados de `CallSite` do V8 como frames esperados | 27 |
| `test/fixtures/captured-bun.json` | Capturado do Bun 1.3.14 no Windows | 27 |
| `test/fixtures/hand-written.json` | Escrito à mão a partir dos formatos documentados: Chrome, Node, Deno, Edge Legacy, Hermes, Firefox, Safari | 17 |

`npm run capture` (ou `bun scripts/capture-fixtures.mjs`) grava todos de novo. Só o caminho do repositório é reescrito, para `C:\Users\Dev User\stacktern`.

## Benchmarks

`npm run bench`, Node 24.16.0, Windows 10 x64, AMD Ryzen 7 7800X3D, mediana de 7 execuções. Os concorrentes foram instalados em um diretório temporário e passados com `--compare=<dir>`.

| Carga de trabalho | stacktern | error-stack-parser 2.1.4 | stacktrace-parser 0.1.11 |
| --- | ---: | ---: | ---: |
| Uma stack do Node, 5 frames | 420.8k ops/s | 105.7k ops/s | 303.6k ops/s |
| Corpus V8, 35 stacks | 11.9k ops/s | 3.3k ops/s | 7.3k ops/s |
| Corpus Firefox e Safari, 7 stacks | 93.8k ops/s | 22.9k ops/s | 27.2k ops/s |
| Corpus inteiro, 71 stacks | 5.9k ops/s | 1.8k ops/s | 3.4k ops/s |

Buscas em source map (1000 buscas em um map de 80,000 segmentos, sem contar a construção):

| stacktern | `node:module` SourceMap (nativo) | source-map-js 1.3.0 |
| ---: | ---: | ---: |
| 68.4k ops/s | 15.5k ops/s | 3.2k ops/s |

`createSourceMapResolver` decodifica a string `mappings` inteira logo de início, então criar um resolver custa mais do que uma busca; reutilize o resolver.

### Precisão

`node bench/accuracy.mjs --compare=<dir>` avalia cada parser campo a campo (`functionName`, `fileName`, `lineNumber`, `columnNumber`) nas 44 stacks com frames esperados (200 frames), depois de alinhar as listas de frames para que um frame perdido custe só ele mesmo.

| Parser | Todos | Node 24 (capturado) | Chrome | Node | Deno | Edge Legacy | React Native | Firefox | Safari |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stacktern | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| error-stack-parser 2.1.4 | 83.8% | 87.1% | 67.0% | 90.6% | 87.5% | 100% | 83.3% | 77.3% | 81.3% |
| stacktrace-parser 0.1.11 | 85.0% | 87.7% | 73.8% | 100% | 87.5% | 100% | 91.7% | 77.3% | 73.1% |

Leia com cuidado: os valores esperados seguem as convenções do stacktern, que, para as stacks capturadas do Node, são os próprios valores de `CallSite` do V8. Parte da diferença é questão de convenção, e não erro; por exemplo, as duas bibliotecas informam um frame de eval do V8 no ponto de chamada do `eval`, em vez da posição dentro do código de eval.

## Tamanho

Medido com `npm run size` (`bun build --minify`, depois zlib):

| Importação | Minificado | gzip | brotli |
| --- | ---: | ---: | ---: |
| Tudo | 12.0 kB | 4.6 kB | 4.1 kB |
| Só `parse` e `parseFrame` | 5.6 kB | 2.3 kB | 2.1 kB |

## Compatibilidade

| Runtime | Status |
| --- | --- |
| Node 18, 20, 22, 24 | Testado no CI (Linux; Windows e macOS no 24) |
| Bun | A suíte de testes completa passa localmente (1.3.14) e no CI |
| Deno | Testado no CI |
| Navegadores | Qualquer navegador com ES2019 (Chrome 73, Firefox 67, Safari 12.1 ou superior). A interpretação funciona para stacks de qualquer engine, onde quer que rode. |

`sideEffects: false` e exports nomeados: os bundlers descartam o que você não importa.

## Por que não X

- **[error-stack-parser](https://www.npmjs.com/package/error-stack-parser)** é a escolha tradicional e retorna objetos `StackFrame` completos. Na versão 2.1.4, ele mantém `async ` e `new ` nos nomes de função, descarta frames de builtins como `at Array.map (<anonymous>)` e `at async Promise.all (index 1)`, remove parênteses de nomes e caminhos (`/home/my app (copy)/a.js` vira `/home/my app copy/a.js`), lança erro com uma stack vazia e, em stacks `name@location`, lê uma linha de mensagem como `Error: mail a@b.c` como se fosse um frame.
- **[stacktrace-parser](https://www.npmjs.com/package/stacktrace-parser)** é bem pequeno. Na versão 0.1.11, ele mantém `async ` e `new ` nos nomes, mantém o prefixo `async*` do Firefox, descarta frames `Promise.all (index N)` e de WebAssembly, e não tem flags para frames nativos, de eval, assíncronos ou de construtor.
- Nenhum dos dois imprime stacks de volta ou aplica source maps. Se você já usa um deles e ele cobre as suas stacks, pode continuar usando sem problema.

Esses comportamentos foram verificados rodando os dois pacotes com as mesmas entradas (`bench/accuracy.mjs`).

## Perguntas frequentes

**Posso interpretar uma stack do Safari rodando no Node?** Sim. O formato é detectado a partir do texto, não do runtime atual.

**Por que `fileName` é `<anonymous>` em frames de eval?** É isso que o V8 imprime e o que a API `CallSite` dele informa. O lugar onde o eval foi chamado fica em `evalOrigin`.

**Ele lê `error.cause` ou `AggregateError.errors`?** Não, ele interpreta uma stack só. Chame `parse` em cada erro que interessa a você.

**Ele suporta a saída de Error.prepareStackTrace?** Se o seu hook retornar uma string em um formato suportado, sim. Se retornar outra coisa, `error.stack` é essa outra coisa.

**Por que não usar a API CallSite diretamente?** Ela só existe no V8, só para erros criados no mesmo processo e só se você instalar o hook antes de a stack ser formatada. O stacktern trabalha com o texto que você já tem, vindo de logs, relatórios de falha ou outras engines.

## Site

O [site](https://kwy404.github.io/stacktern/) tem um playground ao vivo: cole uma stack, escolha um runtime e veja os frames. Ele foi feito com [Monsoon](https://github.com/kwy404/monsoon), [Voodoo.js](https://github.com/kwy404/Voodoo.js) e [glyphfox](https://github.com/kwy404/glyphfox).

## Licença

[MIT](../LICENSE). Feito por [Alexandre Kohler](https://github.com/kwy404).
