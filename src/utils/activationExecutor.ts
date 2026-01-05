/**
 * Activation Executor for OETPN Guards
 *
 * Executes activation operations when guard conditions are met.
 * 
 * SNAPSHOT-BASED EXECUTION:
 * All activations read from a frozen snapshot of the input state.
 * This ensures multiple activations accessing the same token get consistent values.
 * Token consumption is tracked via a marker set, not immediate mutation.
 * 
 * Supports:
 * - Move: Remove tokens from input, clone to outputs (with FIFO overflow)
 * - Copy: Copy tokens from input to outputs (without removing)
 * - Clear: Remove all tokens from ALL outputs
 * - Add: Add values from inputs, output to first output
 * - Sub: Subtract values from inputs, output to first output
 * - Multiply: Multiply values from inputs, output to first output
 * - SendOverNetwork: Send tokens to another Petri net
 * - ConsumeInput: Remove tokens from input without producing output
 *
 * OUTPUT SELECTION:
 * Move and Copy support optional `outputs` field to target specific outputs.
 * If undefined, sends to all outputs (backwards compatible default).
 *
 * FIFO Overflow Semantics:
 * When Move/Copy operations exceed output capacity, oldest tokens are removed first.
 */

import type {
  Activation,
  MoveActivation,
  CopyActivation,
  ArithmeticActivation,
  SendOverNetworkActivation,
  ConsumeInputActivation,
} from '../models/guards';
import type { Token } from '../types';
import type { NetworkMessage } from '../hooks/useBroadcastChannel';

/**
 * Execution context provides dependencies for activation execution
 */
export interface ExecutionContext {
  sendMessage?: (message: Omit<NetworkMessage, 'sourceNet' | 'timestamp'>) => void;
  netId?: string; // Current network ID (used as sourceNet)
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
 * Mark a token for consumption (will be removed after all activations complete)
 * Safe to call multiple times for the same token.
 */
function markForConsumption(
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
function markAllForConsumption(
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
 * If outputs array is specified, filter to only those outputs (by 1-based priority)
 * If undefined, return all outputs (backwards compatible default)
 */
function getTargetOutputs(outputs: any[], outputSelection?: number[]): any[] {
  if (!outputSelection || outputSelection.length === 0) {
    // Default: all outputs
    return outputs;
  }
  // Filter to selected outputs (convert 1-based to 0-based)
  return outputSelection
    .map((num) => outputs[num - 1])
    .filter((output) => output !== undefined);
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
  switch (activation.type) {
    case 'Move':
      executeMove(activation as MoveActivation, snapshot, outputs);
      break;
    case 'Copy':
      executeCopy(activation as CopyActivation, snapshot, outputs);
      break;
    case 'Clear':
      executeClear(outputs);
      break;
    case 'Add':
      executeAdd(activation as ArithmeticActivation, snapshot, outputs);
      break;
    case 'Sub':
      executeSub(activation as ArithmeticActivation, snapshot, outputs);
      break;
    case 'Multiply':
      executeMultiply(activation as ArithmeticActivation, snapshot, outputs);
      break;
    case 'SendOverNetwork':
      executeSendOverNetwork(
        activation as SendOverNetworkActivation,
        snapshot,
        context
      );
      break;
    case 'ConsumeInput':
      executeConsumeInput(activation as ConsumeInputActivation, snapshot);
      break;
    default:
      throw new Error(`Unknown activation type: ${(activation as any).type}`);
  }
}

/**
 * Move: Read tokens from frozen input, clone to selected outputs, mark for consumption
 *
 * Features:
 * - Reads from frozen snapshot (consistent view across activations)
 * - Output selection: targets specific outputs or all (default)
 * - FIFO overflow: When output exceeds capacity, oldest tokens removed first
 * - Selective consumption: count parameter moves only N tokens
 */
function executeMove(
  activation: MoveActivation,
  snapshot: InputSnapshot,
  outputs: any[]
): void {
  const inputNumber = activation.input.number;
  const inputIndex = inputNumber - 1;
  const frozenInputs = snapshot.frozenInputs;

  if (inputIndex < 0 || inputIndex >= frozenInputs.length) {
    throw new Error(
      `Invalid input reference: Input${inputNumber} (have ${frozenInputs.length} inputs)`
    );
  }

  const inputPlace = frozenInputs[inputIndex];

  // Determine which tokens to move
  let tokensToMove: Token[];
  let indicesToConsume: number[];

  if (activation.input.tokenIndex !== undefined) {
    // Move specific token by index
    const tokenIndex = activation.input.tokenIndex;
    if (tokenIndex < 0 || tokenIndex >= inputPlace.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    tokensToMove = [inputPlace.tokens[tokenIndex]];
    indicesToConsume = [tokenIndex];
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
    const clonedTokens = tokensToMove.map(cloneToken);
    output.tokens.push(...clonedTokens);

    // FIFO overflow: If capacity exceeded, remove oldest tokens first
    if (output.capacity !== undefined && output.tokens.length > output.capacity) {
      const overflow = output.tokens.length - output.capacity;
      output.tokens.splice(0, overflow);
    }

    output.count = output.tokens.length;
  });
}

/**
 * Copy: Read tokens from frozen input, clone to selected outputs (no consumption)
 *
 * Features:
 * - Reads from frozen snapshot (consistent view)
 * - Output selection: targets specific outputs or all (default)
 * - Does NOT consume tokens (they remain in input)
 */
function executeCopy(
  activation: CopyActivation,
  snapshot: InputSnapshot,
  outputs: any[]
): void {
  const inputNumber = activation.input.number;
  const inputIndex = inputNumber - 1;
  const frozenInputs = snapshot.frozenInputs;

  if (inputIndex < 0 || inputIndex >= frozenInputs.length) {
    throw new Error(
      `Invalid input reference: Input${inputNumber} (have ${frozenInputs.length} inputs)`
    );
  }

  const inputPlace = frozenInputs[inputIndex];

  // Determine which tokens to copy
  let tokensToCopy: Token[];
  if (activation.input.tokenIndex !== undefined) {
    const tokenIndex = activation.input.tokenIndex;
    if (tokenIndex < 0 || tokenIndex >= inputPlace.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    tokensToCopy = [inputPlace.tokens[tokenIndex]];
  } else {
    tokensToCopy = inputPlace.tokens;
  }

  // Get target outputs (filtered or all)
  const targetOutputs = getTargetOutputs(outputs, activation.outputs);

  // Clone to target outputs (without marking for consumption)
  targetOutputs.forEach((output) => {
    const clonedTokens = tokensToCopy.map(cloneToken);
    output.tokens.push(...clonedTokens);
    output.count = output.tokens.length;
  });
}

/**
 * Clear: Remove all tokens from ALL outputs
 */
function executeClear(outputs: any[]): void {
  outputs.forEach((output) => {
    output.tokens = [];
    output.count = 0;
  });
}

/**
 * Add: Add values from inputs, output to first output
 * Reads from frozen snapshot, marks all referenced tokens for consumption
 */
function executeAdd(
  activation: ArithmeticActivation,
  snapshot: InputSnapshot,
  outputs: any[]
): void {
  if (activation.inputs.length < 2) {
    throw new Error('Add operation requires at least 2 inputs');
  }

  if (outputs.length === 0) {
    throw new Error('Add operation requires at least one output');
  }

  const frozenInputs = snapshot.frozenInputs;
  let result = 0;
  let firstTokenType: 'integer' | 'float' = 'integer';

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
    const tokenIndex = inputRef.tokenIndex ?? 0;

    if (tokenIndex < 0 || tokenIndex >= place.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${place.name} (has ${place.tokens.length} tokens)`
      );
    }

    const token = place.tokens[tokenIndex];
    const value = token.value;

    if (typeof value !== 'number') {
      throw new Error(
        `Add operation requires numeric tokens, got ${typeof value} in ${place.name}[${tokenIndex}]`
      );
    }

    result += value;

    // Track first token type for output
    if (i === 0) {
      firstTokenType = token.type as 'integer' | 'float';
    }

    // Mark for consumption
    markForConsumption(snapshot, inputRef.number, tokenIndex);
  }

  // Output to first output place
  const outputPlace = outputs[0];
  const resultToken: Token = { type: firstTokenType, value: result };
  outputPlace.tokens.push(resultToken);
  outputPlace.count = outputPlace.tokens.length;
}

/**
 * Sub: Subtract values from inputs (first - rest), output to first output
 * Reads from frozen snapshot, marks all referenced tokens for consumption
 */
function executeSub(
  activation: ArithmeticActivation,
  snapshot: InputSnapshot,
  outputs: any[]
): void {
  if (activation.inputs.length < 2) {
    throw new Error('Sub operation requires at least 2 inputs');
  }

  if (outputs.length === 0) {
    throw new Error('Sub operation requires at least one output');
  }

  const frozenInputs = snapshot.frozenInputs;
  let result = 0;
  let firstTokenType: 'integer' | 'float' = 'integer';

  // Read all values from frozen snapshot
  for (let i = 0; i < activation.inputs.length; i++) {
    const inputRef = activation.inputs[i];
    const inputIndex = inputRef.number - 1;

    if (inputIndex < 0 || inputIndex >= frozenInputs.length) {
      throw new Error(
        `Invalid input reference: Input${inputRef.number} (have ${frozenInputs.length} inputs)`
      );
    }

    const place = frozenInputs[inputIndex];
    const tokenIndex = inputRef.tokenIndex ?? 0;

    if (tokenIndex < 0 || tokenIndex >= place.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${place.name} (has ${place.tokens.length} tokens)`
      );
    }

    const token = place.tokens[tokenIndex];
    const value = token.value;

    if (typeof value !== 'number') {
      throw new Error(
        `Sub operation requires numeric tokens, got ${typeof value} in ${place.name}[${tokenIndex}]`
      );
    }

    if (i === 0) {
      result = value;
      firstTokenType = token.type as 'integer' | 'float';
    } else {
      result -= value;
    }

    // Mark for consumption
    markForConsumption(snapshot, inputRef.number, tokenIndex);
  }

  // Output to first output place
  const outputPlace = outputs[0];
  const resultToken: Token = { type: firstTokenType, value: result };
  outputPlace.tokens.push(resultToken);
  outputPlace.count = outputPlace.tokens.length;
}

/**
 * Multiply: Multiply values from inputs, output to first output
 * Reads from frozen snapshot, marks all referenced tokens for consumption
 */
function executeMultiply(
  activation: ArithmeticActivation,
  snapshot: InputSnapshot,
  outputs: any[]
): void {
  if (activation.inputs.length < 2) {
    throw new Error('Multiply operation requires at least 2 inputs');
  }

  if (outputs.length === 0) {
    throw new Error('Multiply operation requires at least one output');
  }

  const frozenInputs = snapshot.frozenInputs;
  let result = 1;
  let firstTokenType: 'integer' | 'float' = 'integer';

  // Read all values from frozen snapshot
  for (let i = 0; i < activation.inputs.length; i++) {
    const inputRef = activation.inputs[i];
    const inputIndex = inputRef.number - 1;

    if (inputIndex < 0 || inputIndex >= frozenInputs.length) {
      throw new Error(
        `Invalid input reference: Input${inputRef.number} (have ${frozenInputs.length} inputs)`
      );
    }

    const place = frozenInputs[inputIndex];
    const tokenIndex = inputRef.tokenIndex ?? 0;

    if (tokenIndex < 0 || tokenIndex >= place.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${place.name} (has ${place.tokens.length} tokens)`
      );
    }

    const token = place.tokens[tokenIndex];
    const value = token.value;

    if (typeof value !== 'number') {
      throw new Error(
        `Multiply operation requires numeric tokens, got ${typeof value} in ${place.name}[${tokenIndex}]`
      );
    }

    result *= value;

    // Track first token type for output
    if (i === 0) {
      firstTokenType = token.type as 'integer' | 'float';
    }

    // Mark for consumption
    markForConsumption(snapshot, inputRef.number, tokenIndex);
  }

  // Output to first output place
  const outputPlace = outputs[0];
  const resultToken: Token = { type: firstTokenType, value: result };
  outputPlace.tokens.push(resultToken);
  outputPlace.count = outputPlace.tokens.length;
}

/**
 * SendOverNetwork: Send tokens from input to another Petri net via BroadcastChannel
 * Reads from frozen snapshot, marks tokens for consumption
 */
function executeSendOverNetwork(
  activation: SendOverNetworkActivation,
  snapshot: InputSnapshot,
  context?: ExecutionContext
): void {
  // Validate context availability
  if (!context?.sendMessage || !context?.netId) {
    throw new Error(
      'SendOverNetwork requires execution context with sendMessage and netId'
    );
  }

  const inputNumber = activation.input.number;
  const inputIndex = inputNumber - 1;
  const frozenInputs = snapshot.frozenInputs;

  if (inputIndex < 0 || inputIndex >= frozenInputs.length) {
    throw new Error(
      `Invalid input reference: Input${inputNumber} (have ${frozenInputs.length} inputs)`
    );
  }

  const inputPlace = frozenInputs[inputIndex];

  // Determine which tokens to send
  let tokensToSend: Token[];
  let indicesToConsume: number[];

  if (activation.input.tokenIndex !== undefined) {
    const tokenIndex = activation.input.tokenIndex;
    if (tokenIndex < 0 || tokenIndex >= inputPlace.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    tokensToSend = [inputPlace.tokens[tokenIndex]];
    indicesToConsume = [tokenIndex];
  } else {
    tokensToSend = inputPlace.tokens;
    indicesToConsume = Array.from({ length: inputPlace.tokens.length }, (_, i) => i);
  }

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
}

/**
 * ConsumeInput: Mark tokens for consumption without producing any output
 * Reads from frozen snapshot for validation, marks for consumption
 */
function executeConsumeInput(
  activation: ConsumeInputActivation,
  snapshot: InputSnapshot
): void {
  const inputNumber = activation.input.number;
  const inputIndex = inputNumber - 1;
  const frozenInputs = snapshot.frozenInputs;

  if (inputIndex < 0 || inputIndex >= frozenInputs.length) {
    throw new Error(
      `Invalid input reference: Input${inputNumber} (have ${frozenInputs.length} inputs)`
    );
  }

  const inputPlace = frozenInputs[inputIndex];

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
}

/**
 * Deep clone a token
 */
function cloneToken(token: Token): Token {
  return JSON.parse(JSON.stringify(token));
}
