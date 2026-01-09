/**
 * Prediction Engine for Visual Cues
 *
 * Runs a "dry-run" tick simulation to determine which transitions
 * will fire in the next step. This includes full cascade simulation.
 *
 * The prediction distinguishes between:
 * - fireableNow: Transitions that will fire in the next tick (including cascades)
 * - scheduledDelayed: Transitions in executionList with remainingDelay > 0 that won't fire yet
 */

import type { PlaceData, TransitionData, ArcData } from '../types';
import type { ExecutionEntry, QueuedNetworkMessage } from './types';
import { executeTick, type TickInput } from './executeTick';
import { RNG } from '../utils/rng';

/**
 * Result of predicting the next step
 */
export interface PredictionResult {
  /** Transition IDs that will fire in the next tick (including cascades) */
  fireableNow: string[];
  /** Transition IDs that are scheduled but waiting (remainingDelay > 0, won't fire next tick) */
  scheduledDelayed: string[];
  /** Arc IDs connected to fireable transitions (for highlighting) */
  fireableArcs: string[];
  /** Arc IDs connected to scheduled transitions (for highlighting) */
  scheduledArcs: string[];
}

/**
 * Predict what will happen in the next tick
 *
 * This runs a full simulation (including cascades) on a CLONED state
 * to determine which transitions will fire and which are scheduled.
 *
 * @param places - Current place state
 * @param transitions - All transitions
 * @param edges - All edges
 * @param executionList - Current execution list
 * @param currentTick - Current tick number
 * @param netId - Network ID
 * @param networkMessageQueue - Pending network messages (will be processed at start of tick)
 * @returns Prediction result with fireable and scheduled transitions/arcs
 */
export function predictNextStep(
  places: PlaceData[],
  transitions: TransitionData[],
  edges: ArcData[],
  executionList: ExecutionEntry[],
  currentTick: number,
  netId: string,
  networkMessageQueue: QueuedNetworkMessage[] = []
): PredictionResult {
  // Build input for dry-run tick
  // IMPORTANT: Include networkMessageQueue so prediction accounts for pending messages
  const tickInput: TickInput = {
    places,
    transitions,
    edges,
    executionList,
    networkMessageQueue, // Include pending messages for accurate prediction
    currentTick,
    netId,
    sendMessage: undefined, // Don't actually send messages
    rng: new RNG(),
  };

  // Clone and simulate
  const output = executeTick(tickInput);

  // fireableNow = transitions that fired during the dry-run (directly from engine)
  const fireableNow = new Set<string>(output.firedTransitionIds);

  // scheduledDelayed = transitions with delay > 0 that won't fire next tick
  // Sources:
  // 1. Entries in CURRENT (input) executionList with delay > 0 that didn't fire
  // 2. Entries in OUTPUT executionList that didn't fire (newly scheduled during dry-run)
  //    Note: output entries have already been decremented, so delay=1 becomes 0
  //    We check >= 0 to catch all scheduled-but-not-fired transitions
  const scheduledDelayed = new Set<string>();
  
  // From input: transitions already scheduled that didn't fire
  executionList.forEach((entry) => {
    if (entry.remainingDelay > 0 && !fireableNow.has(entry.transitionId)) {
      scheduledDelayed.add(entry.transitionId);
    }
  });
  
  // From output: transitions in executionList that didn't fire
  // (these were scheduled during the dry-run but haven't fired yet)
  output.executionList.forEach((entry) => {
    if (!fireableNow.has(entry.transitionId)) {
      scheduledDelayed.add(entry.transitionId);
    }
  });

  // Compute connected arcs
  const fireableArcs = new Set<string>();
  const scheduledArcs = new Set<string>();

  edges.forEach((edge) => {
    const arcData = edge as unknown as { id: string; source: string; target: string; data?: ArcData };
    const edgeId = arcData.data?.id || arcData.id;
    
    // Check if source or target is a fireable transition
    if (fireableNow.has(arcData.source) || fireableNow.has(arcData.target)) {
      fireableArcs.add(edgeId);
    }
    // Check if source or target is a scheduled transition
    if (scheduledDelayed.has(arcData.source) || scheduledDelayed.has(arcData.target)) {
      scheduledArcs.add(edgeId);
    }
  });

  return {
    fireableNow: Array.from(fireableNow),
    scheduledDelayed: Array.from(scheduledDelayed),
    fireableArcs: Array.from(fireableArcs),
    scheduledArcs: Array.from(scheduledArcs),
  };
}
