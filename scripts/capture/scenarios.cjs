// CommonJS scenarios: CommonJS frames carry plain file system paths (on
// Windows, backslash paths with a drive letter) instead of file:// URLs.
'use strict';
const vm = require('node:vm');

exports.scenarios = {
  commonjs() {
    function readConfig() {
      throw new Error('commonjs');
    }
    readConfig();
  },
  vmNamedScript() {
    vm.runInNewContext('function run() { throw new Error("vm") }\nrun()', {}, { filename: 'virtual (vm) script.js' });
  },
  vmAnonymousScript() {
    vm.runInNewContext('throw new Error("vm anonymous")');
  },
  callAndApply() {
    function target() {
      throw new Error('call');
    }
    target.call(null);
  },
};
