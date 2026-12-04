// Code that throws in many different ways, used by scripts/capture-fixtures.mjs
// to record real stack traces. Every scenario is a function that throws (or
// rejects). Keep the line layout stable: fixtures record line numbers.

let imports = 0;

export const scenarios = {
  plain() {
    function thrower() {
      throw new Error('plain');
    }
    thrower();
  },
  constructor() {
    class Widget {
      constructor() {
        throw new Error('constructor');
      }
    }
    new Widget();
  },
  anonymousClass() {
    new (class {
      constructor() {
        throw new Error('anonymous class');
      }
    })();
  },
  staticMethod() {
    class Store {
      static load() {
        throw new Error('static');
      }
    }
    Store.load();
  },
  getter() {
    const o = {
      get value() {
        throw new Error('getter');
      },
    };
    return o.value;
  },
  privateMethod() {
    class Vault {
      #open() {
        throw new Error('private');
      }
      run() {
        this.#open();
      }
    }
    new Vault().run();
  },
  methodAlias() {
    const o = {
      real() {
        throw new Error('alias');
      },
    };
    o.alias = o.real;
    o.alias();
  },
  symbolName() {
    const o = {
      [Symbol.iterator]() {
        throw new Error('symbol');
      },
    };
    o[Symbol.iterator]();
  },
  nameWithParens() {
    function f() {
      throw new Error('weird name');
    }
    Object.defineProperty(f, 'name', { value: 'render (legacy) view' });
    f();
  },
  evalCall() {
    eval('(function inner() { throw new Error("eval"); })()');
  },
  nestedEval() {
    eval('eval("throw new Error(\\"nested eval\\")")');
  },
  newFunction() {
    new Function('a', 'b', 'throw new Error("new Function")')();
  },
  builtinCallback() {
    [1].map(function mapper() {
      throw new Error('map');
    });
  },
  builtinThrows() {
    JSON.parse('{');
  },
  promiseExecutor() {
    let error;
    new Promise(() => {
      error = new Error('executor');
    });
    throw error;
  },
  generator() {
    function* steps() {
      throw new Error('generator');
    }
    steps().next();
  },
  async asyncChain() {
    async function load() {
      await null;
      throw new Error('async');
    }
    async function handler() {
      await load();
    }
    await handler();
  },
  async promiseAll() {
    async function task() {
      await null;
      throw new Error('Promise.all');
    }
    await Promise.all([Promise.resolve(1), task()]);
  },
  async asyncGenerator() {
    async function* feed() {
      await null;
      throw new Error('async generator');
    }
    for await (const x of feed()) void x;
  },
  async dataUrlModule() {
    // A fresh URL per call: a module that failed once rethrows the same error.
    await import('data:text/javascript,export%20function%20boom()%20%7B%20throw%20new%20Error(%22data%22)%3B%20%7D%3B%20boom()%3B%2F%2F' + ++imports);
  },
  proxyTrap() {
    const p = new Proxy({}, {
      get() {
        throw new Error('proxy');
      },
    });
    return p.anything;
  },
  timerCallback() {
    return new Promise((resolve, reject) => {
      setTimeout(function onTimer() {
        try {
          null.missing();
        } catch (error) {
          reject(error);
        }
      }, 1);
    });
  },
  wasmImport() {
    // (module (import "e" "f" (func)) (func (export "run") call 0))
    const bytes = new Uint8Array([
      0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 2, 7, 1, 1, 101, 1, 102, 0, 0, 3, 2, 1, 0, 7, 7, 1, 3, 114,
      117, 110, 0, 1, 10, 6, 1, 4, 0, 16, 0, 11,
    ]);
    const instance = new WebAssembly.Instance(new WebAssembly.Module(bytes), {
      e: {
        f() {
          throw new Error('wasm');
        },
      },
    });
    instance.exports.run();
  },
};
