/**
 * Activation Utility Functions
 *
 * Centralized utilities that delegate to the activation registry.
 * These functions eliminate duplication across validators, formatters, and execution logic.
 */

import type { PlaceData } from '../types';
import type {
  Activation,
  ActivationType,
  InputReference,
  InputPlaceInfo,
  OutputPlaceInfo,
  ValidationError,
  TokenConsumptionInfo,
} from './types';
import { activationRegistry } from './registry';

// ============================================================================
// Display Formatting
// ============================================================================

/**
 * Format activation for display using registry metadata
 * Replaces duplicate formatActivation() functions in ActivationsList.tsx and GuardsList.tsx
 */
export function formatActivation(
  activation: Activation,
  inputPlaces: InputPlaceInfo[],
  outputPlaces?: OutputPlaceInfo[]
): string {
  const reg = activationRegistry[activation.type];
  if (!reg) {
    return 'Unknown activation';
  }
  return reg.formatDisplay(activation, inputPlaces, outputPlaces);
}

// ============================================================================
// Validation
// ============================================================================

/**
 * Validate activation using registry metadata
 * Replaces validation switches in guardValidation.ts and conditionTopologyValidator.ts
 */
export function validateActivation(
  activation: Activation,
  inputCount: number,
  outputCount: number,
  inputPlaces: InputPlaceInfo[]
): ValidationError[] {
  const reg = activationRegistry[activation.type];
  if (!reg) {
    return [{ message: `Unknown activation type: ${activation.type}` }];
  }
  return reg.validate(activation, inputCount, outputCount, inputPlaces);
}

// ============================================================================
// Token Consumption Queries
// ============================================================================

/**
 * Get consumed input numbers (for guards.ts compatibility)
 * Replaces switch statement in models/guards.ts getConsumedInputs()
 */
export function getConsumedInputNumbers(activation: Activation): number[] {
  const reg = activationRegistry[activation.type];
  if (!reg || !reg.consumesInput) {
    return [];
  }
  return reg.getConsumedInputNumbers(activation);
}

/**
 * Get consumed tokens with indices (for executeTick.ts compatibility)
 * Replaces switch statement in engine/executeTick.ts getConsumedTokens()
 */
export function getConsumedTokens(
  activation: Activation,
  inputs: PlaceData[]
): TokenConsumptionInfo[] {
  const reg = activationRegistry[activation.type];
  if (!reg || !reg.consumesInput) {
    return [];
  }
  return reg.getConsumedTokens(activation, inputs);
}

// ============================================================================
// Activation Construction
// ============================================================================

/**
 * Construct activation from form data
 * Replaces switches in ActivationBuilder.tsx handleSave() and handleSaveAsCopy()
 */
export function constructActivation(
  type: ActivationType,
  id: string,
  formData: Record<string, any>
): Activation {
  const reg = activationRegistry[type];
  if (!reg) {
    throw new Error(`Unknown activation type: ${type}`);
  }
  return reg.constructActivation(id, formData);
}

// ============================================================================
// Helper Functions (extracted from executeTick.ts for reuse)
// ============================================================================

/**
 * Resolve which token indices are referenced by an InputReference
 * Extracted from executeTick.ts for reuse in registry metadata
 *
 * @param ref - Input reference (with optional token index)
 * @param place - Place data with tokens
 * @param count - Optional count parameter (for Move activation)
 * @returns Array of token indices
 */
export function resolveTokenIndices(
  ref: InputReference,
  place: PlaceData,
  count?: number
): number[] {
  if (ref.tokenIndex !== undefined) {
    // Specific token: Input1[0]
    return [ref.tokenIndex];
  } else if (count !== undefined) {
    // First N tokens
    return Array.from({ length: Math.min(count, place.tokens.length) }, (_, i) => i);
  } else {
    // All tokens
    return Array.from({ length: place.tokens.length }, (_, i) => i);
  }
}

/**
 * Get input place name for display purposes
 * Helper for formatDisplay functions
 */
export function getInputPlaceName(
  inputNumber: number,
  inputPlaces: InputPlaceInfo[]
): string {
  const info = inputPlaces.find((p) => p.number === inputNumber);
  return info ? info.placeName : `Input${inputNumber}`;
}

/**
 * Get output place name for display purposes
 * Helper for formatDisplay functions
 */
export function getOutputPlaceName(
  outputNumber: number,
  outputPlaces?: OutputPlaceInfo[]
): string {
  if (!outputPlaces) {
    return `Output${outputNumber}`;
  }
  const info = outputPlaces.find((p) => p.number === outputNumber);
  return info ? info.placeName : `Output${outputNumber}`;
}

/**
 * Format input reference for display
 * Helper for formatDisplay functions
 */
export function formatInputRef(
  ref: InputReference,
  inputPlaces: InputPlaceInfo[]
): string {
  const placeName = getInputPlaceName(ref.number, inputPlaces);
  const idx = ref.tokenIndex !== undefined ? `[${ref.tokenIndex}]` : '';
  return `${placeName}${idx}`;
}

/**
 * Format output selection for display
 * Helper for formatDisplay functions
 */
export function formatOutputs(outputs?: number[], outputPlaces?: OutputPlaceInfo[]): string {
  if (!outputs || outputs.length === 0) {
    return 'All outputs';
  }
  return outputs
    .map((num) => getOutputPlaceName(num, outputPlaces))
    .join(', ');
}
