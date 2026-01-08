/**
 * Activation Registry
 *
 * Central registry of all activation types with their metadata and executors.
 * This is the single source of truth for activation definitions.
 */

import type { ActivationRegistry } from './types';
import {
  executeMove,
  executeCopy,
  executeConsumeInput,
  executeAdd,
  executeSub,
  executeMultiply,
  executeClear,
  executeSendOverNetwork,
  executeSetCarTargets,
} from './executors';

/**
 * The activation registry
 *
 * To add a new activation:
 * 1. Add its type to types.ts (interface + union)
 * 2. Create executor function in executors/
 * 3. Add entry here
 */
export const activationRegistry: ActivationRegistry = {
  Move: {
    label: 'Move',
    category: 'transfer',
    consumesInput: true,
    fields: [
      { name: 'input', type: 'inputRef', required: true, showTokenIndex: true },
      { name: 'outputs', type: 'outputList' },
      { name: 'count', type: 'number', label: 'Count (optional)', required: false },
    ],
    execute: executeMove,
    infoMessage: 'Moves tokens from input to selected outputs (or all outputs if none specified)',
  },

  Copy: {
    label: 'Copy',
    category: 'transfer',
    consumesInput: false,
    fields: [
      { name: 'input', type: 'inputRef', required: true, showTokenIndex: true },
      { name: 'outputs', type: 'outputList' },
    ],
    execute: executeCopy,
    infoMessage: 'Copies tokens to outputs without consuming from input',
  },

  ConsumeInput: {
    label: 'ConsumeInput',
    category: 'transfer',
    consumesInput: true,
    fields: [
      { name: 'input', type: 'inputRef', required: true, showTokenIndex: false },
    ],
    execute: executeConsumeInput,
    infoMessage: 'Consumes tokens from input without producing output',
  },

  Clear: {
    label: 'Clear',
    category: 'special',
    consumesInput: false,
    fields: [],
    execute: executeClear,
    infoMessage: 'Clears all tokens from all output places',
  },

  Add: {
    label: 'Add',
    category: 'arithmetic',
    consumesInput: true,
    requiresNumericInputs: true,
    fields: [
      { name: 'inputs', type: 'inputRefList', minCount: 2 },
      { name: 'outputs', type: 'outputList' },
    ],
    execute: executeAdd,
    infoMessage: 'Adds numeric values and outputs to selected outputs (or first output if none specified)',
  },

  Sub: {
    label: 'Sub',
    category: 'arithmetic',
    consumesInput: true,
    requiresNumericInputs: true,
    fields: [
      { name: 'inputs', type: 'inputRefList', minCount: 2 },
      { name: 'outputs', type: 'outputList' },
    ],
    execute: executeSub,
    infoMessage: 'Subtracts values (first - rest) and outputs to selected outputs (or first output if none specified)',
  },

  Multiply: {
    label: 'Multiply',
    category: 'arithmetic',
    consumesInput: true,
    requiresNumericInputs: true,
    fields: [
      { name: 'inputs', type: 'inputRefList', minCount: 2 },
      { name: 'outputs', type: 'outputList' },
    ],
    execute: executeMultiply,
    infoMessage: 'Multiplies numeric values and outputs to selected outputs (or first output if none specified)',
  },

  SendOverNetwork: {
    label: 'SendOverNetwork',
    category: 'network',
    consumesInput: true,
    fields: [
      { name: 'input', type: 'inputRef', required: true, showTokenIndex: true },
      { name: 'targetNet', type: 'string', label: 'Target Network ID', placeholder: 'e.g., Controller2', required: true },
      { name: 'targetPlace', type: 'string', label: 'Target Place Name', placeholder: 'e.g., temp_in', required: true },
    ],
    execute: executeSendOverNetwork,
    infoMessage: 'Sends tokens to another browser tab via BroadcastChannel',
  },

  SetCarTargets: {
    label: 'SetCarTargets',
    category: 'special',
    consumesInput: true,
    fields: [
      { name: 'carInput', type: 'inputRef', required: true, showTokenIndex: true, placeTypeFilter: 'car' },
      { name: 'stringInput', type: 'inputRef', required: true, showTokenIndex: true, placeTypeFilter: 'string' },
      { name: 'outputs', type: 'outputList' },
    ],
    execute: executeSetCarTargets,
    infoMessage: 'Takes car token and string token (comma-separated targets), outputs car with updated targets',
  },
};

/**
 * Get all activation types as array
 */
export function getActivationTypes(): string[] {
  return Object.keys(activationRegistry);
}

/**
 * Get activations grouped by category
 */
export function getActivationsByCategory(): Map<string, string[]> {
  const byCategory = new Map<string, string[]>();

  for (const [type, reg] of Object.entries(activationRegistry)) {
    const list = byCategory.get(reg.category) || [];
    list.push(type);
    byCategory.set(reg.category, list);
  }

  return byCategory;
}

/**
 * Check if an activation type requires numeric inputs
 */
export function requiresNumericInputs(type: string): boolean {
  return activationRegistry[type as keyof typeof activationRegistry]?.requiresNumericInputs ?? false;
}
