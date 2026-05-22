import { registerFunction } from './types';

function str(x: unknown, fn: string, idx: number): string {
  if (typeof x !== 'string') {
    throw new Error(`${fn}: argument ${idx + 1} must be a string, got ${typeof x}`);
  }
  return x;
}

registerFunction('len', (x) => {
  if (typeof x === 'string') return x.length;
  if (Array.isArray(x)) return x.length;
  throw new Error(`len: argument must be a string or array, got ${typeof x}`);
});

registerFunction('upper', (x) => str(x, 'upper', 0).toUpperCase());
registerFunction('lower', (x) => str(x, 'lower', 0).toLowerCase());
registerFunction('trim', (x) => str(x, 'trim', 0).trim());

registerFunction('concat', (...args) => args.map((a) => String(a)).join(''));

registerFunction('contains', (haystack, needle) => {
  const h = str(haystack, 'contains', 0);
  const n = str(needle, 'contains', 1);
  return h.includes(n);
});

registerFunction('startsWith', (haystack, needle) => {
  return str(haystack, 'startsWith', 0).startsWith(str(needle, 'startsWith', 1));
});

registerFunction('endsWith', (haystack, needle) => {
  return str(haystack, 'endsWith', 0).endsWith(str(needle, 'endsWith', 1));
});

registerFunction('split', (haystack, sep) => {
  return str(haystack, 'split', 0).split(str(sep, 'split', 1));
});

registerFunction('parseInt', (x) => {
  const s = typeof x === 'string' ? x : String(x);
  const n = parseInt(s, 10);
  if (isNaN(n)) throw new Error(`parseInt: cannot parse '${s}' as integer`);
  return n;
});

registerFunction('parseFloat', (x) => {
  const s = typeof x === 'string' ? x : String(x);
  const n = parseFloat(s);
  if (isNaN(n)) throw new Error(`parseFloat: cannot parse '${s}' as float`);
  return n;
});

registerFunction('toString', (x) => {
  if (x === null || x === undefined) return '';
  return String(x);
});
