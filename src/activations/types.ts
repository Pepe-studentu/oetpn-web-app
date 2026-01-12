/**
 * Activation System Types
 *
 * Core type definitions for the activation registry system.
 * All activation-related types are defined here and exported.
 */

import type { Token, PlaceData } from '../types';
import type { IRNG } from '../utils/rng';
import { randomizeToken } from '../engine/randomizer';

/**
 * Network message format for inter-net communication
 * (Simplified version for sendMessage interface)
 */
interface NetworkMessagePayload {
  targetNet: string;
  targetPlace: string;
  dataType: 'integer' | 'float' | 'string' | 'boolean' | 'car' | 'fuzzy';
  data: any;
}

// ============================================================================
// Execution Context
// ============================================================================

/**
 * Execution context provides dependencies for activation execution
 */
export interface ExecutionContext {
  rng: IRNG; // Random number generator (seeded or unseeded)
  sendMessage?: (message: NetworkMessagePayload) => void;
  netId?: string; // Current network ID (used as sourceNet)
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
 * Input place information for validation and display
 */
export interface InputPlaceInfo {
  number: number; // 1-based input number (Input1, Input2, etc.)
  placeId: string;
  placeName: string;
  placeType: PlaceData['type'];
}

/**
 * Output place information for validation and display
 */
export interface OutputPlaceInfo {
  number: number; // 1-based output number (Output1, Output2, etc.)
  placeId: string;
  placeName: string;
  placeType: PlaceData['type'];
}

/**
 * Validation error returned by activation validators
 */
export interface ValidationError {
  message: string;
  position?: number; // Character position in text (if available)
}

/**
 * Token consumption information for booking system
 */
export interface TokenConsumptionInfo {
  placeId: string;
  tokenIndices: number[];
  isConstant: boolean;
}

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

  // ========== NEW METADATA FIELDS (for centralized logic) ==========

  /**
   * Format activation for display in UI (replaces scattered formatActivation functions)
   * @param activation - The activation to format
   * @param inputPlaces - Information about input places
   * @param outputPlaces - Information about output places
   * @returns Human-readable string representation
   */
  formatDisplay: (
    activation: Activation,
    inputPlaces: InputPlaceInfo[],
    outputPlaces?: OutputPlaceInfo[]
  ) => string;

  /**
   * Validate activation structure and topology (replaces validation switches)
   * @param activation - The activation to validate
   * @param inputCount - Number of inputs available
   * @param outputCount - Number of outputs available
   * @param inputPlaces - Information about input places
   * @returns Array of validation errors (empty if valid)
   */
  validate: (
    activation: Activation,
    inputCount: number,
    outputCount: number,
    inputPlaces: InputPlaceInfo[]
  ) => ValidationError[];

  /**
   * Get consumed input numbers for guards.ts compatibility
   * @param activation - The activation
   * @returns Array of 1-based input numbers that are consumed
   */
  getConsumedInputNumbers: (activation: Activation) => number[];

  /**
   * Get consumed token details for executeTick.ts compatibility
   * @param activation - The activation
   * @param inputs - Input places with their tokens
   * @returns Array of token consumption info with indices
   */
  getConsumedTokens: (
    activation: Activation,
    inputs: PlaceData[]
  ) => TokenConsumptionInfo[];

  /**
   * Construct activation object from form data (replaces ActivationBuilder switches)
   * @param id - Unique activation ID
   * @param formData - Form data from ActivationBuilder
   * @returns Constructed activation object
   */
  constructActivation: (id: string, formData: Record<string, any>) => Activation;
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
 * Add tokens to output with FIFO overflow handling and optional randomization
 * @param output - Target place to add tokens to
 * @param tokens - Tokens to add
 * @param rng - Optional RNG for randomization (if place is random)
 */
export function addTokensToOutput(output: any, tokens: Token[], rng?: IRNG): void {
  // Clone tokens first
  let processedTokens = tokens.map(cloneToken);

  // Randomize if place is random and RNG provided
  if (rng && output.isRandom && output.randomizerConfig) {
    processedTokens = processedTokens.map(token =>
      randomizeToken(token, output.randomizerConfig!, rng)
    );
  }

  // Add processed tokens to output
  output.tokens.push(...processedTokens);

  // FIFO overflow: If capacity exceeded, remove oldest tokens first
  if (output.capacity !== undefined && output.tokens.length > output.capacity) {
    const overflow = output.tokens.length - output.capacity;
    output.tokens.splice(0, overflow);
  }

  output.count = output.tokens.length;
}
