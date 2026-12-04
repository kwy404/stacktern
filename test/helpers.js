// Test helpers: a seeded PRNG and a small source map VLQ encoder, written
// independently from the decoder in src/ so the two can check each other.

/** mulberry32, a tiny deterministic PRNG. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 VLQ for one signed integer (ECMA-426, "Base64 VLQ"). */
export function vlq(value) {
  let v = value < 0 ? (-value << 1) | 1 : value << 1;
  let out = '';
  do {
    let digit = v & 31;
    v >>>= 5;
    if (v > 0) digit |= 32;
    out += CHARS[digit];
  } while (v > 0);
  return out;
}

/**
 * Encodes absolute segments into a "mappings" string.
 * @param {Array<Array<number[]>>} lines per generated line, segments of
 *   [column] or [column, source, line, column] or [..., name], absolute values.
 */
export function encode(lines) {
  let src = 0;
  let srcLine = 0;
  let srcCol = 0;
  let name = 0;
  return lines
    .map((segs) => {
      let col = 0;
      return segs
        .map((s) => {
          let out = vlq(s[0] - col);
          col = s[0];
          if (s.length >= 4) {
            out += vlq(s[1] - src) + vlq(s[2] - srcLine) + vlq(s[3] - srcCol);
            src = s[1];
            srcLine = s[2];
            srcCol = s[3];
          }
          if (s.length === 5) {
            out += vlq(s[4] - name);
            name = s[4];
          }
          return out;
        })
        .join(',');
    })
    .join(';');
}
