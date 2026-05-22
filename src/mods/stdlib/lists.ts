import { registerFunction } from './types';

function arr(x: unknown, fn: string, idx: number): unknown[] {
  if (!Array.isArray(x)) {
    throw new Error(`${fn}: argument ${idx + 1} must be an array, got ${typeof x}`);
  }
  return x;
}

registerFunction('listContains', (list, item) => arr(list, 'listContains', 0).includes(item));
registerFunction('listAny', (list) => arr(list, 'listAny', 0).length > 0);
registerFunction('listEmpty', (list) => arr(list, 'listEmpty', 0).length === 0);
registerFunction('listFirst', (list) => {
  const a = arr(list, 'listFirst', 0);
  if (a.length === 0) throw new Error('listFirst: array is empty');
  return a[0];
});
registerFunction('listLast', (list) => {
  const a = arr(list, 'listLast', 0);
  if (a.length === 0) throw new Error('listLast: array is empty');
  return a[a.length - 1];
});

/** Build a list from arguments: list(1, 2, 3) → [1, 2, 3]. */
registerFunction('list', (...args) => args);
