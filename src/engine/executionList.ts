/**
 * Execution List Management
 *
 * Pure functions for managing the delay-based execution queue.
 * Transitions are added to the execution list when their guards match,
 * and are executed when their delay reaches 0.
 *
 * All functions are pure (return new arrays, no mutations).
 */

import type { ExecutionEntry } from './types';

/**
 * Add a new execution entry to the list
 *
 * @param list - Current execution list
 * @param entry - New entry to add
 * @returns New execution list with entry added
 */
export function addExecution(
  list: ExecutionEntry[],
  entry: ExecutionEntry
): ExecutionEntry[] {
  return [...list, entry];
}

/**
 * Get transitions ready to fire (remainingDelay === 0)
 *
 * @param list - Current execution list
 * @returns Array of entries with delay exactly 0
 */
export function getReadyTransitions(
  list: ExecutionEntry[]
): ExecutionEntry[] {
  return list.filter((e) => e.remainingDelay === 0);
}

/**
 * Decrement all delays by 1
 *
 * Called once per tick (DOMAIN_LOGIC.md step 5).
 * Skips entries that were added during cascade (they haven't "waited" yet).
 * Resets the addedDuringCascade flag for all entries.
 *
 * @param list - Current execution list
 * @returns New list with delays decremented (except for cascade entries)
 */
export function decrementDelays(
  list: ExecutionEntry[]
): ExecutionEntry[] {
  return list.map((e) => ({
    ...e,
    // Only decrement if NOT added during cascade
    remainingDelay: e.addedDuringCascade ? e.remainingDelay : e.remainingDelay - 1,
    // Reset flag for next tick
    addedDuringCascade: false,
  }));
}

/**
 * Remove entries with delay < 0
 *
 * After execution, entries have delay -1 and should be removed.
 * Called during cleanup phase (DOMAIN_LOGIC.md step 6).
 *
 * @param list - Current execution list
 * @returns New list without completed entries
 */
export function cleanup(list: ExecutionEntry[]): ExecutionEntry[] {
  return list.filter((e) => e.remainingDelay >= 0);
}

/**
 * Remove a specific entry by transition ID
 *
 * Used after a transition fires to remove it from the execution list.
 *
 * @param list - Current execution list
 * @param transitionId - ID of transition to remove
 * @returns New list without the specified entry
 */
export function removeExecution(
  list: ExecutionEntry[],
  transitionId: string
): ExecutionEntry[] {
  return list.filter((e) => e.transitionId !== transitionId);
}

/**
 * Check if a transition is already in the execution list
 *
 * Used to prevent double-booking of transitions.
 *
 * @param list - Current execution list
 * @param transitionId - ID of transition to check
 * @returns True if transition is already executing
 */
export function isTransitionExecuting(
  list: ExecutionEntry[],
  transitionId: string
): boolean {
  return list.some((e) => e.transitionId === transitionId);
}
