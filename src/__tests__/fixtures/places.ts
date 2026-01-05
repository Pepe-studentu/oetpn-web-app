/**
 * Test fixtures for creating mock places and tokens
 * Used in condition evaluator and activation executor tests
 */

import type { Token } from '../../types';

/**
 * Create a float place with given values
 */
export function createFloatPlace(id: string, name: string, values: number[], capacity?: number) {
  return {
    id,
    name,
    type: 'float',
    tokens: values.map((v): Token => ({ type: 'float', value: v })),
    count: values.length,
    capacity,
  };
}

/**
 * Create an integer place with given values
 */
export function createIntegerPlace(id: string, name: string, values: number[], capacity?: number) {
  return {
    id,
    name,
    type: 'integer',
    tokens: values.map((v): Token => ({ type: 'integer', value: v })),
    count: values.length,
    capacity,
  };
}

/**
 * Create a string place with given values
 */
export function createStringPlace(id: string, name: string, values: string[]) {
  return {
    id,
    name,
    type: 'string',
    tokens: values.map((v): Token => ({ type: 'string', value: v })),
    count: values.length,
  };
}

/**
 * Create a boolean place with given values
 */
export function createBooleanPlace(id: string, name: string, values: boolean[]) {
  return {
    id,
    name,
    type: 'boolean',
    tokens: values.map((v): Token => ({ type: 'boolean', value: v })),
    count: values.length,
  };
}

/**
 * Create a Car place with given car tokens
 */
export function createCarPlace(id: string, name: string, cars: any[], capacity?: number) {
  return {
    id,
    name,
    type: 'car',
    tokens: cars.map((car): Token => ({ type: 'car', value: car })),
    count: cars.length,
    capacity,
  };
}

/**
 * Create a simple Car token
 */
export function createCar(model: string, targets: string[] = [], options: any = {}) {
  return {
    model,
    number: options.number || 'ABC123',
    color: options.color || 'blue',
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
