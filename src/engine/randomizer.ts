/**
 * Token Randomizer Engine
 *
 * Provides randomization logic for all token types with configurable parameters.
 * Used by the simulation engine to randomize tokens when they arrive at random places.
 */

import type { Token, RandomizerConfig } from '../types';
import type { IRNG } from '../utils/rng';

/**
 * 100 animal names for car model generation
 * Alphabetically organized, common and recognizable animals
 */
export const ANIMAL_NAMES = [
  'Aardvark', 'Albatross', 'Alligator', 'Alpaca', 'Ant',
  'Antelope', 'Armadillo', 'Badger', 'Barracuda', 'Bat',
  'Bear', 'Beaver', 'Bee', 'Bison', 'Buffalo',
  'Butterfly', 'Camel', 'Capybara', 'Caribou', 'Cassowary',
  'Cat', 'Caterpillar', 'Cheetah', 'Chicken', 'Chimpanzee',
  'Chinchilla', 'Clam', 'Cobra', 'Cockroach', 'Cod',
  'Condor', 'Cormorant', 'Coyote', 'Crab', 'Crane',
  'Crocodile', 'Crow', 'Deer', 'Dingo', 'Dinosaur',
  'Dog', 'Dolphin', 'Donkey', 'Dove', 'Dragonfly',
  'Duck', 'Eagle', 'Echidna', 'Eel', 'Egret',
  'Elephant', 'Elk', 'Emu', 'Falcon', 'Ferret',
  'Finch', 'Flamingo', 'Fox', 'Frog', 'Gazelle',
  'Gecko', 'Giraffe', 'Goat', 'Goose', 'Gorilla',
  'Grasshopper', 'Grouse', 'Hamster', 'Hare', 'Hawk',
  'Hedgehog', 'Heron', 'Hippo', 'Hornet', 'Horse',
  'Hummingbird', 'Hyena', 'Ibex', 'Ibis', 'Iguana',
  'Impala', 'Jackal', 'Jaguar', 'Jellyfish', 'Kangaroo',
  'Kiwi', 'Koala', 'Komodo', 'Lemur', 'Leopard',
  'Lion', 'Llama', 'Lobster', 'Lynx', 'Magpie',
  'Mantis', 'Meerkat', 'Mole', 'Mongoose', 'Moose',
];

/**
 * Generate an HSL color with guaranteed visibility on white background
 * Ensures sufficient contrast by constraining lightness to darker values
 *
 * @param rng - Random number generator
 * @returns HSL color string (e.g., "hsl(240, 80%, 40%)")
 */
export function generateCarColor(rng: IRNG): string {
  const hue = rng.randomInt(0, 360);
  const saturation = rng.randomInt(40, 100);
  const lightness = rng.randomInt(20, 60); // Dark enough for good contrast on white
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

/**
 * Normalize an array of probabilities to sum to 1.0
 * If all probabilities are 0, returns equal distribution
 *
 * @param probs - Array of probability values
 * @returns Normalized probabilities summing to 1.0
 */
export function normalizeProbabilities(probs: number[]): number[] {
  const sum = probs.reduce((a, b) => a + b, 0);
  if (sum === 0) {
    // Equal distribution if all are 0
    return probs.map(() => 1 / probs.length);
  }
  return probs.map(p => p / sum);
}

/**
 * Select vehicle type based on probabilities
 * Uses cumulative probability distribution for selection
 *
 * @param rng - Random number generator
 * @param taxiProb - Probability of taxi
 * @param busProb - Probability of bus
 * @param emergencyProb - Probability of emergency vehicle
 * @returns Object with boolean flags for vehicle types
 */
export function selectCarType(
  rng: IRNG,
  taxiProb: number,
  busProb: number,
  emergencyProb: number
): { isTaxi: boolean; isBus: boolean; isPriority: boolean } {
  const regularProb = Math.max(0, 1 - taxiProb - busProb - emergencyProb);
  const probs = normalizeProbabilities([taxiProb, busProb, emergencyProb, regularProb]);

  const rand = rng.random();
  let cumulative = 0;

  // Taxi
  cumulative += probs[0];
  if (rand < cumulative) {
    return { isTaxi: true, isBus: false, isPriority: false };
  }

  // Bus
  cumulative += probs[1];
  if (rand < cumulative) {
    return { isTaxi: false, isBus: true, isPriority: false };
  }

  // Emergency
  cumulative += probs[2];
  if (rand < cumulative) {
    return { isTaxi: false, isBus: false, isPriority: true };
  }

  // Regular (fallback)
  return { isTaxi: false, isBus: false, isPriority: false };
}

/**
 * Randomize a token based on place randomizer configuration
 * Returns a NEW token (does not mutate input)
 *
 * Type guards ensure that only matching token types are randomized.
 * If token type doesn't match config type, the token is returned unchanged.
 *
 * @param token - Token to randomize
 * @param config - Randomizer configuration for the place
 * @param rng - Random number generator
 * @returns New randomized token or unchanged token if type mismatch
 */
export function randomizeToken(
  token: Token,
  config: RandomizerConfig,
  rng: IRNG
): Token {
  switch (config.type) {
    case 'integer': {
      if (token.type !== 'integer') return token; // Type mismatch, skip
      return {
        type: 'integer',
        value: rng.randomInt(config.min, config.max)
      };
    }

    case 'float': {
      if (token.type !== 'float') return token; // Type mismatch, skip
      return {
        type: 'float',
        value: rng.randomFloat(config.min, config.max)
      };
    }

    case 'boolean': {
      if (token.type !== 'boolean') return token; // Type mismatch, skip
      return {
        type: 'boolean',
        value: rng.randomBool(config.trueProbability)
      };
    }

    case 'car': {
      if (token.type !== 'car') return token; // Type mismatch, skip

      // Select vehicle type based on probabilities
      const { isTaxi, isBus, isPriority } = selectCarType(
        rng,
        config.taxiProbability,
        config.busProbability,
        config.emergencyProbability
      );

      // Generate model name: "Animal Number" (e.g., "Kangaroo 42")
      const animal = rng.randomChoice(ANIMAL_NAMES);
      const number = rng.randomInt(1, 99);
      const model = `${animal} ${number}`;

      // Pick random targets from pool (with replacement)
      const targets = config.targetPool.length > 0
        ? rng.randomChoices(config.targetPool, config.targetCount)
        : [];

      return {
        type: 'car',
        value: {
          model,
          color: generateCarColor(rng),
          targets,
          isBus,
          isTaxi,
          isPriority
        }
      };
    }

    case 'string': {
      if (token.type !== 'string') return token; // Type mismatch, skip
      
      // Pick random string from pool
      const randomString = config.pool.length > 0
        ? rng.randomChoice(config.pool)
        : token.value; // Fall back to original if pool is empty
      
      return {
        type: 'string',
        value: randomString
      };
    }

    case 'fuzzy':
      // TBD - not implemented yet, return unchanged
      return token;
  }
}
