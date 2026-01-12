/**
 * Pure Petri Net Tick Execution Engine (v2 - Rewrite)
 *
 * Takes in complete tick state, returns new state with all changes applied.
 * NO MUTATIONS, NO SIDE EFFECTS, NO REACT KNOWLEDGE.
 *
 * Algorithm per tick:
 * 1. Process network messages
 * 2. Check all transitions (conditions only) → find enabled
 * 3. For enabled transitions:
 *    a. Mark tokens for consumption (based on activations)
 *    b. Book tokens (clone for execution)
 *    c. Consume marked tokens
 *    d. Execute activations with booked tokens
 * 4. Cascade: repeat step 2-3 until no new transitions enabled
 * 5. Decrement delays for scheduled transitions
 * 6. Cleanup
 */

import type { PlaceData, TransitionData, ArcData, Token } from '../types';
import type { Guard } from '../models/guards';
import type {
  ExecutionEntry,
  LogEntry,
  QueuedNetworkMessage,
} from './types';
import { checkTransition } from './transitionChecker';
import { activationRegistry, cloneToken } from '../activations';
import { getConsumedTokens as registryGetConsumedTokens } from '../activations/utils';
import type { Activation, ExecutionContext, InputReference } from '../activations/types';
import type { IRNG } from '../utils/rng';

// ============================================================================
// Types
// ============================================================================

export interface TickInput {
  places: PlaceData[];
  transitions: TransitionData[];
  edges: ArcData[];
  executionList: ExecutionEntry[];
  networkMessageQueue: QueuedNetworkMessage[];
  currentTick: number;
  netId: string;
  sendMessage?: (msg: any) => void;
  rng: IRNG;
}

export interface TickOutput {
  places: PlaceData[];
  transitions: TransitionData[];
  edges: ArcData[];
  executionList: ExecutionEntry[];
  networkMessageQueue: QueuedNetworkMessage[];
  currentTick: number;
  logs: LogEntry[];
  firedTransitionIds: string[];
}

/** Transition that passed condition check and is ready to fire */
interface EnabledTransition {
  transition: TransitionData;
  guard: Guard;
  inputs: PlaceData[];       // Input places in arc priority order
  inputPlaceIds: string[];   // For tracking
  resolvedDelay: number;
}

/** Consumption plan: which tokens to remove from which places */
type ConsumptionPlan = Map<string, Set<number>>; // placeId -> token indices to consume

/** Booked execution: cloned tokens ready for activation execution */
interface BookedExecution {
  transitionId: string;
  transitionName: string;
  guard: Guard;
  bookedInputs: BookedInput[];
  inputPlaceIds: string[];
  transitionTags: string[];
}

interface BookedInput {
  placeId: string;
  placeName: string;
  type: string;
  tokens: Token[];  // Cloned tokens
  isConstant: boolean;
}

/** Scheduled transition (delay > 0) */
interface ScheduledTransition {
  transitionId: string;
  transitionName: string;
  guardId: string;
  remainingDelay: number;
  inputPlaceIds: string[];
}

const MAX_CASCADE_DEPTH = 100;

// ============================================================================
// Main Entry Point
// ============================================================================

export function executeTick(input: TickInput): TickOutput {
  const state = cloneTickState(input);
  const logs: LogEntry[] = [];
  const nextTick = state.currentTick + 1;
  const { rng, sendMessage, netId } = input;

  logMessage(logs, nextTick, 'info', 'state', '======================================================================');

  // 1. PROCESS NETWORK MESSAGES
  {
    const result = processNetworkMessages(state.places, state.networkMessageQueue, nextTick);
    state.places = result.places;
    state.networkMessageQueue = result.networkMessageQueue;
    logs.push(...result.logs);
  }

  // 2. LOG CURRENT STATE
  logPlaces(logs, nextTick, state.places, 'Places initially:');
  logMessage(logs, nextTick, 'info', 'state', '');

  // 3. MOVE SCHEDULED TRANSITIONS WITH DELAY=0 TO READY (with re-check)
  const { readyFromScheduled, remainingScheduled, logs: scheduleLogs } = processScheduledTransitions(
    state.executionList,
    state.transitions,
    state.edges,
    state.places,
    nextTick
  );
  logs.push(...scheduleLogs);

  // Track fired transitions and scheduled transitions
  const firedThisTick = new Set<string>();
  let scheduledTransitions: ScheduledTransition[] = remainingScheduled;

  // 4. MAIN EXECUTION LOOP (with cascading)
  let iteration = 0;
  let pendingReady = readyFromScheduled;

  while (iteration++ < MAX_CASCADE_DEPTH) {
    // Build set of pending ready transition IDs (to avoid double-scheduling)
    const pendingReadyIds = new Set(pendingReady.map(e => e.transition.id));

    // 4a. CHECK: Find newly enabled transitions
    const { enabled, scheduled, logs: checkLogs } = checkAllTransitions(
      state.places,
      state.transitions,
      state.edges,
      firedThisTick,
      scheduledTransitions,
      pendingReadyIds,
      nextTick
    );
    logs.push(...checkLogs);

    // Add newly scheduled transitions
    scheduledTransitions = [...scheduledTransitions, ...scheduled];

    // Combine with pending ready (from scheduled that reached delay=0)
    const allReady = [...pendingReady, ...enabled.filter(e => e.resolvedDelay === 0)];
    pendingReady = []; // Clear pending

    if (allReady.length === 0) {
      break; // No more transitions to fire
    }

    // 4b. MARK: Determine which tokens each transition will consume
    const consumptionPlan = markTokensForConsumption(allReady);

    // 4c. BOOK: Clone tokens for each transition
    const booked = bookTokensForExecution(allReady);

    // 4d. CONSUME: Remove marked tokens from places
    state.places = consumeMarkedTokens(state.places, consumptionPlan);

    // 4e. EXECUTE: Run activations for all ready transitions
    const { places: newPlaces, logs: execLogs } = executeAllTransitions(
      booked,
      state.places,
      state.edges,
      nextTick,
      netId,
      sendMessage,
      rng
    );
    state.places = newPlaces;
    logs.push(...execLogs);

    // Mark as fired
    allReady.forEach(t => firedThisTick.add(t.transition.id));
  }

  if (iteration >= MAX_CASCADE_DEPTH) {
    logMessage(logs, nextTick, 'error', 'error', 
      `Max cascade depth (${MAX_CASCADE_DEPTH}) exceeded - possible infinite loop`);
  }

  // 5. DECREMENT DELAYS
  scheduledTransitions = scheduledTransitions.map(s => ({
    ...s,
    remainingDelay: s.remainingDelay - 1,
  }));

  // 6. CLEANUP (remove delay < 0)
  scheduledTransitions = scheduledTransitions.filter(s => s.remainingDelay >= 0);

  // Convert back to ExecutionEntry format for compatibility
  const executionList: ExecutionEntry[] = scheduledTransitions.map(s => ({
    transitionId: s.transitionId,
    transitionName: s.transitionName,
    guardId: s.guardId,
    remainingDelay: s.remainingDelay,
    tempMarking: new Map(), // Empty - non-booking mode
    inputPlaceIds: s.inputPlaceIds,
  }));

  // LOG FINAL STATE
  logMessage(logs, nextTick, 'info', 'state', '======================================================================');

  return {
    places: state.places,
    transitions: state.transitions,
    edges: state.edges,
    executionList,
    networkMessageQueue: state.networkMessageQueue,
    currentTick: nextTick,
    logs,
    firedTransitionIds: Array.from(firedThisTick),
  };
}

// ============================================================================
// Phase 1: Check Transitions (Conditions Only)
// ============================================================================

function checkAllTransitions(
  places: PlaceData[],
  transitions: TransitionData[],
  edges: ArcData[],
  firedThisTick: Set<string>,
  alreadyScheduled: ScheduledTransition[],
  pendingReadyIds: Set<string>,
  tick: number
): {
  enabled: EnabledTransition[];
  scheduled: ScheduledTransition[];
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];
  const enabled: EnabledTransition[] = [];
  const scheduled: ScheduledTransition[] = [];

  // Build set of already scheduled transition IDs
  const scheduledIds = new Set(alreadyScheduled.map(s => s.transitionId));

  for (const transition of transitions) {
    // Skip if already fired this tick
    if (firedThisTick.has(transition.id)) continue;

    // Skip if already scheduled
    if (scheduledIds.has(transition.id)) continue;

    // Skip if pending ready (about to fire this iteration)
    if (pendingReadyIds.has(transition.id)) continue;

    // Check guard conditions (creates a fake empty execution list since we track separately)
    const result = checkTransition(transition, edges, places, []);

    if (result) {
      // Resolve delay
      const { delay: resolvedDelay, logs: delayLogs } = resolveDelay(transition, edges, places, tick);
      logs.push(...delayLogs);

      const inputPlaceIds = result.inputs.map(p => p.id);

      if (resolvedDelay === 0) {
        // Ready to fire immediately
        enabled.push({
          transition,
          guard: result.guard,
          inputs: result.inputs,
          inputPlaceIds,
          resolvedDelay: 0,
        });

        logMessage(logs, tick, 'info', 'transition',
          `${transition.name}: Enabled (delay=0)`);
      } else {
        // Schedule for later
        scheduled.push({
          transitionId: transition.id,
          transitionName: transition.name,
          guardId: result.guard.id,
          remainingDelay: resolvedDelay,
          inputPlaceIds,
        });

        logMessage(logs, tick, 'info', 'transition',
          `${transition.name}: Scheduled with delay=${resolvedDelay}`);
      }
    }
  }

  return { enabled, scheduled, logs };
}

// ============================================================================
// Phase 2: Mark Tokens for Consumption
// ============================================================================

/**
 * Analyze activations to determine which tokens will be consumed.
 * Only Move and ConsumeInput mark tokens for consumption.
 * Copy does NOT mark tokens (read-only).
 * Constant places are never marked.
 */
function markTokensForConsumption(
  enabled: EnabledTransition[]
): ConsumptionPlan {
  const plan: ConsumptionPlan = new Map();

  for (const { guard, inputs } of enabled) {
    for (const activation of guard.activations) {
      const consumed = getConsumedTokens(activation, inputs);

      for (const { placeId, tokenIndices, isConstant } of consumed) {
        // Skip constant places
        if (isConstant) continue;

        if (!plan.has(placeId)) {
          plan.set(placeId, new Set());
        }
        tokenIndices.forEach(idx => plan.get(placeId)!.add(idx));
      }
    }
  }

  return plan;
}

/**
 * Determine which tokens an activation consumes.
 * Returns array of { placeId, tokenIndices, isConstant }
 */
function getConsumedTokens(
  activation: Activation,
  inputs: PlaceData[]
): { placeId: string; tokenIndices: number[]; isConstant: boolean }[] {
  // Use registry-based token consumption logic
  return registryGetConsumedTokens(activation, inputs);
}

// ============================================================================
// Phase 3: Book Tokens (Clone for Execution)
// ============================================================================

function bookTokensForExecution(enabled: EnabledTransition[]): BookedExecution[] {
  return enabled.map(({ transition, guard, inputs, inputPlaceIds }) => ({
    transitionId: transition.id,
    transitionName: transition.name,
    guard,
    bookedInputs: inputs.map(place => ({
      placeId: place.id,
      placeName: place.name,
      type: place.type,
      tokens: place.tokens.map(t => cloneToken(t)),
      isConstant: place.isConstant ?? false,
    })),
    inputPlaceIds,
    transitionTags: transition.tags,
  }));
}

// ============================================================================
// Phase 4: Consume Marked Tokens
// ============================================================================

function consumeMarkedTokens(places: PlaceData[], plan: ConsumptionPlan): PlaceData[] {
  return places.map(place => {
    const indicesToRemove = plan.get(place.id);
    if (!indicesToRemove || indicesToRemove.size === 0) {
      return place; // No changes
    }

    // Remove tokens in descending order to avoid index shifting
    const sortedIndices = Array.from(indicesToRemove).sort((a, b) => b - a);
    const newTokens = [...place.tokens];

    for (const idx of sortedIndices) {
      if (idx >= 0 && idx < newTokens.length) {
        newTokens.splice(idx, 1);
      }
    }

    return {
      ...place,
      tokens: newTokens,
      count: newTokens.length,
    };
  });
}

// ============================================================================
// Phase 5: Execute Activations
// ============================================================================

function executeAllTransitions(
  booked: BookedExecution[],
  places: PlaceData[],
  edges: ArcData[],
  tick: number,
  netId: string,
  sendMessage: ((msg: any) => void) | undefined,
  rng: IRNG
): {
  places: PlaceData[];
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];
  let updatedPlaces = deepClonePlaces(places);

  for (const exec of booked) {
    const result = executeSingleTransition(exec, updatedPlaces, edges, tick, netId, sendMessage, rng);
    updatedPlaces = result.places;
    logs.push(...result.logs);
  }

  return { places: updatedPlaces, logs };
}

function executeSingleTransition(
  exec: BookedExecution,
  places: PlaceData[],
  edges: ArcData[],
  tick: number,
  netId: string,
  sendMessage: ((msg: any) => void) | undefined,
  rng: IRNG
): {
  places: PlaceData[];
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];
  let updatedPlaces = deepClonePlaces(places);

  // Resolve output places
  const outputArcs = edges
    .filter(e => e.source === exec.transitionId && e.sourceType === 'transition')
    .sort((a, b) => a.priority - b.priority);

  const outputs = outputArcs.map(arc => {
    const place = updatedPlaces.find(p => p.id === arc.target);
    if (!place) throw new Error(`Output place not found: ${arc.target}`);
    return place;
  });

  // Build inputs from booked tokens
  const inputs = exec.bookedInputs.map((bi, idx) => ({
    id: bi.placeId,
    name: `Input${idx + 1}`,
    type: bi.type,
    tokens: bi.tokens,
    count: bi.tokens.length,
  }));

  // Create snapshot for activation execution
  // Note: We've already consumed, so mutableInputs won't be used for restoration
  const snapshot = {
    mutableInputs: inputs,
    frozenInputs: inputs.map(input => ({
      ...input,
      tokens: input.tokens.map(cloneToken),
    })),
    consumptionMarker: new Set<string>(),
  };

  // Execute all activations
  const context: ExecutionContext = {
    rng,
    sendMessage,
    netId,
    transitionTags: exec.transitionTags,
  };

  for (const activation of exec.guard.activations) {
    try {
      const registration = activationRegistry[activation.type];
      if (!registration) {
        throw new Error(`Unknown activation type: ${activation.type}`);
      }

      registration.execute(activation, snapshot, outputs, context);
    } catch (err) {
      logMessage(logs, tick, 'error', 'transition',
        `${exec.transitionName}: Activation failed - ${(err as Error).message}`);
    }
  }

  logMessage(logs, tick, 'info', 'transition',
    `${exec.transitionName} fired: ${formatGuardSummary(exec.guard, exec.bookedInputs)}`);

  return { places: updatedPlaces, logs };
}

// ============================================================================
// Scheduled Transitions Processing
// ============================================================================

function processScheduledTransitions(
  executionList: ExecutionEntry[],
  transitions: TransitionData[],
  edges: ArcData[],
  places: PlaceData[],
  tick: number
): {
  readyFromScheduled: EnabledTransition[];
  remainingScheduled: ScheduledTransition[];
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];
  const ready: EnabledTransition[] = [];
  const remaining: ScheduledTransition[] = [];

  for (const entry of executionList) {
    if (entry.remainingDelay === 0) {
      // Time to fire - but first re-check the guard
      const transition = transitions.find(t => t.id === entry.transitionId);
      if (!transition) {
        logMessage(logs, tick, 'error', 'error', `Transition ${entry.transitionId} not found`);
        continue;
      }

      // Re-check conditions
      const result = checkTransition(transition, edges, places, []);

      if (result) {
        ready.push({
          transition,
          guard: result.guard,
          inputs: result.inputs,
          inputPlaceIds: result.inputs.map(p => p.id),
          resolvedDelay: 0,
        });
        logMessage(logs, tick, 'info', 'transition',
          `${transition.name}: Scheduled delay elapsed, conditions still valid`);
      } else {
        logMessage(logs, tick, 'warning', 'transition',
          `${entry.transitionName}: Scheduled delay elapsed but conditions no longer valid, cancelled`);
      }
    } else {
      // Not ready yet, keep scheduled
      remaining.push({
        transitionId: entry.transitionId,
        transitionName: entry.transitionName,
        guardId: entry.guardId,
        remainingDelay: entry.remainingDelay,
        inputPlaceIds: entry.inputPlaceIds,
      });

      logMessage(logs, tick, 'info', 'transition',
        `${entry.transitionName}: Remaining delay=${entry.remainingDelay}`);
    }
  }

  return { readyFromScheduled: ready, remainingScheduled: remaining, logs };
}

// ============================================================================
// Network Message Processing
// ============================================================================

function processNetworkMessages(
  places: PlaceData[],
  queue: QueuedNetworkMessage[],
  tick: number
): {
  places: PlaceData[];
  networkMessageQueue: QueuedNetworkMessage[];
  logs: LogEntry[];
} {
  const logs: LogEntry[] = [];

  if (queue.length === 0) {
    return { places, networkMessageQueue: queue, logs };
  }

  let updatedPlaces = deepClonePlaces(places);

  for (const msg of queue) {
    const targetPlace = updatedPlaces.find(p => p.name === msg.targetPlace);

    if (!targetPlace) {
      logMessage(logs, tick, 'error', 'network', `Target place "${msg.targetPlace}" not found`);
      continue;
    }

    if (targetPlace.type !== msg.dataType) {
      logMessage(logs, tick, 'error', 'network',
        `Type mismatch: ${msg.targetPlace} expects ${targetPlace.type}, got ${msg.dataType}`);
      continue;
    }

    const token: Token = { type: msg.dataType as any, value: msg.data };
    targetPlace.tokens.push(token);

    // FIFO overflow handling
    if (targetPlace.capacity !== undefined && targetPlace.tokens.length > targetPlace.capacity) {
      const overflow = targetPlace.tokens.length - targetPlace.capacity;
      targetPlace.tokens.splice(0, overflow);
    }

    targetPlace.count = targetPlace.tokens.length;
    const valuePreview = formatTokenValue(msg.dataType as Token['type'], msg.data);
    logMessage(
      logs,
      tick,
      'info',
      'network',
      `${msg.targetPlace} received ${valuePreview} from ${msg.sourceNet}`,
      {
        sourceNet: msg.sourceNet,
        targetNet: msg.targetNet,
        targetPlace: msg.targetPlace,
        dataType: msg.dataType,
        data: msg.data,
      }
    );
  }

  return { places: updatedPlaces, networkMessageQueue: [], logs };
}

// ============================================================================
// Delay Resolution
// ============================================================================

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

  // Find Input1 for external delay
  const input1Arc = edges
    .filter(e => e.target === transition.id && e.targetType === 'transition')
    .sort((a, b) => a.priority - b.priority)[0];

  if (!input1Arc) {
    logMessage(logs, tick, 'error', 'transition',
      `${transition.name}: External delay enabled but no Input1 found. Using delay=0.`);
    return { delay: 0, logs };
  }

  const input1Place = places.find(p => p.id === input1Arc.source);
  if (!input1Place || input1Place.tokens.length === 0) {
    logMessage(logs, tick, 'error', 'transition',
      `${transition.name}: Input1 has no token. Using delay=0.`);
    return { delay: 0, logs };
  }

  const token = input1Place.tokens[0];
  if (token.type !== 'integer' && token.type !== 'float') {
    logMessage(logs, tick, 'error', 'transition',
      `${transition.name}: Input1[0] is not numeric (type: ${token.type}). Using delay=0.`);
    return { delay: 0, logs };
  }

  let delay = token.value as number;
  if (delay < 0) {
    logMessage(logs, tick, 'warning', 'transition',
      `${transition.name}: Input1[0] has negative delay (${delay}). Clamped to 0.`);
    delay = 0;
  }

  return { delay, logs };
}

// ============================================================================
// Utility Functions
// ============================================================================

function cloneTickState(input: TickInput): TickInput {
  return {
    ...input,
    places: deepClonePlaces(input.places),
    transitions: input.transitions.map(t => ({ ...t, guards: [...t.guards] })),
    edges: input.edges.map(e => ({ ...e })),
    executionList: input.executionList.map(e => ({
      ...e,
      tempMarking: new Map(e.tempMarking),
      inputPlaceIds: [...e.inputPlaceIds],
    })),
    networkMessageQueue: input.networkMessageQueue.map(m => ({ ...m })),
  };
}

function deepClonePlaces(places: PlaceData[]): PlaceData[] {
  return places.map(place => ({
    ...place,
    tokens: place.tokens.map(t => JSON.parse(JSON.stringify(t))),
    initialTokens: place.initialTokens.map(t => JSON.parse(JSON.stringify(t))),
  }));
}

function logMessage(
  logs: LogEntry[],
  tick: number,
  level: LogEntry['level'],
  category: LogEntry['category'],
  message: string,
  details?: any
): void {
  logs.push({ tick, timestamp: Date.now(), level, category, message, details });

  const prefix = `[Tick ${tick}]`;
  if (level === 'error') console.error(prefix, message, details);
  else if (level === 'warning') console.warn(prefix, message, details);
}

function logPlaces(logs: LogEntry[], tick: number, places: PlaceData[], label: string): void {
  const formatted = places.map(p => 
    `${p.name}(${p.type})[${p.tokens.map(t => formatTokenValue(t.type, t.value)).join(', ')}]`
  );

  logMessage(logs, tick, 'info', 'state', label);
  for (let i = 0; i < formatted.length; i += 3) {
    logMessage(logs, tick, 'info', 'state', '  ' + formatted.slice(i, i + 3).join(', '));
  }
}

function formatGuardSummary(
  guard: Guard,
  inputs: BookedInput[] = [],
  inputNames?: string[]
): string {
  const condition = guard.condition?.text || 'true';
  const activations = guard.activations.map(a => formatActivationSummary(a, inputs, inputNames)).join(', ');
  return `${condition} => ${activations}`;
}

function formatActivationSummary(
  activation: Activation,
  inputs: BookedInput[],
  inputNames?: string[]
): string {
  switch (activation.type) {
    case 'Move':
      return `Move(${formatInputRefLabel(activation.input, inputs, inputNames)})`;
    case 'Copy':
      return `Copy(${formatInputRefLabel(activation.input, inputs, inputNames)})`;
    case 'ConsumeInput':
      return `ConsumeInput(${formatInputRefLabel(activation.input, inputs, inputNames)})`;
    case 'SendOverNetwork':
      return `SendOverNetwork(${formatInputRefLabel(activation.input, inputs, inputNames)}) to ${activation.targetNet}/${activation.targetPlace}`;
    case 'Add':
    case 'Sub':
    case 'Multiply': {
      const refs = activation.inputs.map(ref => formatInputRefLabel(ref, inputs, inputNames)).join(', ');
      return `${activation.type}(${refs})`;
    }
    case 'SetCarTargets': {
      const carRef = formatInputRefLabel(activation.carInput, inputs, inputNames);
      const stringRef = formatInputRefLabel(activation.stringInput, inputs, inputNames);
      return `SetCarTargets(${carRef}, ${stringRef})`;
    }
    case 'Clear':
      return 'Clear';
    default:
      return activation.type;
  }
}

function formatInputRefLabel(ref: InputReference, inputs: BookedInput[], inputNames?: string[]): string {
  const idx = ref.number - 1;
  const placeName = inputNames?.[idx] || inputs[idx]?.placeName || `Input${ref.number}`;
  const tokenSuffix = ref.tokenIndex !== undefined ? `[${ref.tokenIndex}]` : '[all]';
  return `${placeName}${tokenSuffix}`;
}

function formatTokenValue(type: Token['type'], value: any): string {
  if (type === 'car' && value) {
    const car = value as any;
    const types: string[] = [];
    if (car.isBus) types.push('Bus');
    if (car.isTaxi) types.push('Taxi');
    if (car.isPriority) types.push('Priority');
    const targets = Array.isArray(car.targets) ? car.targets.join(',') : '';
    return `Car(${car.model ?? 'unknown'}, ${types.join('|') || 'Regular'} -> [${targets}])`;
  }

  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch (_err) {
      return String(value);
    }
  }

  return String(value);
}

// ============================================================================
// Net Structure Dump (for logging)
// ============================================================================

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

  lines.push('========== NET STRUCTURE ==========');

  // Places section
  lines.push('PLACES:');
  places.forEach(place => {
    const initialTokens = place.initialTokens.length === 0
      ? '[]'
      : `[${place.initialTokens.map(t => formatTokenValue(t.type as Token['type'], t.value)).join(', ')}]`;
    lines.push(`  ${place.name}(${place.type})${initialTokens}`);
  });

  lines.push('');

  // Transitions section
  lines.push('TRANSITIONS:');
  transitions.forEach(transition => {
    const tagsStr = transition.tags.length > 0 ? `[${transition.tags.join(', ')}]` : '';
    
    const inputNames = buildInputNamesForTransition(transition, edges, places);

    if (transition.guards.length === 1) {
      const guard = transition.guards[0];
      lines.push(`  ${transition.name}${tagsStr} : ${formatGuardSummary(guard, [], inputNames)}`);
    } else {
      lines.push(`  ${transition.name}${tagsStr}`);
      transition.guards.forEach(guard => {
        lines.push(`    • ${formatGuardSummary(guard, [], inputNames)}`);
      });
    }
  });
  lines.push('===================================');

  return lines;
}

function buildInputNamesForTransition(
  transition: TransitionData,
  edges: ArcData[] = [],
  places: PlaceData[] = []
): string[] {
  const incoming = edges
    .filter(e => e.target === transition.id && e.targetType === 'transition')
    .sort((a, b) => a.priority - b.priority);

  return incoming.map((arc, idx) => {
    const place = places.find(p => p.id === arc.source);
    return place?.name ?? `Input${idx + 1}`;
  });
}
