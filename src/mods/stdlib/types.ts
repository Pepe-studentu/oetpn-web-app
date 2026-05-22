/**
 * Free-function registry. Functions written here are callable from the
 * expression DSL (both conditions and Expression activations) by their
 * registered name, e.g. `gcd($1[0], $2[0])`.
 *
 * To add a new function: write it in a stdlib file (or your own mod file)
 * and call registerFunction(name, fn).
 */

export type DslFunction = (...args: unknown[]) => unknown;

const registry = new Map<string, DslFunction>();

export function registerFunction(name: string, fn: DslFunction): void {
  if (registry.has(name)) {
    console.warn(`[FunctionRegistry] Function '${name}' is already registered. Overwriting.`);
  }
  registry.set(name, fn);
}

export function getFunction(name: string): DslFunction | undefined {
  return registry.get(name);
}

export function hasFunction(name: string): boolean {
  return registry.has(name);
}

export function getAllFunctionNames(): string[] {
  return [...registry.keys()].sort();
}
