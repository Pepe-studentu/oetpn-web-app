/**
 * Execution Engine Types
 *
 * Defines all types related to Petri net simulation state and execution.
 * These types are separate from the visual editor types (types.ts) and focus
 * exclusively on runtime execution semantics.
 */

import type { Token } from '../types';

/**
 * Execution entry representing a scheduled transition
 *
 * When a transition's guard matches, tokens are booked and the transition
 * is added to the ExecutionList with its delay. The TempMarking stores
 * the booked tokens organized by arc priority number.
 */
export interface ExecutionEntry {
  transitionId: string;           // Unique transition ID
  transitionName: string;          // For logging
  guardId: string;                 // Which guard matched (for activation lookup)
  remainingDelay: number;          // Ticks until execution (0 = ready to fire)
  tempMarking: TempMarking;        // Booked tokens from input places
  inputPlaceIds: string[];         // IDs of input places, sorted by arc priority (for token restoration)
  matchedCarTarget?: string;       // Car target matched by hasCarForMe (for consumption during Move)
}

/**
 * TempMarking: Maps arc priority numbers to booked token arrays
 *
 * Structure:
 * - Key: Arc priority (1, 2, 3, ...)
 * - Value: Cloned tokens from that input place
 *
 * Example:
 * {
 *   1 => [Token{type: 'float', value: 25.5}],
 *   2 => [Token{type: 'float', value: 22.0}]
 * }
 *
 * This represents Input1 and Input2 for activation execution.
 */
export type TempMarking = Map<number, Token[]>;

/**
 * Log entry for execution events
 *
 * Structured logging format that can be filtered and analyzed.
 * Each log entry belongs to a specific tick and has a category/level.
 */
export interface LogEntry {
  tick: number;                    // Which tick this occurred in
  timestamp: number;               // Actual wall-clock time (Date.now())
  level: 'info' | 'warning' | 'error';
  category: 'state' | 'transition' | 'network' | 'error';
  message: string;                 // Human-readable message
  details?: any;                   // Optional additional data
}

/**
 * Network message queue entry
 *
 * Incoming network messages are queued and processed at the START of each tick
 * (DOMAIN_LOGIC.md line 298-305).
 */
export interface QueuedNetworkMessage {
  sourceNet: string;               // Source network ID
  targetNet: string;               // Target network ID (should match current net)
  targetPlace: string;             // Place name to receive tokens
  dataType: string;                // Token type ('integer', 'float', 'car', etc.)
  data: any;                       // Token value
  timestamp: number;               // When message was sent
}

/**
 * Overall simulation state
 *
 * This is the central state object managed by the simulator.
 * React components receive updates via callbacks.
 */
export interface SimulationState {
  mode: 'stopped' | 'running' | 'paused';
  currentTick: number;             // Current tick counter (starts at 0)
  executionList: ExecutionEntry[]; // Transitions scheduled for execution
  networkMessageQueue: QueuedNetworkMessage[];
  logs: LogEntry[];                // Execution log entries
  tickDuration: number;            // Milliseconds per tick (default: 1000)
}

/**
 * Prediction state for visual cues
 *
 * Stores the prediction of what will happen in the next tick,
 * along with the fingerprint of the state when the prediction was made.
 */
export interface PredictionState {
  /** Transition IDs that will fire immediately in the next tick */
  fireableNow: string[];
  /** Transition IDs that are scheduled but waiting (remainingDelay > 0) */
  scheduledDelayed: string[];
  /** Arc IDs connected to fireable transitions */
  fireableArcs: string[];
  /** Arc IDs connected to scheduled transitions */
  scheduledArcs: string[];
  /** Fingerprint of the state when this prediction was computed */
  fingerprint: import('../utils/fingerprint').SemanticFingerprint;
}

/**
 * Initial simulation state (factory function)
 */
export function createInitialSimulationState(): SimulationState {
  return {
    mode: 'stopped',
    currentTick: 0,
    executionList: [],
    networkMessageQueue: [],
    logs: [],
    tickDuration: 1000,
  };
}
