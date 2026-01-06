/**
 * Pure Petri Net Tick Execution Engine
 *
 * Takes in complete tick state, returns new state with all changes applied.
 * NO MUTATIONS, NO SIDE EFFECTS, NO REACT KNOWLEDGE.
 *
 * Implements the exact 8-step algorithm from DOMAIN_LOGIC.md (lines 297-339).
 */

import type { PlaceData, TransitionData, ArcData, Token } from '../types';
import type {
  ExecutionEntry,
  LogEntry,
  QueuedNetworkMessage,
} from './types';
import { checkTransition } from './transitionChecker';
import { bookTokens } from './tokenBooking';
import {
  getReadyTransitions,
  decrementDelays,
  cleanup,
  removeExecution,
} from './executionList';
import {
  executeActivation,
  createInputSnapshot,
  applyConsumption,
} from '../utils/activationExecutor';
import type { ExecutionContext } from '../utils/activationExecutor';

/**
 * Complete input state for a tick
 */
export interface TickInput {
  places: PlaceData[];
  transitions: TransitionData[];
  edges: ArcData[];
  executionList: ExecutionEntry[];
  networkMessageQueue: QueuedNetworkMessage[];
  currentTick: number;
  netId: string;
  sendMessage?: (msg: any) => void;
}

/**
 * Complete output state after a tick
 */
export interface TickOutput {
  places: PlaceData[];
  transitions: TransitionData[];
  edges: ArcData[];
  executionList: ExecutionEntry[];
  networkMessageQueue: QueuedNetworkMessage[];
  currentTick: number;
  logs: LogEntry[];
  /** IDs of transitions that fired during this tick (including cascades) */
  firedTransitionIds: string[];
}

/**
 * Maximum cascade depth to prevent infinite loops
 */
const MAX_CASCADE_DEPTH = 100;

/**
 * Execute one complete tick
 *
 * Input: current state
 * Output: new state with all changes applied
 *
 * GUARANTEE: Returns completely new objects, does NOT mutate input.
 */
export function executeTick(input: TickInput): TickOutput {
  // Clone input to avoid any mutation
  const state = cloneTickState(input);
  const logs: LogEntry[] = [];

  console.log(
    '[executeTick] INPUT - Places:',
    state.places.map((p) => ({ id: p.id, name: p.name, tokens: p.count, ids: p.tokens.map((t) => t.value) }))
  );
  console.log(
    '[executeTick] INPUT - Transitions:',
    state.transitions.map((t) => ({ id: t.id, name: t.name }))
  );

  const nextTick = state.currentTick + 1;
  logMessage(logs, nextTick, 'info', 'state', `========== TICK ${nextTick} START ==========`);

  // 1. PROCESS NETWORK MESSAGES
  {
    const result = processNetworkMessages(state.places, state.networkMessageQueue, nextTick);
    state.places = result.places;
    state.networkMessageQueue = result.networkMessageQueue;
    logs.push(...result.logs);
  }

  // 2. LOG CURRENT STATE
  {
    const result = logCurrentState(state.places, nextTick);
    logs.push(...result.logs);
  }

  // 3. CHECK ALL TRANSITIONS
  {
    const result = checkAllTransitions(
      state.places,
      state.transitions,
      state.edges,
      state.executionList,
      nextTick
    );
    state.places = result.places;
    state.executionList = result.executionList;
    logs.push(...result.logs);
  }

  // 4. EXECUTE READY TRANSITIONS (with cascading)
  let firedTransitionIds: string[] = [];
  {
    const result = executeReadyTransitions(
      state.places,
      state.transitions,
      state.edges,
      state.executionList,
      nextTick,
      state.netId,
      state.sendMessage
    );
    state.places = result.places;
    state.executionList = result.executionList;
    logs.push(...result.logs);
    firedTransitionIds = result.firedTransitionIds;
  }

  // 5. DECREMENT DELAYS
  state.executionList = decrementDelays(state.executionList);

  // 6. CLEANUP
  state.executionList = cleanup(state.executionList);

  logMessage(logs, nextTick, 'info', 'state', `========== TICK ${nextTick} END ==========`);

  console.log(
    '[executeTick] OUTPUT - Places:',
    state.places.map((p) => ({ id: p.id, name: p.name, tokens: p.count, ids: p.tokens.map((t) => t.value) }))
  );

  return {
    places: state.places,
    transitions: state.transitions,
    edges: state.edges,
    executionList: state.executionList,
    networkMessageQueue: state.networkMessageQueue,
    currentTick: nextTick,
    logs,
    firedTransitionIds,
  };
}

/**
 * STEP 1: Process Network Messages
 */
function processNetworkMessages(
  places: PlaceData[],
  networkMessageQueue: QueuedNetworkMessage[],
  tick: number
): {
  places: PlaceData[];
  networkMessageQueue: QueuedNetworkMessage[];
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];

  if (networkMessageQueue.length === 0) {
    return { places, networkMessageQueue, logs };
  }

  // Clone places for mutation
  let updatedPlaces = deepClonePlaces(places);
  // networkMessageQueue.length checked implicitly via filtering below

  networkMessageQueue.forEach((msg) => {
    try {
      // Find target place
      const targetPlace = updatedPlaces.find((p) => p.name === msg.targetPlace);

      if (!targetPlace) {
        logMessage(
          logs,
          tick,
          'error',
          'network',
          `Target place "${msg.targetPlace}" not found`
        );
        return;
      }

      // Type check
      if (targetPlace.type !== msg.dataType) {
        logMessage(
          logs,
          tick,
          'error',
          'network',
          `Type mismatch: ${msg.targetPlace} expects ${targetPlace.type}, got ${msg.dataType}`
        );
        return;
      }

      // Add token with FIFO overflow handling
      const token: Token = { type: msg.dataType as any, value: msg.data };
      targetPlace.tokens.push(token);

      // FIFO overflow: If capacity exceeded, remove oldest tokens first
      if (targetPlace.capacity !== undefined && targetPlace.tokens.length > targetPlace.capacity) {
        const overflow = targetPlace.tokens.length - targetPlace.capacity;
        targetPlace.tokens.splice(0, overflow);
      }

      targetPlace.count = targetPlace.tokens.length;

      logMessage(
        logs,
        tick,
        'info',
        'network',
        `← ${msg.sourceNet}: Received ${msg.dataType} at ${msg.targetPlace}`
      );
    } catch (err) {
      logMessage(logs, tick, 'error', 'network', `Message processing error: ${err}`);
    }
  });

  return {
    places: updatedPlaces,
    networkMessageQueue: [], // Clear processed messages
    logs,
  };
}

/**
 * STEP 2: Log Current State
 */
function logCurrentState(
  places: PlaceData[],
  tick: number
): {
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];
  const nonEmptyPlaces = places.filter((p) => p.count > 0);

  if (nonEmptyPlaces.length === 0) {
    logMessage(logs, tick, 'info', 'state', 'All places empty');
    return { logs };
  }

  const stateStr = nonEmptyPlaces
    .map((p) => {
      const tokensStr = formatTokens(p.tokens);
      return `${p.name}=[${tokensStr}]`;
    })
    .join(', ');

  logMessage(logs, tick, 'info', 'state', `State: ${stateStr}`);
  return { logs };
}

/**
 * STEP 3: Check All Transitions
 * 
 * Non-Booking Mode:
 * - If delay = 0: Book tokens immediately, consume from places, add to ExecutionList
 * - If delay > 0: Add to ExecutionList with EMPTY TempMarking, tokens stay visible.
 *   Guard will be re-checked when delay reaches 0.
 * 
 * @param firedThisTick - Set of transition IDs that have already fired in this tick (cascade protection)
 */
function checkAllTransitions(
  places: PlaceData[],
  transitions: TransitionData[],
  edges: ArcData[],
  executionList: ExecutionEntry[],
  tick: number,
  firedThisTick: Set<string> = new Set()
): {
  places: PlaceData[];
  executionList: ExecutionEntry[];
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];
  let updatedPlaces = deepClonePlaces(places);
  let updatedExecutionList = [...executionList];

  transitions.forEach((transition) => {
    // Skip if this transition already fired in this tick (cascade protection)
    if (firedThisTick.has(transition.id)) {
      return;
    }
    
    const result = checkTransition(transition, edges, updatedPlaces, updatedExecutionList);

    if (result) {
      // Resolve the actual delay (fixed or external)
      const { delay: resolvedDelay, logs: delayLogs } = resolveDelay(
        transition,
        edges,
        updatedPlaces,
        tick
      );
      logs.push(...delayLogs);

      if (resolvedDelay === 0) {
        // No delay: Book tokens immediately and consume from places
        const entry = bookTokens(
          transition.id,
          transition.name,
          result.guard,
          result.inputs,
          resolvedDelay
        );
        
        // Store matched car target for later consumption
        if (result.matchedCarTarget) {
          (entry as any).matchedCarTarget = result.matchedCarTarget;
          console.log(`[executeTick] Stored matchedCarTarget "${result.matchedCarTarget}" in entry for immediate transition ${transition.name}`);
        }

        // Consume tokens from places (non-constant only)
        result.inputs.forEach((inputPlace) => {
          const placeToUpdate = updatedPlaces.find((p) => p.id === inputPlace.id);
          if (placeToUpdate && !inputPlace.isConstant) {
            placeToUpdate.tokens = [];
            placeToUpdate.count = 0;
          }
        });

        updatedExecutionList.push(entry);

        logMessage(
          logs,
          tick,
          'info',
          'transition',
          `${transition.name}: Enabled, booked tokens (delay=0)`
        );
      } else {
        // Has delay: Add to ExecutionList but DON'T book/consume tokens yet
        // Tokens remain visible, guard will be re-checked when delay reaches 0
        const entry: ExecutionEntry = {
          transitionId: transition.id,
          transitionName: transition.name,
          guardId: result.guard.id,
          remainingDelay: resolvedDelay,
          tempMarking: new Map(), // Empty - non-booking mode
          inputPlaceIds: result.inputs.map(p => p.id),
          matchedCarTarget: result.matchedCarTarget, // Store matched target
        };

        updatedExecutionList.push(entry);

        logMessage(
          logs,
          tick,
          'info',
          'transition',
          `${transition.name}: Scheduled with delay=${resolvedDelay}`
        );
      }
    }
  });

  return {
    places: updatedPlaces,
    executionList: updatedExecutionList,
    logs,
  };
}

/**
 * STEP 4: Execute Ready Transitions (with Cascading)
 * 
 * Each transition can fire at most once per tick (firedThisTick tracking).
 * For delayed transitions (empty TempMarking), re-check the guard before firing.
 */
function executeReadyTransitions(
  places: PlaceData[],
  transitions: TransitionData[],
  edges: ArcData[],
  executionList: ExecutionEntry[],
  tick: number,
  netId: string,
  sendMessage?: (msg: any) => void
): {
  places: PlaceData[];
  executionList: ExecutionEntry[];
  logs: LogEntry[];
  firedTransitionIds: string[];
} {
  const logs: LogEntry[] = [];
  let updatedPlaces = deepClonePlaces(places);
  let updatedExecutionList = [...executionList];
  
  // Track which transitions have fired THIS tick (one fire per tick max)
  const firedThisTick = new Set<string>();

  let iteration = 0;

  while (true) {
    const ready = getReadyTransitions(updatedExecutionList);

    if (ready.length === 0) {
      break;
    }

    if (++iteration > MAX_CASCADE_DEPTH) {
      logMessage(
        logs,
        tick,
        'error',
        'error',
        `Max cascade depth (${MAX_CASCADE_DEPTH}) exceeded - possible infinite loop`
      );
      break;
    }

    // Execute all ready transitions
    ready.forEach((entry) => {
      // Skip if already fired this tick
      if (firedThisTick.has(entry.transitionId)) {
        updatedExecutionList = removeExecution(updatedExecutionList, entry.transitionId);
        return;
      }

      // Check if this is a delayed transition (empty TempMarking = non-booking mode)
      const isDelayedTransition = entry.tempMarking.size === 0;
      
      if (isDelayedTransition) {
        // Re-check the guard now that delay has elapsed
        const transition = transitions.find(t => t.id === entry.transitionId);
        if (!transition) {
          logMessage(logs, tick, 'error', 'error', `Transition ${entry.transitionId} not found`);
          updatedExecutionList = removeExecution(updatedExecutionList, entry.transitionId);
          return;
        }

        // Re-check guard (pass empty execution list to allow this transition to match)
        const execListWithoutThis = updatedExecutionList.filter(e => e.transitionId !== entry.transitionId);
        const recheckResult = checkTransition(transition, edges, updatedPlaces, execListWithoutThis);
        
        if (!recheckResult) {
          // Guard no longer matches - cancel the scheduled transition
          logMessage(
            logs,
            tick,
            'warning',
            'transition',
            `${entry.transitionName}: Guard no longer valid after delay, cancelled`
          );
          updatedExecutionList = removeExecution(updatedExecutionList, entry.transitionId);
          return;
        }

        // Guard still valid - book tokens NOW
        const bookedEntry = bookTokens(
          transition.id,
          transition.name,
          recheckResult.guard,
          recheckResult.inputs,
          0 // delay is 0 now
        );

        // Store matched car target for later consumption (from re-check)
        if (recheckResult.matchedCarTarget) {
          (bookedEntry as any).matchedCarTarget = recheckResult.matchedCarTarget;
          console.log(`[executeTick] Stored matchedCarTarget "${recheckResult.matchedCarTarget}" in bookedEntry for delayed transition ${transition.name}`);
        }

        // Consume tokens from places (non-constant only)
        recheckResult.inputs.forEach((inputPlace) => {
          const placeToUpdate = updatedPlaces.find((p) => p.id === inputPlace.id);
          if (placeToUpdate && !inputPlace.isConstant) {
            placeToUpdate.tokens = [];
            placeToUpdate.count = 0;
          }
        });

        // Execute with the freshly booked entry
        const result = executeTransition(
          bookedEntry,
          updatedPlaces,
          transitions,
          edges,
          tick,
          netId,
          sendMessage
        );
        updatedPlaces = result.places;
        logs.push(...result.logs);
      } else {
        // Immediate transition - execute with existing TempMarking
        const result = executeTransition(
          entry,
          updatedPlaces,
          transitions,
          edges,
          tick,
          netId,
          sendMessage
        );
        updatedPlaces = result.places;
        logs.push(...result.logs);
      }

      // Mark as fired this tick
      firedThisTick.add(entry.transitionId);
      
      // Remove from execution list
      updatedExecutionList = removeExecution(updatedExecutionList, entry.transitionId);
    });

    // RE-CHECK all transitions (cascading) - pass firedThisTick to prevent re-firing
    const reCheckResult = checkAllTransitions(
      updatedPlaces,
      transitions,
      edges,
      updatedExecutionList,
      tick,
      firedThisTick
    );
    updatedPlaces = reCheckResult.places;
    updatedExecutionList = reCheckResult.executionList;
    logs.push(...reCheckResult.logs);
  }

  return {
    places: updatedPlaces,
    executionList: updatedExecutionList,
    logs,
    firedTransitionIds: Array.from(firedThisTick),
  };
}

/**
 * Execute a single transition
 * Runs all activations from the matched guard
 */
function executeTransition(
  entry: ExecutionEntry,
  places: PlaceData[],
  transitions: TransitionData[],
  edges: ArcData[],
  tick: number,
  netId: string,
  sendMessage?: (msg: any) => void
): {
  places: PlaceData[];
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];
  let updatedPlaces = deepClonePlaces(places);

  console.log(
    `[executeTransition] Starting transition ${entry.transitionId}, places before:`,
    updatedPlaces.map((p) => ({ id: p.id, name: p.name, tokens: p.count }))
  );

  // Find transition
  const transition = transitions.find((t) => t.id === entry.transitionId);
  if (!transition) {
    logMessage(logs, tick, 'error', 'error', `Transition ${entry.transitionId} not found`);
    return { places: updatedPlaces, logs };
  }

  // Find matched guard
  const guard = transition.guards.find((g) => g.id === entry.guardId);
  if (!guard) {
    logMessage(logs, tick, 'error', 'error', `Guard ${entry.guardId} not found`);
    return { places: updatedPlaces, logs };
  }

  // Resolve output places (sorted by arc priority for Output1, Output2, etc.)
  const outputArcs = edges
    .filter(
      (e) => e.source === entry.transitionId && e.sourceType === 'transition'
    )
    .sort((a, b) => a.priority - b.priority);
  const outputs = outputArcs.map((arc) => {
    const place = updatedPlaces.find((p) => p.id === arc.target);
    if (!place) {
      throw new Error(`Output place not found: ${arc.target}`);
    }
    return place;
  });

  console.log(
    `[executeTransition] Output arcs for ${entry.transitionId}:`,
    outputArcs.map((a) => ({ source: a.source, target: a.target }))
  );
  console.log(
    `[executeTransition] Output places for ${entry.transitionId}:`,
    outputs.map((p) => ({ id: p.id, name: p.name }))
  );

  // Build inputs from TempMarking
  const inputs = Array.from(entry.tempMarking.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([priority, tokens]) => ({
      id: `temp-${priority}`,
      name: `Input${priority}`,
      type: tokens[0]?.type || 'integer',
      tokens,
      count: tokens.length,
    }));

  console.log(
    `[executeTransition] Inputs from tempMarking for ${entry.transitionId}:`,
    inputs.map((i) => ({ id: i.id, tokens: i.count }))
  );

  // Create snapshot for consistent reading across all activations
  const snapshot = createInputSnapshot(inputs);

  // Execute all activations (read from frozen snapshot, mark consumption)
  guard.activations.forEach((activation) => {
    try {
      const context: ExecutionContext = {
        sendMessage,
        netId,
        matchedCarTarget: entry.matchedCarTarget,
        transitionTags: transition.tags,
      };

      console.log(
        `[executeTransition] Executing activation ${activation.id} for transition ${entry.transitionId}`,
        `Context:`, {
          matchedCarTarget: context.matchedCarTarget,
          transitionTags: context.transitionTags,
          entryMatchedCarTarget: entry.matchedCarTarget
        }
      );
      executeActivation(activation, snapshot, outputs, context);
      console.log(
        `[executeTransition] After activation - outputs have tokens:`,
        outputs.map((p) => ({ id: p.id, tokens: p.count }))
      );
    } catch (err) {
      logMessage(
        logs,
        tick,
        'error',
        'transition',
        `${entry.transitionName}: Activation failed - ${(err as Error).message}`
      );
    }
  });

  // Apply consumption: remove marked tokens from mutable inputs
  applyConsumption(snapshot);

  // Restore any remaining (unconsumed) tokens to their original places
  // This handles partial consumption (e.g., Move($1[0]) on a place with 2 tokens)
  inputs.forEach((input, index) => {
    const inputNumber = index + 1; // 1-based priority
    
    // If there are ANY tokens still in the input array, restore them
    if (input.tokens.length > 0) {
      const originalPlaceId = entry.inputPlaceIds[index];
      const originalPlace = updatedPlaces.find((p) => p.id === originalPlaceId);
      
      if (originalPlace) {
        console.log(
          `[executeTransition] Restoring ${input.tokens.length} remaining tokens from Input${inputNumber} to ${originalPlace.name}`
        );
        originalPlace.tokens.push(...input.tokens);
        originalPlace.count = originalPlace.tokens.length;
      }
    }
  });

  logMessage(
    logs,
    tick,
    'info',
    'transition',
    `${entry.transitionName} fired (${guard.description || 'default guard'})`
  );

  console.log(
    `[executeTransition] FINAL places after transition ${entry.transitionId}:`,
    updatedPlaces.map((p) => ({ id: p.id, name: p.name, tokens: p.count, ids: p.tokens.map((t) => t.value) }))
  );

  return { places: updatedPlaces, logs };
}

/**
 * ========================================================================
 * Utility Functions
 * ========================================================================
 */

/**
 * Deep clone tick state to avoid mutations
 */
function cloneTickState(input: TickInput): TickInput {
  return {
    ...input,
    places: deepClonePlaces(input.places),
    transitions: input.transitions.map((t) => ({ ...t, guards: [...t.guards] })),
    edges: input.edges.map((e) => ({ ...e })),
    executionList: input.executionList.map((e) => ({
      ...e,
      tempMarking: new Map(e.tempMarking),
      inputPlaceIds: [...e.inputPlaceIds],
    })),
    networkMessageQueue: input.networkMessageQueue.map((m) => ({ ...m })),
  };
}

/**
 * Deep clone places
 */
function deepClonePlaces(places: PlaceData[]): PlaceData[] {
  return places.map((place) => ({
    ...place,
    tokens: place.tokens.map((t) => ({ ...t })),
    initialTokens: place.initialTokens.map((t) => ({ ...t })),
  }));
}

/**
 * Resolve the actual delay for a transition
 * 
 * If externalDelay is true, reads the delay value from Input1[0]
 * Otherwise, returns the fixed transition.delay
 * 
 * Returns { delay, logs } where logs contains any warnings/errors encountered
 */
function resolveDelay(
  transition: TransitionData,
  edges: ArcData[],
  places: PlaceData[],
  tick: number
): { delay: number; logs: LogEntry[] } {
  const logs: LogEntry[] = [];

  if (!transition.externalDelay) {
    return { delay: transition.delay, logs };
  }

  // Find the input place with priority 1 (Input1)
  const input1Arc = edges
    .filter((e) => e.target === transition.id)
    .sort((a, b) => a.priority - b.priority)[0]; // First arc (priority 1)

  if (!input1Arc) {
    logMessage(
      logs,
      tick,
      'error',
      'transition',
      `${transition.name}: External delay enabled but no Input1 found. Using delay=0.`
    );
    return { delay: 0, logs };
  }

  const input1Place = places.find((p) => p.id === input1Arc.source);

  if (!input1Place) {
    logMessage(
      logs,
      tick,
      'error',
      'transition',
      `${transition.name}: Input1 place not found. Using delay=0.`
    );
    return { delay: 0, logs };
  }

  // Get token at index 0
  const token = input1Place.tokens[0];

  if (!token) {
    logMessage(
      logs,
      tick,
      'error',
      'transition',
      `${transition.name}: Input1[0] has no token. Using delay=0.`
    );
    return { delay: 0, logs };
  }

  // Extract numeric value
  if (token.type !== 'integer' && token.type !== 'float') {
    logMessage(
      logs,
      tick,
      'error',
      'transition',
      `${transition.name}: Input1[0] is not numeric (type: ${token.type}). Using delay=0.`
    );
    return { delay: 0, logs };
  }

  let delay = token.value as number;

  // Clamp to 0 and warn if negative
  if (delay < 0) {
    logMessage(
      logs,
      tick,
      'warning',
      'transition',
      `${transition.name}: Input1[0] has negative delay (${delay}). Clamped to 0.`
    );
    delay = 0;
  }

  return { delay, logs };
}

/**
 * Add log entry
 */
function logMessage(
  logs: LogEntry[],
  tick: number,
  level: LogEntry['level'],
  category: LogEntry['category'],
  message: string,
  details?: any
): void {
  logs.push({
    tick,
    timestamp: Date.now(),
    level,
    category,
    message,
    details,
  });

  // Also log to console
  const prefix = `[Tick ${tick}]`;
  if (level === 'error') {
    console.error(prefix, message, details);
  } else if (level === 'warning') {
    console.warn(prefix, message, details);
  } else {
    console.log(prefix, message, details);
  }
}

/**
 * Format tokens for display
 */
function formatTokens(tokens: Token[]): string {
  return tokens
    .map((t) => {
      if (t.type === 'car') {
        const car = t.value as any;
        return `Car(${car.model})`;
      }
      return String(t.value);
    })
    .join(', ');
}
