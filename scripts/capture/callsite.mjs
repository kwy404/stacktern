// Turns a V8 CallSite (from Error.prepareStackTrace) into the frame shape
// stacktern produces, using only the engine's structured data plus the
// CallSite's own text for the printed function name. Used to record expected
// frames for captured fixtures and by the live cross check test.
//
// Normalizations, documented in the README: "<anonymous>" names become null,
// "async " and "new " prefixes become flags, eval code without a script name
// gets the file name "<anonymous>" (the text V8 prints), and frames without a
// script or position (builtins such as Array.map) count as native.

/**
 * @param {any} site a V8 CallSite
 * @param {(text: any) => any} [clean] rewrites names and paths
 */
export function truth(site, clean = (t) => t) {
  const printed = site.toString();
  const fileName = site.getFileName() ?? null;
  const line = site.getLineNumber() ?? null;
  const column = site.getColumnNumber() ?? null;
  const isEval = site.isEval();
  const isAsync = typeof site.isAsync === 'function' ? site.isAsync() : false;
  const isPromiseAll = typeof site.isPromiseAll === 'function' ? site.isPromiseAll() : false;
  let where;
  if (isPromiseAll) where = `index ${site.getPromiseIndex()}`;
  else if (isEval) where = `${site.getEvalOrigin()}, ${site.getScriptNameOrSourceURL() || '<anonymous>'}:${line}:${column}`;
  else if (fileName && fileName.startsWith('wasm://') && /:wasm-function\[\d+\]:0x[\da-f]+$/.test(printed)) {
    where = printed.slice(printed.lastIndexOf(fileName)).replace(/\)$/, '');
  } else if (fileName) where = line != null ? `${fileName}:${line}:${column}` : fileName;
  else where = site.isNative() ? 'native' : '<anonymous>';
  let name;
  if (printed === where || printed === 'async ' + where) name = null;
  else if (printed.endsWith(` (${where})`)) name = printed.slice(0, -(where.length + 3));
  else throw new Error(`unexpected CallSite text ${JSON.stringify(printed)} for location ${JSON.stringify(where)}`);
  const isConstructor = site.isConstructor();
  if (name !== null && isAsync && name.startsWith('async ')) name = name.slice(6);
  if (name !== null && isConstructor && name.startsWith('new ')) name = name.slice(4);
  if (name === '<anonymous>' || name === '') name = null;
  return {
    functionName: clean(name),
    fileName: isEval && !fileName && line != null ? '<anonymous>' : clean(fileName),
    lineNumber: line,
    columnNumber: column,
    isNative: site.isNative() || (!fileName && line == null && !isEval),
    isEval,
    isAsync,
    isConstructor,
    evalOrigin: isEval ? clean(site.getEvalOrigin()) : null,
  };
}
