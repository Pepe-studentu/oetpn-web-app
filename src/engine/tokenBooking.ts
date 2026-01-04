/**
 * Token Booking Module
 *
 * Implements the TempMarking mechanism (DOMAIN_LOGIC.md lines 364-378).
 * When a transition's guard matches, all tokens from input places are:
 * 1. Cloned to TempMarking (organized by arc priority)
 * 2. Marked for consumption (callers handle actual consumption)
 *
 * IMPORTANT: Constant places (isConstant: true) are READ-ONLY.
 * Tokens are read but NOT consumed from constant places.
 *
 * PURE FUNCTION: Does not mutate input, returns new ExecutionEntry.
 */

import type { PlaceData, Token } from '../types';
import type { Guard } from '../models/guards';
import type { ExecutionEntry, TempMarking } from './types';

/**
 * Book tokens for an enabled transition
 *
 * PURE FUNCTION: Does not mutate inputs.
 * Creates a TempMarking with cloned tokens from input places.
 *
 * @param transitionId - Unique transition ID
 * @param transitionName - Transition name (for logging)
 * @param guard - The matched guard (for activation execution)
 * @param inputs - Input places (sorted by arc priority)
 * @param delay - Transition delay (from transition.data.delay)
 * @param addedDuringCascade - Whether this entry is being added during cascade
 * @returns ExecutionEntry with booked tokens in TempMarking
 */
export function bookTokens(
  transitionId: string,
  transitionName: string,
  guard: Guard,
  inputs: PlaceData[],
  delay: number,
  addedDuringCascade: boolean
): ExecutionEntry {
  const tempMarking: TempMarking = new Map();
  const inputPlaceIds: string[] = [];

  inputs.forEach((inputPlace, index) => {
    const arcPriority = index + 1; // Convert 0-based to 1-based priority

    // Clone tokens (always, even for constant places)
    const clonedTokens = inputPlace.tokens.map(cloneToken);
    tempMarking.set(arcPriority, clonedTokens);
    inputPlaceIds.push(inputPlace.id);

    console.log(
      `[TokenBooking] Booked ${clonedTokens.length} tokens from ${inputPlace.name} (priority ${arcPriority})`
    );
  });

  return {
    transitionId,
    transitionName,
    guardId: guard.id,
    remainingDelay: delay,
    tempMarking,
    inputPlaceIds,
    addedDuringCascade,
  };
}

/**
 * Deep clone a token
 *
 * Uses JSON serialization for simplicity.
 * Works for all token types (integer, float, string, boolean, car, fuzzy).
 *
 * @param token - Token to clone
 * @returns Deep copy of token
 */
function cloneToken(token: Token): Token {
  return JSON.parse(JSON.stringify(token));
}
