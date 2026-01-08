/**
 * Activation System Types
 *
 * Core type definitions for the activation registry system.
 * All activation-related types are defined here and exported.
 */

import type { Token } from '../types';
import type { NetworkMessage } from '../hooks/useBroadcastChannel';

// ============================================================================
// Execution Context
// ============================================================================

/**
 * Execution context provides dependencies for activation execution
 */
export interface ExecutionContext {
  sendMessage?: (message: Omit<NetworkMessage, 'sourceNet' | 'timestamp'>) => void;
  netId?: string; // Current network ID (used as sourceNet)
  matchedCarTarget?: string; // Car target matched by hasCarForMe (for target consumption)
  transitionTags?: string[]; // Tags of the firing transition (for car routing)
}

/**
 * Consumption marker: tracks which tokens should be removed after all activations complete
 * Key format: "inputNumber-tokenIndex" (e.g., "1-0" for Input1[0])
 */
export type ConsumptionMarker = Set<string>;

/**
 * Input snapshot: frozen copy of input state for consistent reading
 */
export interface InputSnapshot {
  /** Original mutable inputs (for restoring unconsumed tokens) */
  mutableInputs: any[];
  /** Frozen snapshot for reading (deep cloned) */
  frozenInputs: any[];
  /** Consumption markers (accumulated across activations) */
  consumptionMarker: ConsumptionMarker;
}

// ============================================================================
// Input Reference
// ============================================================================

/**
 * Reference to an input place
 * Uses 1-based numbering matching arc priorities
 */
export interface InputReference {
  type: 'input';
  number: number; // 1-based: Input1 = 1, Input2 = 2
  tokenIndex?: number; // Optional: [0], [1], etc. (undefined = all tokens)
}

// ============================================================================
// Activation Type Definitions
// ============================================================================

/**
 * Base interface for all activation types
 */
export interface BaseActivation {
  id: string;
  type: string;
}

/**
 * Move Activation: Move tokens from input to outputs
 */
export interface MoveActivation extends BaseActivation {
  type: 'Move';
  input: InputReference;
  count?: number; // Optional: move only N tokens (undefined = move all)
  outputs?: number[]; // Optional: 1-based output numbers (undefined = all outputs)
}

/**
 * Copy Activation: Copy tokens to outputs without consuming input
 */
export interface CopyActivation extends BaseActivation {
  type: 'Copy';
  input: InputReference;
  outputs?: number[]; // Optional: 1-based output numbers (undefined = all outputs)
}

/**
 * Clear Activation: Remove all tokens from all outputs
 */
export interface ClearActivation extends BaseActivation {
  type: 'Clear';
}

/**
 * Arithmetic Activation: Add, Sub, or Multiply operations
 */
export interface ArithmeticActivation extends BaseActivation {
  type: 'Add' | 'Sub' | 'Multiply';
  inputs: InputReference[]; // Must have 2+ inputs
  outputs?: number[]; // Optional: 1-based output numbers (undefined = first output only)
}

/**
 * SendOverNetwork Activation: Send tokens to another Petri net
 */
export interface SendOverNetworkActivation extends BaseActivation {
  type: 'SendOverNetwork';
  input: InputReference;
  targetNet: string;
  targetPlace: string;
  serverUrl?: string; // For future network mode
}

/**
 * ConsumeInput Activation: Remove tokens without producing output
 */
export interface ConsumeInputActivation extends BaseActivation {
  type: 'ConsumeInput';
  input: InputReference;
}

/**
 * SetCarTargets Activation: Takes car token and string token, updates car's targets
 */
export interface SetCarTargetsActivation extends BaseActivation {
  type: 'SetCarTargets';
  carInput: InputReference; // Car place (preferably taxi, but any car works)
  stringInput: InputReference; // String place with comma-separated targets
  outputs?: number[]; // Optional: 1-based output numbers (undefined = all outputs)
}

/**
 * Union of all activation types
 */
export type Activation =
  | MoveActivation
  | CopyActivation
  | ClearActivation
  | ArithmeticActivation
  | SendOverNetworkActivation
  | ConsumeInputActivation
  | SetCarTargetsActivation;

/**
 * All activation type strings
 */
export type ActivationType = Activation['type'];

// ============================================================================
// Executor Function Type
// ============================================================================

/**
 * Function signature for activation executors
 * Uses generic Activation type for registry compatibility
 */
export type ExecutorFn = (
  activation: Activation,
  snapshot: InputSnapshot,
  outputs: any[],
  context?: ExecutionContext
) => void;

// ============================================================================
// Registry Types
// ============================================================================

/**
 * Field definition for UI generation
 */
export type FieldDefinition =
  | { name: 'input'; type: 'inputRef'; required: boolean; showTokenIndex: boolean }
  | { name: 'inputs'; type: 'inputRefList'; minCount: number }
  | { name: 'carInput'; type: 'inputRef'; required: boolean; showTokenIndex: boolean; placeTypeFilter: 'car' }
  | { name: 'stringInput'; type: 'inputRef'; required: boolean; showTokenIndex: boolean; placeTypeFilter: 'string' }
  | { name: 'outputs'; type: 'outputList' }
  | { name: 'count'; type: 'number'; label: string; required: boolean }
  | { name: 'targetNet'; type: 'string'; label: string; placeholder: string; required: boolean }
  | { name: 'targetPlace'; type: 'string'; label: string; placeholder: string; required: boolean };

/**
 * Category for grouping activations in UI
 */
export type ActivationCategory = 'transfer' | 'arithmetic' | 'network' | 'special';

/**
 * Registration entry for a single activation type
 */
export interface ActivationRegistration {
  /** Display name in UI */
  label: string;
  /** Category for grouping */
  category: ActivationCategory;
  /** Whether this activation consumes its input(s) */
  consumesInput: boolean;
  /** Field definitions for UI builder */
  fields: FieldDefinition[];
  /** The executor function */
  execute: ExecutorFn;
  /** Optional: restrict to places with these types */
  requiresNumericInputs?: boolean;
  /** Optional: info message shown in UI */
  infoMessage?: string;
}

/**
 * The full registry type
 */
export type ActivationRegistry = {
  [K in ActivationType]: ActivationRegistration;
};

// ============================================================================
// Helper Utilities
// ============================================================================

/**
 * Deep clone a token
 */
export function cloneToken(token: Token): Token {
  return JSON.parse(JSON.stringify(token));
}

/**
 * Mark a token for consumption
 */
export function markForConsumption(
  snapshot: InputSnapshot,
  inputNumber: number,
  tokenIndex: number
): void {
  const key = `${inputNumber}-${tokenIndex}`;
  snapshot.consumptionMarker.add(key);
}

/**
 * Mark all tokens in an input for consumption
 */
export function markAllForConsumption(
  snapshot: InputSnapshot,
  inputNumber: number,
  tokenCount: number
): void {
  for (let i = 0; i < tokenCount; i++) {
    markForConsumption(snapshot, inputNumber, i);
  }
}

/**
 * Get target outputs based on activation's output selection
 */
export function getTargetOutputs(outputs: any[], outputSelection?: number[]): any[] {
  if (!outputSelection || outputSelection.length === 0) {
    return outputs;
  }
  return outputSelection
    .map((num) => outputs[num - 1])
    .filter((output) => output !== undefined);
}

/**
 * Validate input reference and return the input place from snapshot
 */
export function getInputPlace(
  snapshot: InputSnapshot,
  inputNumber: number,
  _activationType?: string
): any {
  const inputIndex = inputNumber - 1;
  const frozenInputs = snapshot.frozenInputs;

  if (inputIndex < 0 || inputIndex >= frozenInputs.length) {
    throw new Error(
      `Invalid input reference: Input${inputNumber} (have ${frozenInputs.length} inputs)`
    );
  }

  return frozenInputs[inputIndex];
}

/**
 * Get tokens to process from an input place based on InputReference
 */
export function getTokensFromInput(
  inputPlace: any,
  inputRef: InputReference,
  _operationName?: string
): { tokens: Token[]; indices: number[] } {
  if (inputRef.tokenIndex !== undefined) {
    const tokenIndex = inputRef.tokenIndex;
    if (tokenIndex < 0 || tokenIndex >= inputPlace.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    return {
      tokens: [inputPlace.tokens[tokenIndex]],
      indices: [tokenIndex],
    };
  }
  return {
    tokens: inputPlace.tokens,
    indices: Array.from({ length: inputPlace.tokens.length }, (_, i) => i),
  };
}

/**
 * Add tokens to output with FIFO overflow handling
 */
export function addTokensToOutput(output: any, tokens: Token[]): void {
  const clonedTokens = tokens.map(cloneToken);
  output.tokens.push(...clonedTokens);

  // FIFO overflow: If capacity exceeded, remove oldest tokens first
  if (output.capacity !== undefined && output.tokens.length > output.capacity) {
    const overflow = output.tokens.length - output.capacity;
    output.tokens.splice(0, overflow);
  }

  output.count = output.tokens.length;
}
