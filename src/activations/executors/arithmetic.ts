/**
 * Arithmetic Executors: Add, Sub, Multiply
 *
 * These activations perform arithmetic operations on token values.
 */

import type {
  ArithmeticActivation,
  Activation,
  ExecutorFn,
} from '../types';
import type { InputSnapshot } from '../types';
import {
  markForConsumption,
  getTargetOutputs,
  addTokensToOutput,
} from '../types';
import type { Token } from '../../types';

/**
 * Common arithmetic executor logic
 */
function executeArithmetic(
  activation: ArithmeticActivation,
  snapshot: InputSnapshot,
  outputs: any[],
  context: any,
  operation: 'Add' | 'Sub' | 'Multiply'
): void {
  if (activation.inputs.length < 1) {
    throw new Error(`${operation} operation requires at least 1 input`);
  }

  if (outputs.length === 0) {
    throw new Error(`${operation} operation requires at least one output`);
  }

  const frozenInputs = snapshot.frozenInputs;
  let result: number;
  let firstTokenType: 'integer' | 'float' = 'integer';

  // Initialize based on operation
  if (operation === 'Multiply') {
    result = 1;
  } else {
    result = 0;
  }

  // Read all values from frozen snapshot and mark for consumption
  for (let i = 0; i < activation.inputs.length; i++) {
    const inputRef = activation.inputs[i];
    const inputIndex = inputRef.number - 1;

    if (inputIndex < 0 || inputIndex >= frozenInputs.length) {
      throw new Error(
        `Invalid input reference: Input${inputRef.number} (have ${frozenInputs.length} inputs)`
      );
    }

    const place = frozenInputs[inputIndex];

    // Handle "all tokens" case (tokenIndex is undefined)
    if (inputRef.tokenIndex === undefined) {
      // Process all tokens in this place
      if (place.tokens.length === 0) {
        throw new Error(
          `Cannot process all tokens from ${place.name} (place is empty)`
        );
      }

      for (let tokenIdx = 0; tokenIdx < place.tokens.length; tokenIdx++) {
        const token = place.tokens[tokenIdx];
        const value = token.value;

        if (typeof value !== 'number') {
          throw new Error(
            `${operation} operation requires numeric tokens, got ${typeof value} in ${place.name}[${tokenIdx}]`
          );
        }

        // Apply operation for each token
        switch (operation) {
          case 'Add':
            result += value;
            break;
          case 'Sub':
            // For subtract with all tokens, we subtract each token
            if (i === 0 && tokenIdx === 0) {
              result = value;
            } else {
              result -= value;
            }
            break;
          case 'Multiply':
            result *= value;
            break;
        }

        // Track first token type for output
        if (i === 0 && tokenIdx === 0) {
          firstTokenType = token.type as 'integer' | 'float';
        }

        // Mark for consumption
        markForConsumption(snapshot, inputRef.number, tokenIdx);
      }
    } else {
      // Process single token (original behavior)
      const tokenIndex = inputRef.tokenIndex;

      if (tokenIndex < 0 || tokenIndex >= place.tokens.length) {
        throw new Error(
          `Cannot access token [${tokenIndex}] in ${place.name} (has ${place.tokens.length} tokens)`
        );
      }

      const token = place.tokens[tokenIndex];
      const value = token.value;

      if (typeof value !== 'number') {
        throw new Error(
          `${operation} operation requires numeric tokens, got ${typeof value} in ${place.name}[${tokenIndex}]`
        );
      }

      // Apply operation
      switch (operation) {
        case 'Add':
          result += value;
          break;
        case 'Sub':
          if (i === 0) {
            result = value;
          } else {
            result -= value;
          }
          break;
        case 'Multiply':
          result *= value;
          break;
      }

      // Track first token type for output
      if (i === 0) {
        firstTokenType = token.type as 'integer' | 'float';
      }

      // Mark for consumption
      markForConsumption(snapshot, inputRef.number, tokenIndex);
    }
  }

  // Get target outputs (filtered or all - defaults to first output for backward compatibility)
  const targetOutputs = activation.outputs
    ? getTargetOutputs(outputs, activation.outputs)
    : [outputs[0]];

  // Output to target outputs (using addTokensToOutput for FIFO overflow handling)
  const resultToken: Token = { type: firstTokenType, value: result };
  targetOutputs.forEach((outputPlace) => {
    addTokensToOutput(outputPlace, [resultToken], context?.rng);
  });
}

/**
 * Add: Sum values from inputs
 */
export const executeAdd: ExecutorFn = (
  _activation: Activation,
  snapshot,
  outputs,
  context
) => {
  executeArithmetic(_activation as ArithmeticActivation, snapshot, outputs, context, 'Add');
};

/**
 * Sub: Subtract values (first - rest)
 */
export const executeSub: ExecutorFn = (
  _activation: Activation,
  snapshot,
  outputs,
  context
) => {
  executeArithmetic(_activation as ArithmeticActivation, snapshot, outputs, context, 'Sub');
};

/**
 * Multiply: Multiply values from inputs
 */
export const executeMultiply: ExecutorFn = (
  _activation: Activation,
  snapshot,
  outputs,
  context
) => {
  executeArithmetic(_activation as ArithmeticActivation, snapshot, outputs, context, 'Multiply');
};
