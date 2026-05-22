/**
 * Activation Registry
 *
 * Central registry of all activation types with their metadata and executors.
 */

import type {
  ActivationRegistry,
  MoveActivation,
  CopyActivation,
  ConsumeInputActivation,
  ClearActivation,
  SendOverNetworkActivation,
  ExpressionActivation,
  ValidationError,
  TokenConsumptionInfo,
} from './types';
import {
  executeMove,
  executeCopy,
  executeConsumeInput,
  executeClear,
  executeSendOverNetwork,
  executeExpression,
} from './executors';
import { resolveTokenIndices, getInputPlaceName, formatOutputs } from './utils';
import { parseProgram } from '../utils/conditionParser';
import { collectTokenReferences } from '../utils/programAnalysis';
import type { Program } from '../models/guards';

/** Parse an Expression activation lazily, caching the AST on the object. */
function ensureExpressionAst(activation: ExpressionActivation): Program | null {
  if (activation.ast) return activation.ast;
  if (!activation.expression || activation.expression.trim() === '') return null;
  try {
    activation.ast = parseProgram(activation.expression);
    activation.parseError = undefined;
    return activation.ast;
  } catch (err) {
    activation.parseError = (err as Error).message;
    activation.ast = null;
    return null;
  }
}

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
    validate: (activation, inputCount) => {
      const errors: ValidationError[] = [];
      const move = activation as MoveActivation;
      if (!move.input || typeof move.input.number !== 'number') {
        errors.push({ message: 'Move: Invalid input reference' });
        return errors;
      }
      if (move.input.number < 1 || move.input.number > inputCount) {
        errors.push({ message: `Move: Input${move.input.number} invalid (has ${inputCount} input(s))` });
      }
      return errors;
    },
    getConsumedInputNumbers: (activation) => [(activation as MoveActivation).input.number],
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
    infoMessage: 'Copies tokens to selected outputs (or all outputs if none specified). Input is NOT consumed.',
    formatDisplay: (activation, inputPlaces, outputPlaces) => {
      const copy = activation as CopyActivation;
      const placeName = getInputPlaceName(copy.input.number, inputPlaces);
      const idx = copy.input.tokenIndex !== undefined ? `[${copy.input.tokenIndex}]` : '';
      const outputTarget = formatOutputs(copy.outputs, outputPlaces);
      return `Copy(${placeName}${idx}) → ${outputTarget}`;
    },
    validate: (activation, inputCount) => {
      const errors: ValidationError[] = [];
      const copy = activation as CopyActivation;
      if (!copy.input || typeof copy.input.number !== 'number') {
        errors.push({ message: 'Copy: Invalid input reference' });
        return errors;
      }
      if (copy.input.number < 1 || copy.input.number > inputCount) {
        errors.push({ message: `Copy: Input${copy.input.number} invalid (has ${inputCount} input(s))` });
      }
      return errors;
    },
    getConsumedInputNumbers: () => [],
    getConsumedTokens: () => [],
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
    fields: [{ name: 'input', type: 'inputRef', required: true, showTokenIndex: true }],
    execute: executeConsumeInput,
    infoMessage: 'Removes tokens from input without producing output',
    formatDisplay: (activation, inputPlaces) => {
      const ci = activation as ConsumeInputActivation;
      const placeName = getInputPlaceName(ci.input.number, inputPlaces);
      const idx = ci.input.tokenIndex !== undefined ? `[${ci.input.tokenIndex}]` : '';
      return `ConsumeInput(${placeName}${idx})`;
    },
    validate: (activation, inputCount) => {
      const errors: ValidationError[] = [];
      const ci = activation as ConsumeInputActivation;
      if (!ci.input || typeof ci.input.number !== 'number') {
        errors.push({ message: 'ConsumeInput: Invalid input reference' });
        return errors;
      }
      if (ci.input.number < 1 || ci.input.number > inputCount) {
        errors.push({ message: `ConsumeInput: Input${ci.input.number} invalid (has ${inputCount} input(s))` });
      }
      return errors;
    },
    getConsumedInputNumbers: (activation) => [(activation as ConsumeInputActivation).input.number],
    getConsumedTokens: (activation, inputs) => {
      const ci = activation as ConsumeInputActivation;
      const inputIndex = ci.input.number - 1;
      if (inputIndex < 0 || inputIndex >= inputs.length) return [];
      const place = inputs[inputIndex];
      const indices = resolveTokenIndices(ci.input, place);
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
    infoMessage: 'Removes all tokens from all output places',
    formatDisplay: () => 'Clear()',
    validate: () => [],
    getConsumedInputNumbers: () => [],
    getConsumedTokens: () => [],
    constructActivation: (id) => ({ id, type: 'Clear' } as ClearActivation),
  },

  Expression: {
    label: 'Expression',
    category: 'expression',
    consumesInput: true,
    fields: [
      { name: 'expression', type: 'expression', label: 'Expression', required: true },
    ],
    execute: executeExpression,
    infoMessage: 'Evaluates a DSL expression. Every $N[i] referenced in the body is consumed automatically.',
    formatDisplay: (activation) => {
      const e = activation as ExpressionActivation;
      const expr = e.expression?.trim() ?? '';
      const truncated = expr.length > 60 ? expr.slice(0, 57) + '...' : expr;
      return `Expression: ${truncated || '(empty)'}`;
    },
    validate: (activation, inputCount, outputCount) => {
      const errors: ValidationError[] = [];
      const e = activation as ExpressionActivation;
      if (!e.expression || e.expression.trim() === '') {
        errors.push({ message: 'Expression: expression body cannot be empty' });
      }
      // Parse eagerly so we can surface parse errors during validation and
      // also catch out-of-range $N[i] references.
      const ast = ensureExpressionAst(e);
      if (e.parseError) {
        errors.push({ message: `Expression parse error: ${e.parseError}` });
      } else if (ast) {
        const refs = collectTokenReferences(ast);
        for (const r of refs) {
          if (r.inputNumber < 1 || r.inputNumber > inputCount) {
            errors.push({ message: `Expression: $${r.inputNumber}[${r.tokenIndex}] references Input${r.inputNumber}, but the transition has ${inputCount} input(s).` });
          }
        }
      }
      if (outputCount === 0) {
        errors.push({ message: 'Expression: requires at least one output' });
      }
      return errors;
    },
    getConsumedInputNumbers: (activation) => {
      const e = activation as ExpressionActivation;
      const ast = ensureExpressionAst(e);
      if (!ast) return [];
      const nums = new Set<number>();
      collectTokenReferences(ast).forEach((r) => nums.add(r.inputNumber));
      return [...nums];
    },
    getConsumedTokens: (activation, inputs) => {
      const e = activation as ExpressionActivation;
      const ast = ensureExpressionAst(e);
      if (!ast) return [];
      // Group references by input number, then build TokenConsumptionInfo
      // entries with the per-place token-index lists.
      const byInput = new Map<number, Set<number>>();
      for (const r of collectTokenReferences(ast)) {
        const idx = r.inputNumber - 1;
        if (idx < 0 || idx >= inputs.length) continue;
        const set = byInput.get(idx) ?? new Set<number>();
        set.add(r.tokenIndex);
        byInput.set(idx, set);
      }
      const result: TokenConsumptionInfo[] = [];
      for (const [idx, set] of byInput) {
        const place = inputs[idx];
        // Drop indices that are out of range — those will produce a runtime
        // warning from the evaluator and behave like a non-existent token.
        const valid = [...set].filter((i) => i >= 0 && i < place.tokens.length).sort((a, b) => a - b);
        if (valid.length === 0) continue;
        result.push({ placeId: place.id, tokenIndices: valid, isConstant: place.isConstant ?? false });
      }
      return result;
    },
    constructActivation: (id, formData) => ({
      id,
      type: 'Expression',
      expression: (formData.expression ?? '').trim(),
      ast: null,
    } as ExpressionActivation),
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
    formatDisplay: (activation, inputPlaces) => {
      const send = activation as SendOverNetworkActivation;
      const placeName = getInputPlaceName(send.input.number, inputPlaces);
      const idx = send.input.tokenIndex !== undefined ? `[${send.input.tokenIndex}]` : '';
      return `SendOverNetwork(${placeName}${idx}) → ${send.targetNet}/${send.targetPlace}`;
    },
    validate: (activation, inputCount) => {
      const errors: ValidationError[] = [];
      const send = activation as SendOverNetworkActivation;
      if (!send.input || typeof send.input.number !== 'number') {
        errors.push({ message: 'SendOverNetwork: Invalid input reference' });
        return errors;
      }
      if (send.input.number < 1 || send.input.number > inputCount) {
        errors.push({ message: `SendOverNetwork: Input${send.input.number} invalid (has ${inputCount} input(s))` });
      }
      return errors;
    },
    getConsumedInputNumbers: (activation) => [(activation as SendOverNetworkActivation).input.number],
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
};

export function getActivationTypes(): string[] {
  return Object.keys(activationRegistry);
}

export function getActivationsByCategory(): Map<string, string[]> {
  const byCategory = new Map<string, string[]>();
  for (const [type, reg] of Object.entries(activationRegistry)) {
    const list = byCategory.get(reg.category) || [];
    list.push(type);
    byCategory.set(reg.category, list);
  }
  return byCategory;
}

export function requiresNumericInputs(type: string): boolean {
  return activationRegistry[type as keyof typeof activationRegistry]?.requiresNumericInputs ?? false;
}
