import { describe, it, expect } from 'vitest';
import { addTokensToOutput } from '../activations/types';
import { RNG } from '../utils/rng';
import type { StringRandomizerConfig, PlaceData } from '../types';

describe('String Randomization in Place', () => {
  it('should randomize tokens when added to random string place', () => {
    const rng = new RNG(12345);
    const config: StringRandomizerConfig = {
      type: 'string',
      pool: ['apple', 'banana', 'cherry'],
    };

    const place: Partial<PlaceData> = {
      id: 'p1',
      name: 'Test Place',
      type: 'string',
      tokens: [],
      isRandom: true,
      randomizerConfig: config,
      count: 0,
    };

    const token = { type: 'string' as const, value: 'original' };

    // Add token to the random place
    addTokensToOutput(place as any, [token], rng);

    // Token should be randomized to one from the pool
    expect(place.tokens).toHaveLength(1);
    expect(place.tokens![0].type).toBe('string');
    expect(config.pool).toContain((place.tokens![0] as any).value);
    expect((place.tokens![0] as any).value).not.toBe('original');
  });

  it('should not randomize if place is not marked as random', () => {
    const rng = new RNG(12345);
    const config: StringRandomizerConfig = {
      type: 'string',
      pool: ['apple', 'banana', 'cherry'],
    };

    const place: Partial<PlaceData> = {
      id: 'p1',
      name: 'Test Place',
      type: 'string',
      tokens: [],
      isRandom: false, // NOT random
      randomizerConfig: config,
      count: 0,
    };

    const token = { type: 'string' as const, value: 'original' };

    // Add token to the place
    addTokensToOutput(place as any, [token], rng);

    // Token should NOT be randomized
    expect(place.tokens).toHaveLength(1);
    expect((place.tokens![0] as any).value).toBe('original');
  });

  it('should not randomize if no RNG provided', () => {
    const config: StringRandomizerConfig = {
      type: 'string',
      pool: ['apple', 'banana', 'cherry'],
    };

    const place: Partial<PlaceData> = {
      id: 'p1',
      name: 'Test Place',
      type: 'string',
      tokens: [],
      isRandom: true,
      randomizerConfig: config,
      count: 0,
    };

    const token = { type: 'string' as const, value: 'original' };

    // Add token without RNG
    addTokensToOutput(place as any, [token]); // No RNG provided

    // Token should NOT be randomized
    expect(place.tokens).toHaveLength(1);
    expect((place.tokens![0] as any).value).toBe('original');
  });
});
