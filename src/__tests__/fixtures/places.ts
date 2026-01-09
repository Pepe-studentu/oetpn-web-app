/**
 * Test fixtures for creating mock places and tokens
 * Used in condition evaluator and activation executor tests
 */

import type { Token } from '../../types';

/**
 * Create a float place with given values
 */
export function createFloatPlace(id: string, name: string, values: number[], capacity?: number) {
  const tokens = values.map((v): Token => ({ type: 'float', value: v }));
  return {
    id,
    name,
    type: 'float' as const,
    tokens,
    initialTokens: tokens.map((t) => ({ ...t })), // Deep clone for initialTokens
    isConstant: false,
    count: values.length,
    capacity,
    isRandom: false,
    randomizerConfig: null,
  };
}

/**
 * Create an integer place with given values
 */
export function createIntegerPlace(id: string, name: string, values: number[], capacity?: number) {
  const tokens = values.map((v): Token => ({ type: 'integer', value: v }));
  return {
    id,
    name,
    type: 'integer' as const,
    tokens,
    initialTokens: tokens.map((t) => ({ ...t })),
    isConstant: false,
    count: values.length,
    capacity,
    isRandom: false,
    randomizerConfig: null,
  };
}

/**
 * Create a string place with given values
 */
export function createStringPlace(id: string, name: string, values: string[]) {
  const tokens = values.map((v): Token => ({ type: 'string', value: v }));
  return {
    id,
    name,
    type: 'string' as const,
    tokens,
    initialTokens: tokens.map((t) => ({ ...t })),
    isConstant: false,
    count: values.length,
    isRandom: false,
    randomizerConfig: null,
  };
}

/**
 * Create a boolean place with given values
 */
export function createBooleanPlace(id: string, name: string, values: boolean[]) {
  const tokens = values.map((v): Token => ({ type: 'boolean', value: v }));
  return {
    id,
    name,
    type: 'boolean' as const,
    tokens,
    initialTokens: tokens.map((t) => ({ ...t })),
    isConstant: false,
    count: values.length,
    isRandom: false,
    randomizerConfig: null,
  };
}

/**
 * Create a Car place with given car tokens
 */
export function createCarPlace(id: string, name: string, cars: any[], capacity?: number) {
  const tokens = cars.map((car): Token => ({ type: 'car', value: car }));
  return {
    id,
    name,
    type: 'car' as const,
    tokens,
    initialTokens: tokens.map((t) => ({ ...t })),
    isConstant: false,
    count: cars.length,
    capacity,
    isRandom: false,
    randomizerConfig: null,
  };
}

/**
 * Create a simple Car token
 */
export function createCar(model: string, targets: string[] = [], options: any = {}) {
  return {
    model,
    number: options.number || 'ABC123',
    color: options.color || '#FF0000',
    targets,
    isBus: options.isBus || false,
    isTaxi: options.isTaxi || false,
    isPriority: options.isPriority || false,
  };
}

/**
 * Mock places for common test scenarios
 */
export const mockPlaces = {
  temperature: createFloatPlace('p1', 'Temperature', [25.5]),
  setpoint: createFloatPlace('p2', 'Setpoint', [20.0]),
  empty: createFloatPlace('p3', 'Empty', []),
  multipleFloats: createFloatPlace('p4', 'Multiple', [1.0, 2.0, 3.0]),

  counter: createIntegerPlace('p5', 'Counter', [5]),
  multipleInts: createIntegerPlace('p6', 'MultiInts', [10, 20, 30]),

  name: createStringPlace('p7', 'Name', ['Alice']),
  names: createStringPlace('p8', 'Names', ['Alice', 'Bob', 'Charlie']),

  flag: createBooleanPlace('p9', 'Flag', [true]),
  flags: createBooleanPlace('p10', 'Flags', [true, false, true]),

  carQueue: createCarPlace('p11', 'CarQueue', [
    createCar('CarA', ['Station1', 'Station2']),
    createCar('CarB', ['Station3'], { isBus: true }),
  ]),
};
