/**
 * SharedWorker Message Types
 * 
 * Defines all messages exchanged between the main thread (UI) and the SharedWorker.
 * The worker manages simulation state for all connected nets, ensuring they run
 * independently even when browser tabs are in background.
 */

import type { PlaceData, TransitionData, ArcData } from '../types';
import type { LogEntry, SimulationState } from '../engine/types';
import type { PredictionState } from '../engine/types';

// ============================================================================
// Messages FROM UI TO Worker
// ============================================================================

/** Register a new net with the worker */
export interface RegisterNetMessage {
  type: 'register';
  netId: string;
  places: PlaceData[];
  transitions: TransitionData[];
  edges: ArcData[];
  rngSeed?: number;
}

/** Unregister a net (tab closing) */
export interface UnregisterNetMessage {
  type: 'unregister';
  netId: string;
}

/** Update net structure (nodes/edges changed in editor) */
export interface UpdateNetStructureMessage {
  type: 'updateStructure';
  netId: string;
  places: PlaceData[];
  transitions: TransitionData[];
  edges: ArcData[];
}

/** Start auto-play for a net */
export interface PlayMessage {
  type: 'play';
  netId: string;
}

/** Stop auto-play for a net */
export interface StopMessage {
  type: 'stop';
  netId: string;
}

/** Execute a single step */
export interface StepMessage {
  type: 'step';
  netId: string;
}

/** Reset net to initial state */
export interface ResetMessage {
  type: 'reset';
  netId: string;
}

/** Set tick duration for a net */
export interface SetTickDurationMessage {
  type: 'setTickDuration';
  netId: string;
  duration: number;
}

/** Request current state (for initial sync) */
export interface GetStateMessage {
  type: 'getState';
  netId: string;
}

/** Update RNG seed */
export interface SetRngSeedMessage {
  type: 'setRngSeed';
  netId: string;
  seed: number;
}

export type WorkerInboundMessage =
  | RegisterNetMessage
  | UnregisterNetMessage
  | UpdateNetStructureMessage
  | PlayMessage
  | StopMessage
  | StepMessage
  | ResetMessage
  | SetTickDurationMessage
  | GetStateMessage
  | SetRngSeedMessage;

// ============================================================================
// Messages FROM Worker TO UI
// ============================================================================

/** State update after a tick or other state change */
export interface StateUpdateMessage {
  type: 'stateUpdate';
  netId: string;
  places: PlaceData[];
  simulationState: SimulationState;
  prediction: PredictionState | null;
  firedTransitionIds: string[];
  /** True if places actually changed (tokens modified), false if just a status update */
  placesChanged: boolean;
}

/** Acknowledgment of registration */
export interface RegisteredMessage {
  type: 'registered';
  netId: string;
}

/** Error message */
export interface ErrorMessage {
  type: 'error';
  netId?: string;
  message: string;
  details?: any;
}

/** Log entries from worker */
export interface LogsMessage {
  type: 'logs';
  netId: string;
  logs: LogEntry[];
}

export type WorkerOutboundMessage =
  | StateUpdateMessage
  | RegisteredMessage
  | ErrorMessage
  | LogsMessage;

// ============================================================================
// Internal Worker State
// ============================================================================

/** State for a single net managed by the worker */
export interface WorkerNetState {
  netId: string;
  port: MessagePort;
  
  // Net structure
  places: PlaceData[];
  transitions: TransitionData[];
  edges: ArcData[];
  
  // Simulation state
  simulationState: SimulationState;
  
  // Timer for auto-play
  intervalId: number | null;
  
  // RNG state (we use a simple seed-based approach)
  rngSeed: number;
  rngState: number;
}
