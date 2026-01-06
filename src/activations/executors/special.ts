/**
 * Special Executors: Clear, SendOverNetwork
 *
 * These activations perform special operations.
 */

import type {
  SendOverNetworkActivation,
  Activation,
  ExecutorFn,
  ExecutionContext,
} from '../types';
import {
  cloneToken,
  markForConsumption,
  getInputPlace,
  getTokensFromInput,
} from '../types';

/**
 * Clear: Remove all tokens from ALL outputs
 */
export const executeClear: ExecutorFn = (
  _activation: Activation,
  _snapshot,
  outputs
) => {
  outputs.forEach((output) => {
    output.tokens = [];
    output.count = 0;
  });
};

/**
 * SendOverNetwork: Send tokens to another Petri net via BroadcastChannel
 */
export const executeSendOverNetwork: ExecutorFn = (
  _activation: Activation,
  snapshot,
  _outputs,
  context?: ExecutionContext
) => {
  const activation = _activation as SendOverNetworkActivation;
  // Validate context availability
  if (!context?.sendMessage || !context?.netId) {
    throw new Error(
      'SendOverNetwork requires execution context with sendMessage and netId'
    );
  }

  const inputNumber = activation.input.number;
  const inputPlace = getInputPlace(snapshot, inputNumber, 'SendOverNetwork');

  // Determine which tokens to send
  const { tokens: tokensToSend, indices: indicesToConsume } = getTokensFromInput(
    inputPlace,
    activation.input,
    'SendOverNetwork'
  );

  // Mark for consumption
  indicesToConsume.forEach((idx) => markForConsumption(snapshot, inputNumber, idx));

  // Send each token as separate message
  tokensToSend.forEach((token) => {
    const clonedToken = cloneToken(token);
    context.sendMessage!({
      targetNet: activation.targetNet,
      targetPlace: activation.targetPlace,
      dataType: clonedToken.type,
      data: clonedToken.value,
    });

    console.log(
      `[SendOverNetwork] Sent ${clonedToken.type} token from ${inputPlace.name} to ${activation.targetNet}/${activation.targetPlace}`
    );
  });
};
