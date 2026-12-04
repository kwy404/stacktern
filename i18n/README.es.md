<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/banner-dark.svg">
    <img src="../assets/banner-light.svg" alt="stacktern: analiza cualquier stack trace de JavaScript, de cualquier runtime" width="880">
  </picture>
</p>

<p align="center">
  <a href="../README.md">English</a> &middot; <a href="README.pt.md">Português (Brasil)</a> &middot; <b>Español</b> &middot; <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/stacktern"><img src="https://img.shields.io/npm/v/stacktern?color=b4432a&label=npm" alt="versión en npm"></a>
  <a href="https://bundlephobia.com/package/stacktern"><img src="https://img.shields.io/bundlephobia/minzip/stacktern?color=b4432a&label=min%2Bgzip" alt="tamaño del bundle"></a>
  <a href="https://github.com/kwy404/stacktern/actions/workflows/ci.yml"><img src="https://github.com/kwy404/stacktern/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f2a44" alt="licencia MIT"></a>
</p>

**stacktern** convierte cadenas de `error.stack` en frames estructurados. Lee el formato de V8 (Node, Chrome, Deno, Edge y Bun, que imprime líneas al estilo V8), de SpiderMonkey (Firefox) y de JavaScriptCore (Safari), incluidos frames asíncronos, cadenas de eval y `new Function`, constructores, frames nativos, WebAssembly, rutas de Windows y UNC, URLs `file://`, `node:`, `webpack://`, `blob:` y `data:`, puertos y query strings, y nombres de función o rutas que contienen paréntesis y espacios. También vuelve a imprimir los frames con el estilo de cualquier motor y los mapea a través de source maps (versión 3, index maps incluidos). Sin dependencias, 4.6 kB min+gzip para todo, 2.3 kB si solo importas `parse`.

El parser se comprueba frame a frame contra los propios datos estructurados de `CallSite` de V8, sobre stacks reales capturadas en Node, y contra un corpus escrito a mano para los motores que no se pueden ejecutar en CI.

## Instalación

```sh
npm install stacktern
```

Builds ESM y CommonJS, con tipos de TypeScript incluidos. Funciona en Node 18 y posteriores, Bun, Deno y navegadores.

## Inicio rápido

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

Las stacks de Firefox y Safari no necesitan nada distinto:

```js
parse('load@https://example.com/app.js:10:11\nasync*handler@https://example.com/app.js:14:9');
// [{ functionName: 'load', ... }, { functionName: 'handler', isAsync: true, ... }]
```

Mapea una stack de producción de vuelta a tu código fuente:

```js
import { parse, mapFrames, createSourceMapResolver } from 'stacktern';

const map = await fetch('/assets/app.js.map').then((r) => r.json());
const frames = mapFrames(parse(error), createSourceMapResolver(map, { match: '/assets/app.js' }));
```

## API

### `parse(stackOrError, options?)`

Analiza un stack trace completo y devuelve `StackFrame[]`, con la cima de la stack primero.

- `stackOrError`: una cadena de `error.stack`, o cualquier objeto (normalmente un `Error`) con una propiedad `stack` de tipo string. Un objeto sin ella da `[]`.
- `options.runtime`: `"auto"` (por defecto), `"v8"`, `"jsc"` o `"spidermonkey"`. Alias: `node`, `chrome`, `deno`, `edge`, `bun` para V8; `javascriptcore`, `safari`, `webkit` para JSC; `firefox`, `gecko` para SpiderMonkey. No distingue mayúsculas de minúsculas.
- Detección automática: si alguna línea se parece a `    at ...`, la stack se lee como V8 y solo cuentan esas líneas, así que un mensaje que contenga `@` o `:12:3` nunca se convierte en un frame. En caso contrario, cada línea se lee con la forma `name@location` que comparten SpiderMonkey y JavaScriptCore.
- Las líneas que no son frames (el mensaje, notas como `... 3 lines matching cause stack trace ...`, líneas en blanco) se omiten.
- Lanza `TypeError` cuando la entrada no es ni un string ni un objeto, y `RangeError` para un runtime desconocido.

### `parseFrame(line)`

Analiza una sola línea y detecta su formato a partir de la propia línea. Devuelve un `StackFrame`, o `null` cuando la línea no es un frame. Lanza `TypeError` cuando `line` no es un string.

### `StackFrame`

| Campo | Tipo | Significado |
| --- | --- | --- |
| `functionName` | `string \| null` | El nombre tal como lo imprimió el motor: `load`, `Foo.bar [as baz]`, `Object.<anonymous>`, `get value`, `render/<`, `global code`. `null` cuando no hay nombre o el motor imprimió `<anonymous>`. Los prefijos `async ` y `new ` se trasladan a los flags. |
| `fileName` | `string \| null` | La URL o la ruta exactamente como se imprimió. El código de eval en V8 es `<anonymous>`; el código de eval en SpiderMonkey conserva su pseudonombre, como `https://x/app.js line 7 > eval`. `null` para frames nativos y ubicaciones desconocidas. |
| `lineNumber` | `number \| null` | Empieza en 1. |
| `columnNumber` | `number \| null` | Empieza en 1. |
| `isNative` | `boolean` | `native`, `[native code]`, un builtin impreso como `(<anonymous>)` sin posición, o `Promise.all (index N)`. |
| `isEval` | `boolean` | Código procedente de `eval` o `new Function` (`eval at`, `> eval`, `> Function`, `eval code`). |
| `isAsync` | `boolean` | `at async` en V8, o un prefijo de causa como `async*` o `promise callback*` en SpiderMonkey. |
| `isConstructor` | `boolean` | `at new` en V8. |
| `evalOrigin` | `EvalOrigin \| null` | Dónde se creó el código de eval: `{ functionName, fileName, lineNumber, columnNumber, evalOrigin }`, anidado cuando hay un eval dentro de otro eval. |
| `raw` | `string` | La línea original. |

### `format(frames, options?)`

Vuelve a imprimir los frames como un stack trace y devuelve un string.

- `options.runtime`: `"v8"` (por defecto), `"jsc"` o `"spidermonkey"`, con los mismos alias que `parse`.
- `options.header`: una primera línea, como `"Error: boom"`.
- Los frames pueden ser objetos parciales. La conversión entre motores se hace lo mejor posible para las cadenas de eval y los frames nativos, que cada motor escribe de forma distinta.
- Lanza `TypeError` cuando `frames` no es un array de objetos o `header` no es un string, y `RangeError` para un runtime desconocido.

Las líneas de V8 que `parse` no normalizó se vuelven a imprimir byte a byte, algo que los tests comprueban en cada línea capturada de Node.

### `mapFrames(frames, resolver)`

Llama a `resolver(frame, index)` para cada frame y devuelve frames nuevos con los campos devueltos reemplazados (`fileName`, `lineNumber`, `columnNumber`, `functionName`). Devuelve `null` o `undefined` para conservar un frame tal cual. Los frames se copian, nunca se modifican. Si alguna llamada devuelve una promesa, `mapFrames` devuelve una promesa. Lanza `TypeError` si recibe algo que no es un array o un resolver que no es una función.

### `createSourceMapResolver(map, options?)`

Construye un resolver para `mapFrames` a partir de un source map ([ECMA-426](https://tc39.es/ecma426/), versión 3).

- `map`: el map ya analizado o su texto JSON. Se ignora una primera línea que empiece por `)]}'` (la protección contra XSSI que permite la especificación). Se admiten index maps con `sections`, también anidados; las secciones que apuntan a una `url` no.
- `options.match`: a qué frames se aplica el map: un string con el que termina `fileName`, una `RegExp` o un predicado `(fileName) => boolean`. Por defecto, todo frame que tenga número de línea.
- Búsqueda: el segmento con la mayor columna generada que no supere la columna del frame, en la misma línea generada, igual que el bias por defecto de `source-map`. Un frame sin columna se mapea al primer segmento mapeado de su línea. Una posición dentro de un rango sin mapear se resuelve como `null`.
- `sourceRoot` se une a las fuentes relativas. Los nombres de función no se reescriben (la entrada de `names` en un punto de llamada es el nombre de la función llamada, no el de la que llama).
- Lanza `SyntaxError` para JSON o mappings mal formados, `TypeError` para formas incorrectas y `Error` para una versión distinta de 3 o secciones no válidas.

## Notas de comportamiento y referencias

- V8: [Stack trace API](https://v8.dev/docs/stack-trace-api). El parser maneja `TypeName.method [as alias]`, `new`, `async`, `Promise.all (index N)`, `eval at fn (location), <anonymous>:l:c` con cualquier nivel de anidamiento, `native`, `<anonymous>`, `unknown location` y ubicaciones de WebAssembly `url:wasm-function[i]:0xoffset` (reportadas como línea 1 y columna offset + 1, los mismos números que devuelve la API `CallSite`).
- Nombres y rutas con paréntesis: en `foo (bar) baz (/dir (copy)/a.js:1:2)` la ubicación es la parte entre paréntesis situada más a la izquierda que parece una ubicación y tiene los paréntesis equilibrados, de modo que tanto el nombre como la ruta salen completos. Las data URLs desequilibradas como `data:,x(` se siguen analizando.
- `http://host:8080:5` se lee como puerto 8080, línea 5.
- SpiderMonkey: [Error.prototype.stack en MDN](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Error/stack). `name@url:line:col`, prefijos de causa (`async*`, `promise callback*`, `setTimeout handler*`), nombres anónimos como `outer/<` y pseudonombres de eval `url line N > eval line M > Function`, que se convierten en una cadena de `evalOrigin`.
- JavaScriptCore: `name@url:line:col`, `global code`, `module code`, `eval code`, `[native code]`.
- Bun ejecuta JavaScriptCore pero imprime líneas al estilo V8; también imprime `native:1:11`, `unknown` y posiciones solo con línea, que se manejan correctamente.
- Se manejan las ubicaciones `address at bundle:1:2` de React Native (Hermes).

### Corpus de fixtures

| Archivo | Origen | Stacks |
| --- | --- | --- |
| `test/fixtures/captured-node.json` | Capturado de Node 24.16.0 en Windows, con los datos de `CallSite` de V8 como frames esperados | 27 |
| `test/fixtures/captured-bun.json` | Capturado de Bun 1.3.14 en Windows | 27 |
| `test/fixtures/hand-written.json` | Escrito a mano a partir de los formatos documentados: Chrome, Node, Deno, Edge Legacy, Hermes, Firefox, Safari | 17 |

`npm run capture` (o `bun scripts/capture-fixtures.mjs`) los vuelve a grabar. Solo se reescribe la ruta del repositorio, a `C:\Users\Dev User\stacktern`.

## Benchmarks

`npm run bench`, Node 24.16.0, Windows 10 x64, AMD Ryzen 7 7800X3D, mediana de 7 ejecuciones. Los competidores se instalaron en un directorio temporal y se pasaron con `--compare=<dir>`.

| Carga de trabajo | stacktern | error-stack-parser 2.1.4 | stacktrace-parser 0.1.11 |
| --- | ---: | ---: | ---: |
| Una stack de Node, 5 frames | 420.8k ops/s | 105.7k ops/s | 303.6k ops/s |
| Corpus V8, 35 stacks | 11.9k ops/s | 3.3k ops/s | 7.3k ops/s |
| Corpus Firefox y Safari, 7 stacks | 93.8k ops/s | 22.9k ops/s | 27.2k ops/s |
| Corpus completo, 71 stacks | 5.9k ops/s | 1.8k ops/s | 3.4k ops/s |

Búsquedas en source maps (1000 búsquedas en un map de 80,000 segmentos, sin incluir la construcción):

| stacktern | `node:module` SourceMap (nativo) | source-map-js 1.3.0 |
| ---: | ---: | ---: |
| 68.4k ops/s | 15.5k ops/s | 3.2k ops/s |

`createSourceMapResolver` decodifica todo el string `mappings` de entrada, así que crear uno cuesta más que una búsqueda; reutiliza el resolver.

### Precisión

`node bench/accuracy.mjs --compare=<dir>` puntúa cada parser campo a campo (`functionName`, `fileName`, `lineNumber`, `columnNumber`) sobre las 44 stacks con frames esperados (200 frames), después de alinear las listas de frames para que un frame perdido solo penalice por sí mismo.

| Parser | Todos | Node 24 (capturado) | Chrome | Node | Deno | Edge Legacy | React Native | Firefox | Safari |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stacktern | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| error-stack-parser 2.1.4 | 83.8% | 87.1% | 67.0% | 90.6% | 87.5% | 100% | 83.3% | 77.3% | 81.3% |
| stacktrace-parser 0.1.11 | 85.0% | 87.7% | 73.8% | 100% | 87.5% | 100% | 91.7% | 77.3% | 73.1% |

Interprétalo con cuidado: los valores esperados siguen las convenciones de stacktern, que para las stacks capturadas de Node son los propios valores de `CallSite` de V8. Parte de la diferencia es de convención y no de error; por ejemplo, ambas bibliotecas reportan un frame de eval de V8 en el punto de llamada de `eval` en lugar de la posición dentro del código de eval.

## Tamaño

Medido con `npm run size` (`bun build --minify`, y después zlib):

| Importación | Minificado | gzip | brotli |
| --- | ---: | ---: | ---: |
| Todo | 12.0 kB | 4.6 kB | 4.1 kB |
| Solo `parse` y `parseFrame` | 5.6 kB | 2.3 kB | 2.1 kB |

## Compatibilidad

| Runtime | Estado |
| --- | --- |
| Node 18, 20, 22, 24 | Probado en CI (Linux; Windows y macOS en 24) |
| Bun | La suite de tests completa pasa en local (1.3.14) y en CI |
| Deno | Probado en CI |
| Navegadores | Cualquier navegador con ES2019 (Chrome 73, Firefox 67, Safari 12.1 y posteriores). El análisis funciona con stacks de cualquier motor, se ejecute donde se ejecute. |

`sideEffects: false` y exports con nombre: los bundlers descartan lo que no importas.

## Por qué no X

- **[error-stack-parser](https://www.npmjs.com/package/error-stack-parser)** es la opción de toda la vida y devuelve objetos `StackFrame` completos. En la versión 2.1.4 mantiene `async ` y `new ` en los nombres de función, descarta frames de builtins como `at Array.map (<anonymous>)` y `at async Promise.all (index 1)`, quita los paréntesis de nombres y rutas (`/home/my app (copy)/a.js` se convierte en `/home/my app copy/a.js`), lanza un error con una stack vacía y, en stacks `name@location`, lee una línea de mensaje como `Error: mail a@b.c` como si fuera un frame.
- **[stacktrace-parser](https://www.npmjs.com/package/stacktrace-parser)** es muy pequeño. En la versión 0.1.11 mantiene `async ` y `new ` en los nombres, conserva el prefijo `async*` de Firefox, descarta los frames `Promise.all (index N)` y de WebAssembly, y no tiene flags para frames nativos, de eval, asíncronos o de constructor.
- Ninguno de los dos vuelve a imprimir stacks ni aplica source maps. Si ya usas uno de ellos y cubre tus stacks, no hay problema en seguir con él.

Estos comportamientos se comprobaron ejecutando ambos paquetes con las mismas entradas (`bench/accuracy.mjs`).

## Preguntas frecuentes

**¿Puedo analizar una stack de Safari mientras ejecuto en Node?** Sí. El formato se detecta a partir del texto, no del runtime actual.

**¿Por qué `fileName` es `<anonymous>` en los frames de eval?** Es lo que imprime V8 y lo que reporta su API `CallSite`. El lugar desde el que se llamó a eval está en `evalOrigin`.

**¿Lee `error.cause` o `AggregateError.errors`?** No, analiza una sola stack. Llama a `parse` sobre cada error que te interese.

**¿Admite la salida de Error.prepareStackTrace?** Si tu hook devuelve un string en un formato admitido, sí. Si devuelve otra cosa, `error.stack` es esa otra cosa.

**¿Por qué no usar directamente la API CallSite?** Solo existe en V8, solo para errores creados en el mismo proceso y solo si instalas el hook antes de que se formatee la stack. stacktern trabaja con el texto que ya tienes, venga de logs, informes de fallos u otros motores.

## Sitio web

El [sitio web](https://kwy404.github.io/stacktern/) tiene un playground en vivo: pega una stack, elige un runtime y mira los frames. Está hecho con [Monsoon](https://github.com/kwy404/monsoon), [Voodoo.js](https://github.com/kwy404/Voodoo.js) y [glyphfox](https://github.com/kwy404/glyphfox).

## Licencia

[MIT](../LICENSE). Creado por [Alexandre Kohler](https://github.com/kwy404).
