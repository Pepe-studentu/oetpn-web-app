/**
 * Special Executors: Clear, SendOverNetwork, SetCarTargets
 *
 * These activations perform special operations.
 */

import type {
  SendOverNetworkActivation,
  SetCarTargetsActivation,
  Activation,
  ExecutorFn,
  ExecutionContext,
} from '../types';
import {
  cloneToken,
  markForConsumption,
  getInputPlace,
  getTokensFromInput,
  getTargetOutputs,
  addTokensToOutput,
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

    });
};

/**
 * SetCarTargets: Takes car token + string token, outputs car with updated targets
 *
 * Behavior:
 * - Reads car token from carInput (any car type, preferably taxi)
 * - Reads string token from stringInput (comma-separated targets)
 * - Parses string and updates car's targets array
 * - Outputs modified car to selected output(s)
 * - Consumes both inputs
 * - If string is empty/malformed, sets targets to empty array and logs error
 */
export const executeSetCarTargets: ExecutorFn = (
  _activation: Activation,
  snapshot,
  outputs,
  context
) => {
  const activation = _activation as SetCarTargetsActivation;

  // Get car input
  const carInputNumber = activation.carInput.number;
  const carInputPlace = getInputPlace(snapshot, carInputNumber, 'SetCarTargets');
  const { tokens: carTokens, indices: carIndices } = getTokensFromInput(
    carInputPlace,
    activation.carInput,
    'SetCarTargets'
  );

  if (carTokens.length === 0) {
    throw new Error(
      `SetCarTargets: No car token found in ${carInputPlace.name}`
    );
  }

  const carToken = carTokens[0];

  // Validate car token type
  if (carToken.type !== 'car') {
    throw new Error(
      `SetCarTargets: Car input must be a car token, got ${carToken.type}`
    );
  }

  // Get string input
  const stringInputNumber = activation.stringInput.number;
  const stringInputPlace = getInputPlace(snapshot, stringInputNumber, 'SetCarTargets');
  const { tokens: stringTokens, indices: stringIndices } = getTokensFromInput(
    stringInputPlace,
    activation.stringInput,
    'SetCarTargets'
  );

  if (stringTokens.length === 0) {
    throw new Error(
      `SetCarTargets: No string token found in ${stringInputPlace.name}`
    );
  }

  const stringToken = stringTokens[0];

  // Validate string token type
  if (stringToken.type !== 'string') {
    throw new Error(
      `SetCarTargets: String input must be a string token, got ${stringToken.type}`
    );
  }

  const targetString = stringToken.value;

  // Parse targets: split by comma, trim whitespace
  let newTargets: string[] = [];
  if (typeof targetString === 'string' && targetString.trim() !== '') {
    newTargets = targetString
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0);
  }

  // If parsing resulted in empty array, log error (but continue with empty targets)
  if (newTargets.length === 0) {
    console.error(
      `SetCarTargets: Empty or malformed target string "${targetString}" - setting targets to []`
    );
  }

  // Mark both inputs for consumption
  carIndices.forEach((idx) => markForConsumption(snapshot, carInputNumber, idx));
  stringIndices.forEach((idx) => markForConsumption(snapshot, stringInputNumber, idx));

  // Clone car and update targets
  const modifiedCar = cloneToken(carToken);
  if (modifiedCar.type === 'car') {
    modifiedCar.value.targets = newTargets;
  }

  // Get target outputs (filtered or all)
  const targetOutputs = getTargetOutputs(outputs, activation.outputs);

  // Add modified car to each target output
  targetOutputs.forEach((output) => {
    addTokensToOutput(output, [modifiedCar], context?.rng);
  });
};
