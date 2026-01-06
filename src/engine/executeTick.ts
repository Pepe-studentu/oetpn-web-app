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

  const nextTick = state.currentTick + 1;
  logMessage(logs, nextTick, 'info', 'state', '======================================================================');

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

  // LOG FINAL STATE
  {
    const placeLines = formatPlacesList(state.places, 'Places finally:');
    placeLines.forEach((line) => {
      logMessage(logs, nextTick, 'info', 'state', line);
    });
  }
  logMessage(logs, nextTick, 'info', 'state', '======================================================================');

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
  
  // Create multi-line place listing
  const placeLines = formatPlacesList(places, 'Places initially:');
  
  // Log each line separately to keep logs clean
  placeLines.forEach((line) => {
    logMessage(logs, tick, 'info', 'state', line);
  });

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

      executeActivation(activation, snapshot, outputs, context);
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
    // If there are ANY tokens still in the input array, restore them
    if (input.tokens.length > 0) {
      const originalPlaceId = entry.inputPlaceIds[index];
      const originalPlace = updatedPlaces.find((p) => p.id === originalPlaceId);
      
      if (originalPlace) {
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
    `${entry.transitionName} fired: ${formatConditionAndActivations(guard, entry.inputPlaceIds, edges)}`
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
    }
}

/**
 * Format a single token for display
 */
function formatToken(token: Token): string {
  if (token.type === 'car') {
    const car = token.value as any;
    // Format: Car(model, type -> targets)
    const types = [];
    if (car.isBus) types.push('Bus');
    if (car.isTaxi) types.push('Taxi');
    if (car.isPriority) types.push('Priority');
    const typeStr = types.length > 0 ? types.join('|') : 'Regular';
    const targets = car.targets.join(',');
    return `Car(${car.model}, ${typeStr} -> [${targets}])`;
  }
  return String(token.value);
}

/**
 * Format tokens for display
 */
function formatTokens(tokens: Token[]): string {
  return tokens.map(formatToken).join(', ');
}

/**
 * Format a place with its details for logging
 */
function formatPlaceDetail(place: PlaceData): string {
  const tokens = place.count === 0 ? '[]' : `[${formatTokens(place.tokens)}]`;
  return `${place.name}(${place.type})${tokens}`;
}

/**
 * Format all places for "Places initially" or "Places finally" output
 * Groups places for readability (3 per line)
 */
function formatPlacesList(places: PlaceData[], label: string): string[] {
  const placesPerLine = 3;
  const formatted = places.map(formatPlaceDetail);
  const lines: string[] = [label];
  
  for (let i = 0; i < formatted.length; i += placesPerLine) {
    const chunk = formatted.slice(i, i + placesPerLine);
    lines.push('  ' + chunk.join(', '));
  }
  
  return lines;
}

/**
 * Format a single activation for display (matching the UI format)
 */
function formatActivationDisplay(activation: any, _inputPlaceIds: string[], _edges: ArcData[]): string {
  if (!activation || !activation.type) return 'Unknown';
  
  const type = activation.type;
  
  // Helper to format output target
  const formatOutputs = (outputIds?: number[]): string => {
    if (!outputIds || outputIds.length === 0) return 'All outputs';
    return `Output${outputIds.join(', Output')}`;
  };
  
  switch (type) {
    case 'Move': {
      const inputRef = activation.input;
      const inputStr = inputRef.tokenIndex !== undefined 
        ? `Input${inputRef.number}[${inputRef.tokenIndex}]`
        : `Input${inputRef.number}`;
      const outputs = formatOutputs(activation.outputs);
      return `Move(${inputStr}) → ${outputs}`;
    }
    case 'Copy': {
      const inputRef = activation.input;
      const inputStr = inputRef.tokenIndex !== undefined 
        ? `Input${inputRef.number}[${inputRef.tokenIndex}]`
        : `Input${inputRef.number}`;
      const outputs = formatOutputs(activation.outputs);
      return `Copy(${inputStr}) → ${outputs}`;
    }
    case 'Clear':
      return 'Clear() → All outputs';
    case 'ConsumeInput': {
      const inputRef = activation.input;
      const inputStr = inputRef.tokenIndex !== undefined 
        ? `Input${inputRef.number}[${inputRef.tokenIndex}]`
        : `Input${inputRef.number}`;
      return `ConsumeInput(${inputStr}) → (no output)`;
    }
    case 'Arithmetic':
      return `Arithmetic(${activation.operator})`;
    case 'SendOverNetwork': {
      const inputRef = activation.input;
      const inputStr = inputRef.tokenIndex !== undefined 
        ? `Input${inputRef.number}[${inputRef.tokenIndex}]`
        : `Input${inputRef.number}`;
      return `SendOverNetwork(${inputStr}) → ${activation.targetNet}/${activation.targetPlace}`;
    }
    default:
      return type;
  }
}

/**
 * Format condition and activations for transition log
 */
function formatConditionAndActivations(guard: any, inputPlaceIds: string[], edges: ArcData[]): string {
  const conditionText = guard.condition?.text || 'true';
  const activationTexts = (guard.activations || [])
    .map((a: any) => formatActivationDisplay(a, inputPlaceIds, edges))
    .join(', ');
  
  return `${conditionText} => ${activationTexts}`;
}

/**
 * Generate a net structure dump for logging
 * Shows all places with initial tokens and types, transitions with guards/tags
 */
export function generateNetStructureDump(
  places: PlaceData[],
  transitions: TransitionData[],
  edges?: ArcData[]
): string[] {
  const lines: string[] = [];
  const edgeArray = edges || [];

  lines.push('========== NET STRUCTURE ==========');

  // Places section
  lines.push('PLACES:');
  places.forEach((place) => {
    const initialTokens =
      place.initialTokens.length === 0
        ? '[]'
        : `[${formatTokens(place.initialTokens)}]`;
    lines.push(`  ${place.name}(${place.type})${initialTokens}`);
  });

  // Transitions section
  lines.push('TRANSITIONS:');
  transitions.forEach((transition) => {
    const tagsStr = transition.tags.length > 0 ? `[${transition.tags.join(', ')}]` : '';
    
    // Get input place IDs for this transition
    const inputArcs = edgeArray
      .filter(e => e.target === transition.id && e.targetType === 'transition')
      .sort((a, b) => a.priority - b.priority);
    const inputPlaceIds = inputArcs.map(a => a.source);
    
    if (transition.guards.length === 1) {
      // Single guard: inline format
      const guard = transition.guards[0];
      const guardInfo = formatConditionAndActivations(guard, inputPlaceIds, edgeArray);
      lines.push(`  ${transition.name}${tagsStr} : ${guardInfo}`);
    } else {
      // Multiple guards: use bullet points
      lines.push(`  ${transition.name}${tagsStr}`);
      transition.guards.forEach((guard) => {
        const guardInfo = formatConditionAndActivations(guard, inputPlaceIds, edgeArray);
        lines.push(`    • ${guardInfo}`);
      });
    }
  });
  lines.push('===================================');

  return lines;
}
