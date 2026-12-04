// Tiny syntax highlighters shared by the site build (code samples) and the
// page itself (playground editor, live hero window). They return HTML with
// <span class="tk-*"> tokens and never produce any other markup, so the
// output is safe to insert after escaping.

export function esc(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const span = (cls, text) => `<span class="tk-${cls}">${esc(text)}</span>`;

const JS_TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(import|export|from|const|let|var|function|return|await|async|new|if|else|for|of|in|throw|try|catch|typeof|default|require)\b|\b(true|false|null|undefined)\b|\b(\d[\d_.]*)\b|([A-Za-z_$][\w$]*)(?=\s*\()|(\.[A-Za-z_$][\w$]*)/g;

export function highlightJs(code) {
  let out = '';
  let last = 0;
  for (const m of code.matchAll(JS_TOKEN)) {
    out += esc(code.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1]) out += span('com', m[1]);
    else if (m[2]) out += span('str', m[2]);
    else if (m[3]) out += span('key', m[3]);
    else if (m[4] || m[5]) out += span('num', m[0]);
    else if (m[6]) out += span('fn', m[6]);
    else out += '.' + span('prop', m[7].slice(1));
  }
  return out + esc(code.slice(last));
}

// Highlights one location such as "file:///a/b.js:12:5" or "https://x/app.js?v=2:3:9".
function location(text) {
  const m = /^(.*?)(:\d+)(:\d+)?$/.exec(text);
  if (!m) return span('path', text);
  return span('path', m[1]) + span('num', m[2]) + (m[3] ? span('num', m[3]) : '');
}

export function highlightStack(text) {
  return String(text)
    .split('\n')
    .map((line) => {
      let m = /^(\s*)(at)(\s+)(async\s+|new\s+)?(.*?)(\s*)\((.*)\)(\s*)$/.exec(line);
      if (m) {
        return esc(m[1]) + span('key', m[2]) + m[3] + (m[4] ? span('key', m[4]) : '') + span('fn', m[5]) + m[6] + '(' + location(m[7]) + ')' + esc(m[8]);
      }
      m = /^(\s*)(at)(\s+)(async\s+)?(\S.*)$/.exec(line);
      if (m) return esc(m[1]) + span('key', m[2]) + m[3] + (m[4] ? span('key', m[4]) : '') + location(m[5]);
      m = /^(\s*)((?:[\w$.<>/\[\] ]|\\.)*?(?:\*)?)?(@)(.+)$/.exec(line);
      if (m && !/\s(?:at|@)\s/.test(line) && !/^\w*Error\b/.test(line)) {
        return esc(m[1]) + span('fn', m[2] || '') + span('key', '@') + location(m[4]);
      }
      if (/^\s*\w*(Error|Exception)\b/.test(line)) return span('err', line);
      return esc(line);
    })
    .join('\n');
}

export function highlightJson(value) {
  const json = JSON.stringify(value, null, 2);
  let out = '';
  let last = 0;
  for (const m of json.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g)) {
    out += esc(json.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1]) out += m[2] ? span('prop', m[1]) + m[2] : span('str', m[1]);
    else out += span('num', m[0]);
  }
  return out + esc(json.slice(last));
}
