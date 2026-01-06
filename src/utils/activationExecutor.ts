/**
 * Activation Executor for OETPN Guards
 *
 * Executes activation operations when guard conditions are met.
 * This module now uses the activation registry for execution.
 *
 * SNAPSHOT-BASED EXECUTION:
 * All activations read from a frozen snapshot of the input state.
 * This ensures multiple activations accessing the same token get consistent values.
 * Token consumption is tracked via a marker set, not immediate mutation.
 */

import {
  activationRegistry,
  cloneToken,
  type Activation,
  type InputSnapshot,
  type ExecutionContext,
  type ConsumptionMarker,
} from '../activations';

// Re-export types for backward compatibility
export type { ExecutionContext, InputSnapshot, ConsumptionMarker };

/**
 * Create a snapshot of inputs for activation execution
 */
export function createInputSnapshot(inputs: any[]): InputSnapshot {
  return {
    mutableInputs: inputs,
    frozenInputs: inputs.map((input) => ({
      ...input,
      tokens: input.tokens.map(cloneToken),
    })),
    consumptionMarker: new Set(),
  };
}

/**
 * Apply consumption markers: remove consumed tokens from mutable inputs
 * Called after all activations have completed
 */
export function applyConsumption(snapshot: InputSnapshot): void {
  // Group consumption by input index
  const consumeByInput = new Map<number, number[]>();

  for (const marker of snapshot.consumptionMarker) {
    const [inputNumStr, tokenIndexStr] = marker.split('-');
    const inputIndex = parseInt(inputNumStr, 10) - 1; // Convert 1-based to 0-based
    const tokenIndex = parseInt(tokenIndexStr, 10);

    if (!consumeByInput.has(inputIndex)) {
      consumeByInput.set(inputIndex, []);
    }
    consumeByInput.get(inputIndex)!.push(tokenIndex);
  }

  // Remove tokens in reverse order within each input to avoid shifting issues
  for (const [inputIndex, tokenIndices] of consumeByInput) {
    if (inputIndex >= 0 && inputIndex < snapshot.mutableInputs.length) {
      const input = snapshot.mutableInputs[inputIndex];
      // Sort indices in descending order
      tokenIndices.sort((a, b) => b - a);
      for (const tokenIndex of tokenIndices) {
        if (tokenIndex >= 0 && tokenIndex < input.tokens.length) {
          input.tokens.splice(tokenIndex, 1);
        }
      }
      input.count = input.tokens.length;
    }
  }
}

/**
 * Execute a single activation operation using snapshot-based reading
 *
 * @param activation - The activation to execute
 * @param snapshot - Input snapshot (reads from frozen, marks consumption)
 * @param outputs - Output places (mutable - tokens will be added)
 * @param context - Optional execution context (required for SendOverNetwork)
 */
export function executeActivation(
  activation: Activation,
  snapshot: InputSnapshot,
  outputs: any[],
  context?: ExecutionContext
): void {
  const registration = activationRegistry[activation.type];

  if (!registration) {
    throw new Error(`Unknown activation type: ${activation.type}`);
  }

  registration.execute(activation, snapshot, outputs, context);
}
