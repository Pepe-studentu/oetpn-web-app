/**
 * Activation Registry
 *
 * Central registry of all activation types with their metadata and executors.
 * This is the single source of truth for activation definitions.
 */

import type { ActivationRegistry, MoveActivation, CopyActivation, ConsumeInputActivation, ArithmeticActivation, ClearActivation, SendOverNetworkActivation, SetCarTargetsActivation, ValidationError, TokenConsumptionInfo } from './types';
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
import { resolveTokenIndices, getInputPlaceName, formatOutputs } from './utils';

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

    formatDisplay: (activation, inputPlaces, outputPlaces) => {
      const move = activation as MoveActivation;
      const placeName = getInputPlaceName(move.input.number, inputPlaces);
      const idx = move.input.tokenIndex !== undefined ? `[${move.input.tokenIndex}]` : '';
      const outputTarget = formatOutputs(move.outputs, outputPlaces);
      return `Move(${placeName}${idx}) → ${outputTarget}`;
    },

    validate: (activation, inputCount, _outputCount, _inputPlaces) => {
      const errors: ValidationError[] = [];
      const move = activation as MoveActivation;

      if (!move.input || typeof move.input.number !== 'number') {
        errors.push({ message: 'Move: Invalid input reference' });
        return errors;
      }

      if (move.input.number < 1 || move.input.number > inputCount) {
        errors.push({
          message: `Move: Input${move.input.number} invalid (has ${inputCount} input(s))`,
        });
      }

      return errors;
    },

    getConsumedInputNumbers: (activation) => {
      const move = activation as MoveActivation;
      return [move.input.number];
    },

    getConsumedTokens: (activation, inputs) => {
      const move = activation as MoveActivation;
      const inputIndex = move.input.number - 1;

      if (inputIndex < 0 || inputIndex >= inputs.length) return [];

      const place = inputs[inputIndex];
      const indices = resolveTokenIndices(move.input, place, move.count);
      return [{ placeId: place.id, tokenIndices: indices, isConstant: place.isConstant ?? false }];
    },

    constructActivation: (id, formData) => ({
      id,
      type: 'Move',
      input: formData.input,
      outputs: formData.outputs,
      count: formData.count,
    } as MoveActivation),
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

    formatDisplay: (activation, inputPlaces, outputPlaces) => {
      const copy = activation as CopyActivation;
      const placeName = getInputPlaceName(copy.input.number, inputPlaces);
      const idx = copy.input.tokenIndex !== undefined ? `[${copy.input.tokenIndex}]` : '';
      const outputTarget = formatOutputs(copy.outputs, outputPlaces);
      return `Copy(${placeName}${idx}) → ${outputTarget}`;
    },

    validate: (activation, inputCount, _outputCount, _inputPlaces) => {
      const errors: ValidationError[] = [];
      const copy = activation as CopyActivation;

      if (!copy.input || typeof copy.input.number !== 'number') {
        errors.push({ message: 'Copy: Invalid input reference' });
        return errors;
      }

      if (copy.input.number < 1 || copy.input.number > inputCount) {
        errors.push({
          message: `Copy: Input${copy.input.number} invalid (has ${inputCount} input(s))`,
        });
      }

      return errors;
    },

    getConsumedInputNumbers: (_activation) => {
      return []; // Copy does not consume
    },

    getConsumedTokens: (_activation, _inputs) => {
      return []; // Copy does not consume
    },

    constructActivation: (id, formData) => ({
      id,
      type: 'Copy',
      input: formData.input,
      outputs: formData.outputs,
    } as CopyActivation),
  },

  ConsumeInput: {
    label: 'ConsumeInput',
    category: 'transfer',
    consumesInput: true,
    fields: [
      { name: 'input', type: 'inputRef', required: true, showTokenIndex: true },
    ],
    execute: executeConsumeInput,
    infoMessage: 'Consumes tokens from input without producing output',

    formatDisplay: (activation, inputPlaces, _outputPlaces) => {
      const consume = activation as ConsumeInputActivation;
      const placeName = getInputPlaceName(consume.input.number, inputPlaces);
      const idx = consume.input.tokenIndex !== undefined ? `[${consume.input.tokenIndex}]` : '[all]';
      return `ConsumeInput(${placeName}${idx}) → (no output)`;
    },

    validate: (activation, inputCount, _outputCount, _inputPlaces) => {
      const errors: ValidationError[] = [];
      const consume = activation as ConsumeInputActivation;

      if (!consume.input || typeof consume.input.number !== 'number') {
        errors.push({ message: 'ConsumeInput: Invalid input reference' });
        return errors;
      }

      if (consume.input.number < 1 || consume.input.number > inputCount) {
        errors.push({
          message: `ConsumeInput: Input${consume.input.number} invalid (has ${inputCount} input(s))`,
        });
      }

      return errors;
    },

    getConsumedInputNumbers: (activation) => {
      const consume = activation as ConsumeInputActivation;
      return [consume.input.number];
    },

    getConsumedTokens: (activation, inputs) => {
      const consume = activation as ConsumeInputActivation;
      const inputIndex = consume.input.number - 1;

      if (inputIndex < 0 || inputIndex >= inputs.length) return [];

      const place = inputs[inputIndex];
      const indices = resolveTokenIndices(consume.input, place);
      return [{ placeId: place.id, tokenIndices: indices, isConstant: place.isConstant ?? false }];
    },

    constructActivation: (id, formData) => ({
      id,
      type: 'ConsumeInput',
      input: formData.input,
    } as ConsumeInputActivation),
  },

  Clear: {
    label: 'Clear',
    category: 'special',
    consumesInput: false,
    fields: [],
    execute: executeClear,
    infoMessage: 'Clears all tokens from all output places',

    formatDisplay: (_activation, _inputPlaces, _outputPlaces) => {
      return 'Clear() → All outputs';
    },

    validate: (_activation, _inputCount, _outputCount, _inputPlaces) => {
      return []; // No validation needed
    },

    getConsumedInputNumbers: (_activation) => {
      return []; // Clear does not consume
    },

    getConsumedTokens: (_activation, _inputs) => {
      return []; // Clear does not consume
    },

    constructActivation: (id, _formData) => ({
      id,
      type: 'Clear',
    } as ClearActivation),
  },

  Add: {
    label: 'Add',
    category: 'arithmetic',
    consumesInput: true,
    requiresNumericInputs: true,
    fields: [
      { name: 'inputs', type: 'inputRefList', minCount: 1 },
      { name: 'outputs', type: 'outputList' },
    ],
    execute: executeAdd,
    infoMessage: 'Adds numeric values and outputs to selected outputs (or first output if none specified)',

    formatDisplay: (activation, inputPlaces, outputPlaces) => {
      const arith = activation as ArithmeticActivation;
      const inputs = arith.inputs
        .map((inp) => {
          const placeName = getInputPlaceName(inp.number, inputPlaces);
          const idx = inp.tokenIndex !== undefined ? `[${inp.tokenIndex}]` : '[all]';
          return `${placeName}${idx}`;
        })
        .join(', ');
      const outputTarget = formatOutputs(arith.outputs, outputPlaces);
      return `Add(${inputs}) → ${outputTarget}`;
    },

    validate: (activation, inputCount, outputCount, _inputPlaces) => {
      const errors: ValidationError[] = [];
      const arith = activation as ArithmeticActivation;

      if (!arith.inputs || arith.inputs.length < 1) {
        errors.push({ message: `Add: requires at least 1 input (has ${arith.inputs?.length ?? 0})` });
        return errors;
      }

      for (let i = 0; i < arith.inputs.length; i++) {
        const inputRef = arith.inputs[i];
        if (inputRef.number < 1 || inputRef.number > inputCount) {
          errors.push({
            message: `Add: Input${inputRef.number} invalid at position ${i + 1} (has ${inputCount} input(s))`,
          });
        }
      }

      if (outputCount === 0) {
        errors.push({ message: `Add: requires at least one output (has ${outputCount} outputs)` });
      }

      return errors;
    },

    getConsumedInputNumbers: (activation) => {
      const arith = activation as ArithmeticActivation;
      return arith.inputs.map((inp) => inp.number);
    },

    getConsumedTokens: (activation, inputs) => {
      const arith = activation as ArithmeticActivation;
      const result: TokenConsumptionInfo[] = [];

      for (const inputRef of arith.inputs || []) {
        const inputIndex = inputRef.number - 1;
        if (inputIndex >= 0 && inputIndex < inputs.length) {
          const place = inputs[inputIndex];
          const indices = resolveTokenIndices(inputRef, place);
          result.push({ placeId: place.id, tokenIndices: indices, isConstant: place.isConstant ?? false });
        }
      }

      return result;
    },

    constructActivation: (id, formData) => ({
      id,
      type: 'Add',
      inputs: formData.inputs,
      outputs: formData.outputs,
    } as ArithmeticActivation),
  },

  Sub: {
    label: 'Sub',
    category: 'arithmetic',
    consumesInput: true,
    requiresNumericInputs: true,
    fields: [
      { name: 'inputs', type: 'inputRefList', minCount: 1 },
      { name: 'outputs', type: 'outputList' },
    ],
    execute: executeSub,
    infoMessage: 'Subtracts values (first - rest) and outputs to selected outputs (or first output if none specified)',

    formatDisplay: (activation, inputPlaces, outputPlaces) => {
      const arith = activation as ArithmeticActivation;
      const inputs = arith.inputs
        .map((inp) => {
          const placeName = getInputPlaceName(inp.number, inputPlaces);
          const idx = inp.tokenIndex !== undefined ? `[${inp.tokenIndex}]` : '[all]';
          return `${placeName}${idx}`;
        })
        .join(', ');
      const outputTarget = formatOutputs(arith.outputs, outputPlaces);
      return `Sub(${inputs}) → ${outputTarget}`;
    },

    validate: (activation, inputCount, outputCount, _inputPlaces) => {
      const errors: ValidationError[] = [];
      const arith = activation as ArithmeticActivation;

      if (!arith.inputs || arith.inputs.length < 1) {
        errors.push({ message: `Sub: requires at least 1 input (has ${arith.inputs?.length ?? 0})` });
        return errors;
      }

      for (let i = 0; i < arith.inputs.length; i++) {
        const inputRef = arith.inputs[i];
        if (inputRef.number < 1 || inputRef.number > inputCount) {
          errors.push({
            message: `Sub: Input${inputRef.number} invalid at position ${i + 1} (has ${inputCount} input(s))`,
          });
        }
      }

      if (outputCount === 0) {
        errors.push({ message: `Sub: requires at least one output (has ${outputCount} outputs)` });
      }

      return errors;
    },

    getConsumedInputNumbers: (activation) => {
      const arith = activation as ArithmeticActivation;
      return arith.inputs.map((inp) => inp.number);
    },

    getConsumedTokens: (activation, inputs) => {
      const arith = activation as ArithmeticActivation;
      const result: TokenConsumptionInfo[] = [];

      for (const inputRef of arith.inputs || []) {
        const inputIndex = inputRef.number - 1;
        if (inputIndex >= 0 && inputIndex < inputs.length) {
          const place = inputs[inputIndex];
          const indices = resolveTokenIndices(inputRef, place);
          result.push({ placeId: place.id, tokenIndices: indices, isConstant: place.isConstant ?? false });
        }
      }

      return result;
    },

    constructActivation: (id, formData) => ({
      id,
      type: 'Sub',
      inputs: formData.inputs,
      outputs: formData.outputs,
    } as ArithmeticActivation),
  },

  Multiply: {
    label: 'Multiply',
    category: 'arithmetic',
    consumesInput: true,
    requiresNumericInputs: true,
    fields: [
      { name: 'inputs', type: 'inputRefList', minCount: 1 },
      { name: 'outputs', type: 'outputList' },
    ],
    execute: executeMultiply,
    infoMessage: 'Multiplies numeric values and outputs to selected outputs (or first output if none specified)',

    formatDisplay: (activation, inputPlaces, outputPlaces) => {
      const arith = activation as ArithmeticActivation;
      const inputs = arith.inputs
        .map((inp) => {
          const placeName = getInputPlaceName(inp.number, inputPlaces);
          const idx = inp.tokenIndex !== undefined ? `[${inp.tokenIndex}]` : '[all]';
          return `${placeName}${idx}`;
        })
        .join(', ');
      const outputTarget = formatOutputs(arith.outputs, outputPlaces);
      return `Multiply(${inputs}) → ${outputTarget}`;
    },

    validate: (activation, inputCount, outputCount, _inputPlaces) => {
      const errors: ValidationError[] = [];
      const arith = activation as ArithmeticActivation;

      if (!arith.inputs || arith.inputs.length < 1) {
        errors.push({ message: `Multiply: requires at least 1 input (has ${arith.inputs?.length ?? 0})` });
        return errors;
      }

      for (let i = 0; i < arith.inputs.length; i++) {
        const inputRef = arith.inputs[i];
        if (inputRef.number < 1 || inputRef.number > inputCount) {
          errors.push({
            message: `Multiply: Input${inputRef.number} invalid at position ${i + 1} (has ${inputCount} input(s))`,
          });
        }
      }

      if (outputCount === 0) {
        errors.push({ message: `Multiply: requires at least one output (has ${outputCount} outputs)` });
      }

      return errors;
    },

    getConsumedInputNumbers: (activation) => {
      const arith = activation as ArithmeticActivation;
      return arith.inputs.map((inp) => inp.number);
    },

    getConsumedTokens: (activation, inputs) => {
      const arith = activation as ArithmeticActivation;
      const result: TokenConsumptionInfo[] = [];

      for (const inputRef of arith.inputs || []) {
        const inputIndex = inputRef.number - 1;
        if (inputIndex >= 0 && inputIndex < inputs.length) {
          const place = inputs[inputIndex];
          const indices = resolveTokenIndices(inputRef, place);
          result.push({ placeId: place.id, tokenIndices: indices, isConstant: place.isConstant ?? false });
        }
      }

      return result;
    },

    constructActivation: (id, formData) => ({
      id,
      type: 'Multiply',
      inputs: formData.inputs,
      outputs: formData.outputs,
    } as ArithmeticActivation),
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

    formatDisplay: (activation, inputPlaces, _outputPlaces) => {
      const send = activation as SendOverNetworkActivation;
      const placeName = getInputPlaceName(send.input.number, inputPlaces);
      const idx = send.input.tokenIndex !== undefined ? `[${send.input.tokenIndex}]` : '';
      return `SendOverNetwork(${placeName}${idx}) → ${send.targetNet}/${send.targetPlace}`;
    },

    validate: (activation, inputCount, _outputCount, _inputPlaces) => {
      const errors: ValidationError[] = [];
      const send = activation as SendOverNetworkActivation;

      if (!send.input || typeof send.input.number !== 'number') {
        errors.push({ message: 'SendOverNetwork: Invalid input reference' });
        return errors;
      }

      if (send.input.number < 1 || send.input.number > inputCount) {
        errors.push({
          message: `SendOverNetwork: Input${send.input.number} invalid (has ${inputCount} input(s))`,
        });
      }

      return errors;
    },

    getConsumedInputNumbers: (activation) => {
      const send = activation as SendOverNetworkActivation;
      return [send.input.number];
    },

    getConsumedTokens: (activation, inputs) => {
      const send = activation as SendOverNetworkActivation;
      const inputIndex = send.input.number - 1;

      if (inputIndex < 0 || inputIndex >= inputs.length) return [];

      const place = inputs[inputIndex];
      const indices = resolveTokenIndices(send.input, place);
      return [{ placeId: place.id, tokenIndices: indices, isConstant: place.isConstant ?? false }];
    },

    constructActivation: (id, formData) => ({
      id,
      type: 'SendOverNetwork',
      input: formData.input,
      targetNet: formData.targetNet,
      targetPlace: formData.targetPlace,
    } as SendOverNetworkActivation),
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

    formatDisplay: (activation, inputPlaces, outputPlaces) => {
      const setCar = activation as SetCarTargetsActivation;
      const carPlaceName = getInputPlaceName(setCar.carInput.number, inputPlaces);
      const carIdx = setCar.carInput.tokenIndex !== undefined ? `[${setCar.carInput.tokenIndex}]` : '';
      const stringPlaceName = getInputPlaceName(setCar.stringInput.number, inputPlaces);
      const stringIdx = setCar.stringInput.tokenIndex !== undefined ? `[${setCar.stringInput.tokenIndex}]` : '';
      const outputTarget = formatOutputs(setCar.outputs, outputPlaces);
      return `SetCarTargets(${carPlaceName}${carIdx}, ${stringPlaceName}${stringIdx}) → ${outputTarget}`;
    },

    validate: (activation, inputCount, _outputCount, inputPlaces) => {
      const errors: ValidationError[] = [];
      const setCar = activation as SetCarTargetsActivation;

      // Validate car input
      if (!setCar.carInput || typeof setCar.carInput.number !== 'number') {
        errors.push({ message: 'SetCarTargets: Invalid car input reference' });
      } else if (setCar.carInput.number < 1 || setCar.carInput.number > inputCount) {
        errors.push({
          message: `SetCarTargets: Car Input${setCar.carInput.number} invalid (has ${inputCount} input(s))`,
        });
      } else {
        // Check if it's actually a car-type place
        const carPlace = inputPlaces.find((p) => p.number === setCar.carInput.number);
        if (carPlace && carPlace.placeType !== 'car') {
          errors.push({
            message: `SetCarTargets: Input${setCar.carInput.number} must be a car-type place (is ${carPlace.placeType})`,
          });
        }
      }

      // Validate string input
      if (!setCar.stringInput || typeof setCar.stringInput.number !== 'number') {
        errors.push({ message: 'SetCarTargets: Invalid string input reference' });
      } else if (setCar.stringInput.number < 1 || setCar.stringInput.number > inputCount) {
        errors.push({
          message: `SetCarTargets: String Input${setCar.stringInput.number} invalid (has ${inputCount} input(s))`,
        });
      } else {
        // Check if it's actually a string-type place
        const stringPlace = inputPlaces.find((p) => p.number === setCar.stringInput.number);
        if (stringPlace && stringPlace.placeType !== 'string') {
          errors.push({
            message: `SetCarTargets: Input${setCar.stringInput.number} must be a string-type place (is ${stringPlace.placeType})`,
          });
        }
      }

      return errors;
    },

    getConsumedInputNumbers: (activation) => {
      const setCar = activation as SetCarTargetsActivation;
      return [setCar.carInput.number, setCar.stringInput.number];
    },

    getConsumedTokens: (activation, inputs) => {
      const setCar = activation as SetCarTargetsActivation;
      const result: TokenConsumptionInfo[] = [];

      // Consume car input
      const carInputIndex = setCar.carInput.number - 1;
      if (carInputIndex >= 0 && carInputIndex < inputs.length) {
        const place = inputs[carInputIndex];
        const indices = resolveTokenIndices(setCar.carInput, place);
        result.push({ placeId: place.id, tokenIndices: indices, isConstant: place.isConstant ?? false });
      }

      // Consume string input
      const stringInputIndex = setCar.stringInput.number - 1;
      if (stringInputIndex >= 0 && stringInputIndex < inputs.length) {
        const place = inputs[stringInputIndex];
        const indices = resolveTokenIndices(setCar.stringInput, place);
        result.push({ placeId: place.id, tokenIndices: indices, isConstant: place.isConstant ?? false });
      }

      return result;
    },

    constructActivation: (id, formData) => ({
      id,
      type: 'SetCarTargets',
      carInput: formData.carInput,
      stringInput: formData.stringInput,
      outputs: formData.outputs,
    } as SetCarTargetsActivation),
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
