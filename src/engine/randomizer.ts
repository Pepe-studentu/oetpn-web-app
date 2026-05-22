/**
 * Token Randomizer Engine
 *
 * Dispatches token randomization to the type's mod via the TypeRegistry.
 * Each type in src/mods/types/ declares its own randomizer (or omits it).
 */

import type { Token, RandomizerConfig } from '../types';
import type { IRNG } from '../utils/rng';
// Side-effect import: ensures type mod *data* is registered when running
// inside the simulation worker. This file must never import the UI side
// (mods/types/index.ts), since the worker bundle cannot contain JSX.
import { getType } from '../mods/types/data';

/**
 * Randomize a token based on place randomizer configuration.
 * Returns a NEW token (does not mutate input).
 *
 * If the config type doesn't match the token type, or the type isn't
 * registered, or the type has no randomizer, the token is returned unchanged.
 */
export function randomizeToken(
  token: Token,
  config: RandomizerConfig,
  rng: IRNG,
): Token {
  if (token.type !== config.type) return token;
  const def = getType(token.type);
  if (!def?.randomizer) return token;
  const { type: _t, ...cfg } = config;
  const newValue = def.randomizer.randomize(token.value, cfg, rng);
  return { type: token.type, value: newValue };
}
