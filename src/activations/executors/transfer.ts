/**
 * Transfer Executors: Move, Copy, ConsumeInput
 *
 * These activations move or copy tokens between places.
 */

import type {
  MoveActivation,
  CopyActivation,
  ConsumeInputActivation,
  Activation,
  ExecutorFn,
} from '../types';
import {
  cloneToken,
  markForConsumption,
  markAllForConsumption,
  getTargetOutputs,
  getInputPlace,
  getTokensFromInput,
  addTokensToOutput,
} from '../types';

/**
 * Move: Read tokens from frozen input, clone to selected outputs, mark for consumption
 * 
 * Special behavior for Car tokens with tagged transitions:
 * - If a car's target matches any transition tag, remove the first matching target
 * - Only happens if transition has tags AND matchedCarTarget is set in context
 */
export const executeMove: ExecutorFn = (
  _activation: Activation,
  snapshot,
  outputs,
  context
) => {
  const activation = _activation as MoveActivation;
  const inputNumber = activation.input.number;
  const inputPlace = getInputPlace(snapshot, inputNumber, 'Move');

  // Determine which tokens to move
  let tokensToMove: any[];
  let indicesToConsume: number[];

  if (activation.input.tokenIndex !== undefined) {
    const result = getTokensFromInput(inputPlace, activation.input, 'Move');
    tokensToMove = result.tokens;
    indicesToConsume = result.indices;
  } else {
    // Move count tokens from beginning (or all if count not specified)
    const count = activation.count ?? inputPlace.tokens.length;
    if (count > inputPlace.tokens.length) {
      throw new Error(
        `Cannot move ${count} tokens from ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    tokensToMove = inputPlace.tokens.slice(0, count);
    indicesToConsume = Array.from({ length: count }, (_, i) => i);
  }

  // Mark tokens for consumption
  indicesToConsume.forEach((idx) => markForConsumption(snapshot, inputNumber, idx));

  // Get target outputs (filtered or all)
  const targetOutputs = getTargetOutputs(outputs, activation.outputs);

  // Clone tokens to target outputs
  targetOutputs.forEach((output) => {
    const clonedTokens = tokensToMove.map((token) => {
      const cloned = cloneToken(token);

      console.log('[Move] Processing token:', {
        tokenType: cloned.type,
        isCarToken: cloned.type === 'car',
        hasTargets: cloned.type === 'car' ? cloned.value.targets?.length : 'N/A',
        matchedCarTarget: context?.matchedCarTarget,
        transitionTags: context?.transitionTags,
        contextExists: !!context
      });

      // Handle car target consumption: remove the matched target if this is a car token
      if (cloned.type === 'car' &&
          cloned.value.targets &&
          cloned.value.targets.length > 0 &&
          context?.matchedCarTarget &&
          context?.transitionTags &&
          context.transitionTags.length > 0) {

        console.log('[Move] Car target consumption check passed - targets before:', cloned.value.targets);

        // Find the first occurrence of the matched target and remove it
        const targetIndex = cloned.value.targets.indexOf(context.matchedCarTarget);
        if (targetIndex !== -1) {
          console.log(`[Move] Removing matched target "${context.matchedCarTarget}" at index ${targetIndex}`);
          cloned.value.targets.splice(targetIndex, 1);
          console.log('[Move] Targets after removal:', cloned.value.targets);
        } else {
          console.log(`[Move] WARNING: matchedCarTarget "${context.matchedCarTarget}" not found in targets array`);
        }
      } else {
        console.log('[Move] Car target consumption check FAILED - conditions:', {
          isCarToken: cloned.type === 'car',
          hasTargets: cloned.type === 'car' && cloned.value.targets && cloned.value.targets.length > 0,
          hasMatchedTarget: !!context?.matchedCarTarget,
          hasTransitionTags: !!(context?.transitionTags && context.transitionTags.length > 0)
        });
      }

      return cloned;
    });
    addTokensToOutput(output, clonedTokens);
  });
};


/**
 * Copy: Read tokens from frozen input, clone to selected outputs (no consumption)
 */
export const executeCopy: ExecutorFn = (
  _activation: Activation,
  snapshot,
  outputs
) => {
  const activation = _activation as CopyActivation;
  const inputNumber = activation.input.number;
  const inputPlace = getInputPlace(snapshot, inputNumber, 'Copy');

  // Determine which tokens to copy
  const { tokens: tokensToCopy } = getTokensFromInput(inputPlace, activation.input, 'Copy');

  // Get target outputs (filtered or all)
  const targetOutputs = getTargetOutputs(outputs, activation.outputs);

  // Clone to target outputs (without marking for consumption)
  targetOutputs.forEach((output) => {
    const clonedTokens = tokensToCopy.map(cloneToken);
    output.tokens.push(...clonedTokens);
    output.count = output.tokens.length;
  });
};

/**
 * ConsumeInput: Mark tokens for consumption without producing any output
 */
export const executeConsumeInput: ExecutorFn = (
  _activation: Activation,
  snapshot
) => {
  const activation = _activation as ConsumeInputActivation;
  const inputNumber = activation.input.number;
  const inputPlace = getInputPlace(snapshot, inputNumber, 'ConsumeInput');

  if (activation.input.tokenIndex !== undefined) {
    // Consume specific token
    const tokenIndex = activation.input.tokenIndex;
    if (tokenIndex < 0 || tokenIndex >= inputPlace.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    markForConsumption(snapshot, inputNumber, tokenIndex);
  } else {
    // Consume all tokens
    markAllForConsumption(snapshot, inputNumber, inputPlace.tokens.length);
  }
};
