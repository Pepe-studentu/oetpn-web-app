import { registerFunction } from './types';

function num(x: unknown, fn: string, idx: number): number {
  if (typeof x !== 'number' || !isFinite(x)) {
    throw new Error(`${fn}: argument ${idx + 1} must be a finite number, got ${typeof x === 'number' ? x : typeof x}`);
  }
  return x;
}

registerFunction('abs', (x) => Math.abs(num(x, 'abs', 0)));
registerFunction('sign', (x) => Math.sign(num(x, 'sign', 0)));
registerFunction('floor', (x) => Math.floor(num(x, 'floor', 0)));
registerFunction('ceil', (x) => Math.ceil(num(x, 'ceil', 0)));
registerFunction('round', (x) => Math.round(num(x, 'round', 0)));
registerFunction('sqrt', (x) => Math.sqrt(num(x, 'sqrt', 0)));
registerFunction('pow', (x, y) => Math.pow(num(x, 'pow', 0), num(y, 'pow', 1)));

registerFunction('min', (...args) => {
  if (args.length === 0) throw new Error('min: needs at least one argument');
  return Math.min(...args.map((a, i) => num(a, 'min', i)));
});

registerFunction('max', (...args) => {
  if (args.length === 0) throw new Error('max: needs at least one argument');
  return Math.max(...args.map((a, i) => num(a, 'max', i)));
});

registerFunction('clamp', (x, lo, hi) => {
  const v = num(x, 'clamp', 0);
  const l = num(lo, 'clamp', 1);
  const h = num(hi, 'clamp', 2);
  return Math.min(h, Math.max(l, v));
});

registerFunction('gcd', (...args) => {
  if (args.length < 2) throw new Error('gcd: needs at least two arguments');
  const ints = args.map((a, i) => {
    const n = num(a, 'gcd', i);
    if (!Number.isInteger(n)) throw new Error(`gcd: argument ${i + 1} must be an integer, got ${n}`);
    return Math.abs(n);
  });
  let result = ints[0];
  for (let i = 1; i < ints.length; i++) {
    let a = result;
    let b = ints[i];
    while (b !== 0) { const t = b; b = a % b; a = t; }
    result = a;
  }
  return result;
});

registerFunction('lcm', (...args) => {
  if (args.length < 2) throw new Error('lcm: needs at least two arguments');
  const gcdFn = (a: number, b: number): number => {
    a = Math.abs(a); b = Math.abs(b);
    while (b !== 0) { const t = b; b = a % b; a = t; }
    return a;
  };
  const ints = args.map((a, i) => {
    const n = num(a, 'lcm', i);
    if (!Number.isInteger(n)) throw new Error(`lcm: argument ${i + 1} must be an integer, got ${n}`);
    return n;
  });
  let result = ints[0];
  for (let i = 1; i < ints.length; i++) {
    const g = gcdFn(result, ints[i]);
    result = g === 0 ? 0 : Math.abs(result * ints[i]) / g;
  }
  return result;
});

registerFunction('mod', (x, y) => {
  const a = num(x, 'mod', 0);
  const b = num(y, 'mod', 1);
  if (b === 0) throw new Error('mod: division by zero');
  return ((a % b) + b) % b; // always non-negative
});
