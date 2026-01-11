/**
 * Random Number Generator (RNG) Module
 *
 * Provides both seeded (deterministic) and unseeded (true random) number generation.
 * Uses Mulberry32 PRNG algorithm for seeded randomness, ensuring reproducible sequences.
 */

/**
 * RNG Interface - describes the shape of an RNG object
 * Both the main-thread RNG class and the worker's RNG implement this interface
 */
export interface IRNG {
  random(): number;
  randomInt(min: number, max: number): number;
  randomFloat(min: number, max: number): number;
  randomBool(prob: number): boolean;
  randomChoice<T>(array: T[]): T;
  randomChoices<T>(array: T[], count: number): T[];
}

/**
 * Hash a string to a 32-bit integer seed
 */
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash);
}

/**
 * Mulberry32 PRNG algorithm
 * Fast, simple, and produces good quality pseudorandom numbers
 */
function createMulberry32(seed: number): () => number {
  return function() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/**
 * RNG class providing seeded and unseeded random number generation
 *
 * Usage:
 *   const rng = new RNG();           // Unseeded (true random via Math.random)
 *   const rng = new RNG(12345);      // Seeded with number
 *   const rng = new RNG('mynet');    // Seeded with string (hashed to number)
 */
export class RNG implements IRNG {
  private next: () => number;

  /**
   * Create a new RNG instance
   * @param seed - Optional seed (number or string). If omitted, uses Math.random (unseeded).
   */
  constructor(seed?: number | string) {
    if (seed !== undefined) {
      const numericSeed = typeof seed === 'string' ? hashString(seed) : seed;
      this.next = createMulberry32(numericSeed);
    } else {
      this.next = Math.random;
    }
  }

  /**
   * Returns a random float in [0, 1)
   */
  random(): number {
    return this.next();
  }

  /**
   * Returns a random integer in [min, max] (inclusive on both ends)
   * @param min - Minimum value (inclusive)
   * @param max - Maximum value (inclusive)
   */
  randomInt(min: number, max: number): number {
    return Math.floor(this.random() * (max - min + 1)) + min;
  }

  /**
   * Returns a random float in [min, max)
   * @param min - Minimum value (inclusive)
   * @param max - Maximum value (exclusive)
   */
  randomFloat(min: number, max: number): number {
    return this.random() * (max - min) + min;
  }

  /**
   * Returns true with the given probability
   * @param prob - Probability of returning true (0-1)
   */
  randomBool(prob: number): boolean {
    return this.random() < prob;
  }

  /**
   * Returns a random element from an array
   * @param array - Array to choose from
   */
  randomChoice<T>(array: T[]): T {
    if (array.length === 0) {
      throw new Error('Cannot choose from empty array');
    }
    return array[Math.floor(this.random() * array.length)];
  }

  /**
   * Returns n random elements from an array (with replacement)
   * @param array - Array to choose from
   * @param count - Number of elements to pick
   */
  randomChoices<T>(array: T[], count: number): T[] {
    if (array.length === 0) {
      return [];
    }
    const result: T[] = [];
    for (let i = 0; i < count; i++) {
      result.push(this.randomChoice(array));
    }
    return result;
  }
}
