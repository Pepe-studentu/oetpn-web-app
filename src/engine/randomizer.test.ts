import { describe, it, expect } from 'vitest';
import { randomizeToken } from './randomizer';
import { RNG } from '../utils/rng';
import type { StringRandomizerConfig } from '../types';

describe('String Randomizer', () => {
  it('should randomize string tokens from pool', () => {
    const rng = new RNG(12345); // Seeded RNG for deterministic testing
    const config: StringRandomizerConfig = {
      type: 'string',
      pool: ['apple', 'banana', 'cherry', 'apple'], // apple appears twice (more likely)
    };

    const token = { type: 'string' as const, value: 'original' };

    // Randomize multiple times and check results are from pool
    const results = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const result = randomizeToken(token, config, rng);
      expect(result.type).toBe('string');
      expect(config.pool).toContain(result.value);
      results.add(result.value);
    }

    // Should have gotten multiple different values from pool
    expect(results.size).toBeGreaterThan(1);
  });

  it('should return original token if pool is empty', () => {
    const rng = new RNG();
    const config: StringRandomizerConfig = {
      type: 'string',
      pool: [],
    };

    const token = { type: 'string' as const, value: 'original' };
    const result = randomizeToken(token, config, rng);

    expect(result.value).toBe('original');
  });

  it('should return original token if type mismatch', () => {
    const rng = new RNG();
    const config: StringRandomizerConfig = {
      type: 'string',
      pool: ['apple', 'banana'],
    };

    const token = { type: 'integer' as const, value: 42 };
    const result = randomizeToken(token, config, rng);

    expect(result).toEqual(token);
  });
});
