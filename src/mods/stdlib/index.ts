/**
 * Stdlib entry. Imports each function module for side-effect registration.
 * Worker-safe (no JSX, no DOM).
 *
 * To add a new function library, create another file in this folder, import
 * it below, and call registerFunction(name, fn) inside that file.
 */

import './math';
import './strings';
import './lists';

export {
  registerFunction,
  getFunction,
  hasFunction,
  getAllFunctionNames,
} from './types';
export type { DslFunction } from './types';
