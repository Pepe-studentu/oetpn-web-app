/**
 * Transition Checker Module
 *
 * Checks if transitions are enabled by:
 * 1. Resolving input/output arcs by priority
 * 2. Evaluating guard conditions in order
 * 3. Returning the first matched guard with resolved places
 *
 * This is a pure function with no side effects.
 * Works directly with PlaceData, not React Flow nodes.
 */

import type { ArcData, PlaceData, TransitionData } from '../types';
import type { Guard, EvaluationContext } from '../models/guards';
import type { ExecutionEntry } from './types';
import { evaluateCondition } from '../utils/conditionEvaluator';
import { parseCondition } from '../utils/conditionParser';

/**
 * Result of checking a transition
 */
export interface TransitionCheckResult {
  guard: Guard; // Which guard matched
  inputs: PlaceData[]; // Input places (sorted by arc priority)
  outputs: PlaceData[]; // Output places
  matchedCarTarget?: string; // Car target matched by hasCarForMe (if any)
}

/**
 * Check if a transition is enabled and return matched guard
 *
 * Returns null if:
 * - Transition is already in execution list
 * - Transition is async (not yet implemented)
 * - No guard evaluates to true
 *
 * PURE FUNCTION: No side effects, works with plain data objects.
 *
 * @param transition - The transition to check
 * @param edges - All edges in the graph
 * @param places - All places in the graph
 * @param executionList - Current execution list (to avoid double-booking)
 * @returns Matched guard with resolved places, or null
 */
export function checkTransition(
  transition: TransitionData,
  edges: ArcData[],
  places: PlaceData[],
  executionList: ExecutionEntry[]
): TransitionCheckResult | null {
  // Skip if already in execution list
  if (executionList.some((e) => e.transitionId === transition.id)) {
    return null;
  }

  // Skip async transitions (not yet implemented)
  if (transition.isAsync) {
    console.warn(
      `[TransitionChecker] ${transition.name}: Async transitions not yet implemented, skipping`
    );
    return null;
  }

  // Resolve input and output arcs
  const inputArcs = getInputArcs(transition.id, edges);
  const outputArcs = getOutputArcs(transition.id, edges);

  const inputs = resolveInputPlaces(inputArcs, places);
  const outputs = resolveOutputPlaces(outputArcs, places);

  // Evaluate guards in order (first match wins)
  for (const guard of transition.guards) {
    try {
      // Parse AST on-demand if not already parsed
      if (!guard.condition.ast && guard.condition.text.trim()) {
        guard.condition.ast = parseCondition(guard.condition.text);
      }

      // Skip if no AST (empty condition or parse failed)
      if (!guard.condition.ast) {
        continue;
      }

      // Build evaluation context
      const context: EvaluationContext = {
        inputs: inputs.map((place) => ({
          id: place.id,
          name: place.name,
          type: place.type,
          tokens: place.tokens,
          count: place.count,
          capacity: place.capacity,
        })),
        transition: {
          id: transition.id,
          name: transition.name,
          tags: transition.tags,
        },
      };

      // Evaluate condition
      const result = evaluateCondition(guard.condition.ast, context);

      if (result) {
        // Guard matched!
        console.log(
          `[TransitionChecker] ${transition.name}: Guard "${guard.description || guard.id}" matched`
        );
        return { guard, inputs, outputs, matchedCarTarget: context.matchedCarTarget };
      }
      // Clear any previous errors since evaluation succeeded
      guard.condition.parseError = undefined;
    } catch (err) {
      // Log error but continue to next guard
      console.error(
        `[TransitionChecker] ${transition.name}: Guard evaluation error:`,
        err
      );
      guard.condition.parseError = (err as Error).message;
    }
  }

  // No guard matched
  return null;
}

/**
 * Get input arcs for a transition, sorted by priority (ascending)
 *
 * Input arcs: Place → Transition
 */
function getInputArcs(transitionId: string, edges: ArcData[]): ArcData[] {
  return edges
    .filter(
      (e) =>
        e.targetType === 'transition' && e.target === transitionId
    )
    .sort((a, b) => a.priority - b.priority);
}

/**
 * Get output arcs for a transition, sorted by priority (ascending)
 *
 * Output arcs: Transition → Place
 * Priority determines output numbering: Output1, Output2, etc.
 */
function getOutputArcs(transitionId: string, edges: ArcData[]): ArcData[] {
  return edges
    .filter(
      (e) => e.sourceType === 'transition' && e.source === transitionId
    )
    .sort((a, b) => a.priority - b.priority);
}

/**
 * Resolve input places from arcs
 *
 * @param arcs - Input arcs (already sorted by priority)
 * @param places - All places
 * @returns Array of places in priority order
 * @throws Error if place not found
 */
function resolveInputPlaces(arcs: ArcData[], places: PlaceData[]): PlaceData[] {
  return arcs.map((arc) => {
    const place = places.find((p) => p.id === arc.source);
    if (!place) {
      throw new Error(`Input place not found: ${arc.source}`);
    }
    return place;
  });
}

/**
 * Resolve output places from arcs
 *
 * @param arcs - Output arcs
 * @param places - All places
 * @returns Array of places
 * @throws Error if place not found
 */
function resolveOutputPlaces(arcs: ArcData[], places: PlaceData[]): PlaceData[] {
  return arcs.map((arc) => {
    const place = places.find((p) => p.id === arc.target);
    if (!place) {
      throw new Error(`Output place not found: ${arc.target}`);
    }
    return place;
  });
}
