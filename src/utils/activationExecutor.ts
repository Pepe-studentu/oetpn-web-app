/**
 * Activation Executor for OETPN Guards
 *
 * Executes activation operations when guard conditions are met.
 * Supports:
 * - Move: Remove tokens from input, clone to ALL outputs (with FIFO overflow)
 * - Copy: Copy tokens from input to ALL outputs (without removing)
 * - Clear: Remove all tokens from ALL outputs
 * - Add: Add values from inputs, output to first output
 * - Sub: Subtract values from inputs, output to first output
 *
 * FIFO Overflow Semantics:
 * When Move/Copy operations exceed output capacity, oldest tokens are removed first.
 * This supports both "push" (queue) and "write" (latest value) use cases.
 */

import type {
  Activation,
  MoveActivation,
  CopyActivation,
  ClearActivation,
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
 * Execute a single activation operation
 *
 * @param activation - The activation to execute
 * @param inputs - Input places (mutable - tokens may be removed)
 * @param outputs - Output places (mutable - tokens will be added)
 * @param context - Optional execution context (required for SendOverNetwork)
 */
export function executeActivation(
  activation: Activation,
  inputs: any[],
  outputs: any[],
  context?: ExecutionContext
): void {
  switch (activation.type) {
    case 'Move':
      executeMove(activation as MoveActivation, inputs, outputs);
      break;
    case 'Copy':
      executeCopy(activation as CopyActivation, inputs, outputs);
      break;
    case 'Clear':
      executeClear(outputs);
      break;
    case 'Add':
      executeAdd(activation as ArithmeticActivation, inputs, outputs);
      break;
    case 'Sub':
      executeSub(activation as ArithmeticActivation, inputs, outputs);
      break;
    case 'SendOverNetwork':
      executeSendOverNetwork(
        activation as SendOverNetworkActivation,
        inputs,
        context
      );
      break;
    case 'ConsumeInput':
      executeConsumeInput(activation as ConsumeInputActivation, inputs);
      break;
    default:
      throw new Error(`Unknown activation type: ${(activation as any).type}`);
  }
}

/**
 * Move: Remove tokens from input, clone to ALL outputs with FIFO overflow
 *
 * IMPORTANT: Move clones tokens to ALL output places (fundamental Petri net behavior).
 *
 * Features:
 * - Selective consumption: count parameter moves only N tokens, rest stay in input
 * - FIFO overflow: When output exceeds capacity, oldest tokens removed first
 * - Use cases:
 *   - Push (cars in queue): Capacity enforced, overflow rejected via FIFO
 *   - Write (sensor values): Capacity=1 keeps only latest value
 *
 * @param activation.count - Optional: move only N tokens (undefined = move all)
 */
function executeMove(
  activation: MoveActivation,
  inputs: any[],
  outputs: any[]
): void {
  const inputIndex = activation.input.number - 1;

  if (inputIndex < 0 || inputIndex >= inputs.length) {
    throw new Error(
      `Invalid input reference: Input${activation.input.number} (have ${inputs.length} inputs)`
    );
  }

  const inputPlace = inputs[inputIndex];
  const count = activation.count ?? inputPlace.tokens.length;

  if (count > inputPlace.tokens.length) {
    throw new Error(
      `Cannot move ${count} tokens from ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
    );
  }

  // Handle token index if specified
  let tokensToMove: Token[];
  if (activation.input.tokenIndex !== undefined) {
    const tokenIndex = activation.input.tokenIndex;
    if (tokenIndex < 0 || tokenIndex >= inputPlace.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    tokensToMove = inputPlace.tokens.splice(tokenIndex, 1);
  } else {
    // Remove tokens from input (from beginning)
    tokensToMove = inputPlace.tokens.splice(0, count);
  }

  // Update count
  inputPlace.count = inputPlace.tokens.length;

  // IMPORTANT: Clone tokens to ALL output places
  // This is fundamental Petri net behavior - one transition can write to multiple places
  outputs.forEach((output) => {
    const clonedTokens = tokensToMove.map(cloneToken);
    output.tokens.push(...clonedTokens);

    // FIFO overflow: If capacity exceeded, remove oldest tokens first
    if (output.capacity !== undefined && output.tokens.length > output.capacity) {
      const overflow = output.tokens.length - output.capacity;
      output.tokens.splice(0, overflow); // Remove oldest (from beginning)
    }

    output.count = output.tokens.length;
  });
}

/**
 * Copy: Copy tokens from input to ALL outputs without removing from input
 */
function executeCopy(
  activation: CopyActivation,
  inputs: any[],
  outputs: any[]
): void {
  const inputIndex = activation.input.number - 1;

  if (inputIndex < 0 || inputIndex >= inputs.length) {
    throw new Error(
      `Invalid input reference: Input${activation.input.number} (have ${inputs.length} inputs)`
    );
  }

  const inputPlace = inputs[inputIndex];

  // Handle token index if specified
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
    // Copy all tokens
    tokensToCopy = inputPlace.tokens;
  }

  // Clone to ALL outputs (without removing from input)
  outputs.forEach((output) => {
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
 * CONSUMES: All tokens used in the addition
 */
function executeAdd(
  activation: ArithmeticActivation,
  inputs: any[],
  outputs: any[]
): void {
  if (activation.inputs.length < 2) {
    throw new Error('Add operation requires at least 2 inputs');
  }

  if (outputs.length === 0) {
    throw new Error('Add operation requires at least one output');
  }

  let result = 0;
  const tokensToConsume: Array<{ inputIndex: number; tokenIndex: number }> = [];

  // First pass: validate and collect data
  for (const inputRef of activation.inputs) {
    const inputIndex = inputRef.number - 1;

    if (inputIndex < 0 || inputIndex >= inputs.length) {
      throw new Error(
        `Invalid input reference: Input${inputRef.number} (have ${inputs.length} inputs)`
      );
    }

    const place = inputs[inputIndex];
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
    tokensToConsume.push({ inputIndex, tokenIndex });
  }

  // Output to first output place
  const outputPlace = outputs[0];

  // Determine output token type from first input
  const firstInputIndex = activation.inputs[0].number - 1;
  const firstPlace = inputs[firstInputIndex];
  const firstTokenIndex = activation.inputs[0].tokenIndex ?? 0;
  const firstToken = firstPlace.tokens[firstTokenIndex];

  const resultToken: Token = {
    type: firstToken.type as 'integer' | 'float',
    value: result,
  };

  outputPlace.tokens.push(resultToken);
  outputPlace.count = outputPlace.tokens.length;

  // Second pass: deduplicate tokens (same token referenced multiple times)
  // and consume them (in reverse order within each input to avoid shifting)
  const uniqueTokens = new Map<string, { inputIndex: number; tokenIndex: number }>();
  for (const token of tokensToConsume) {
    const key = `${token.inputIndex}-${token.tokenIndex}`;
    uniqueTokens.set(key, token);
  }

  const consumeByInput = new Map<number, number[]>();
  for (const { inputIndex, tokenIndex } of uniqueTokens.values()) {
    if (!consumeByInput.has(inputIndex)) {
      consumeByInput.set(inputIndex, []);
    }
    consumeByInput.get(inputIndex)!.push(tokenIndex);
  }

  for (const [inputIndex, tokenIndices] of consumeByInput) {
    // Sort indices in descending order to avoid shifting issues
    tokenIndices.sort((a, b) => b - a);
    for (const tokenIndex of tokenIndices) {
      inputs[inputIndex].tokens.splice(tokenIndex, 1);
    }
    inputs[inputIndex].count = inputs[inputIndex].tokens.length;
  }
}

/**
 * Sub: Subtract values from inputs (sequential), output to first output
 * First input minus all subsequent inputs
 * CONSUMES: All tokens used in the subtraction
 */
function executeSub(
  activation: ArithmeticActivation,
  inputs: any[],
  outputs: any[]
): void {
  if (activation.inputs.length < 2) {
    throw new Error('Sub operation requires at least 2 inputs');
  }

  if (outputs.length === 0) {
    throw new Error('Sub operation requires at least one output');
  }

  const tokensToConsume: Array<{ inputIndex: number; tokenIndex: number }> = [];

  // Start with first input value
  const firstInputRef = activation.inputs[0];
  const firstInputIndex = firstInputRef.number - 1;

  if (firstInputIndex < 0 || firstInputIndex >= inputs.length) {
    throw new Error(
      `Invalid input reference: Input${firstInputRef.number} (have ${inputs.length} inputs)`
    );
  }

  const firstPlace = inputs[firstInputIndex];
  const firstTokenIndex = firstInputRef.tokenIndex ?? 0;

  if (firstTokenIndex < 0 || firstTokenIndex >= firstPlace.tokens.length) {
    throw new Error(
      `Cannot access token [${firstTokenIndex}] in ${firstPlace.name} (has ${firstPlace.tokens.length} tokens)`
    );
  }

  const firstToken = firstPlace.tokens[firstTokenIndex];
  let result = firstToken.value;

  if (typeof result !== 'number') {
    throw new Error(
      `Sub operation requires numeric tokens, got ${typeof result} in ${firstPlace.name}[${firstTokenIndex}]`
    );
  }

  tokensToConsume.push({ inputIndex: firstInputIndex, tokenIndex: firstTokenIndex });

  // Subtract remaining inputs
  for (let i = 1; i < activation.inputs.length; i++) {
    const inputRef = activation.inputs[i];
    const inputIndex = inputRef.number - 1;

    if (inputIndex < 0 || inputIndex >= inputs.length) {
      throw new Error(
        `Invalid input reference: Input${inputRef.number} (have ${inputs.length} inputs)`
      );
    }

    const place = inputs[inputIndex];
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

    result -= value;
    tokensToConsume.push({ inputIndex, tokenIndex });
  }

  // Output to first output place
  const outputPlace = outputs[0];

  const resultToken: Token = {
    type: firstToken.type as 'integer' | 'float',
    value: result,
  };

  outputPlace.tokens.push(resultToken);
  outputPlace.count = outputPlace.tokens.length;

  // Deduplicate tokens (same token referenced multiple times)
  // and consume them (in reverse order within each input to avoid shifting)
  const uniqueTokens = new Map<string, { inputIndex: number; tokenIndex: number }>();
  for (const token of tokensToConsume) {
    const key = `${token.inputIndex}-${token.tokenIndex}`;
    uniqueTokens.set(key, token);
  }

  const consumeByInput = new Map<number, number[]>();
  for (const { inputIndex, tokenIndex } of uniqueTokens.values()) {
    if (!consumeByInput.has(inputIndex)) {
      consumeByInput.set(inputIndex, []);
    }
    consumeByInput.get(inputIndex)!.push(tokenIndex);
  }

  for (const [inputIndex, tokenIndices] of consumeByInput) {
    // Sort indices in descending order to avoid shifting issues
    tokenIndices.sort((a, b) => b - a);
    for (const tokenIndex of tokenIndices) {
      inputs[inputIndex].tokens.splice(tokenIndex, 1);
    }
    inputs[inputIndex].count = inputs[inputIndex].tokens.length;
  }
}

/**
 * SendOverNetwork: Send tokens from input to another Petri net via BroadcastChannel
 *
 * Steps (per DOMAIN_LOGIC.md):
 * 1. Read tokens from input place
 * 2. Clone tokens to avoid mutation
 * 3. Serialize and send via BroadcastChannel
 * 4. Tokens consumed (removed from input)
 *
 * Note: Each token sent as separate message (matches NetworkMessage format)
 */
function executeSendOverNetwork(
  activation: SendOverNetworkActivation,
  inputs: any[],
  context?: ExecutionContext
): void {
  // Validate context availability
  if (!context?.sendMessage || !context?.netId) {
    throw new Error(
      'SendOverNetwork requires execution context with sendMessage and netId'
    );
  }

  const inputIndex = activation.input.number - 1;

  if (inputIndex < 0 || inputIndex >= inputs.length) {
    throw new Error(
      `Invalid input reference: Input${activation.input.number} (have ${inputs.length} inputs)`
    );
  }

  const inputPlace = inputs[inputIndex];

  // Extract tokens to send
  let tokensToSend: Token[];
  if (activation.input.tokenIndex !== undefined) {
    // Send specific token
    const tokenIndex = activation.input.tokenIndex;
    if (tokenIndex < 0 || tokenIndex >= inputPlace.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    tokensToSend = inputPlace.tokens.splice(tokenIndex, 1);
  } else {
    // Send all tokens
    tokensToSend = inputPlace.tokens.splice(0, inputPlace.tokens.length);
  }

  // Update input place count
  inputPlace.count = inputPlace.tokens.length;

  // Send each token as separate message
  tokensToSend.forEach((token) => {
    // Clone token to avoid reference issues
    const clonedToken = cloneToken(token);

    // Send message (non-null assertion safe because we validated context above)
    context.sendMessage!({
      targetNet: activation.targetNet,
      targetPlace: activation.targetPlace,
      dataType: clonedToken.type,
      data: clonedToken.value, // Only send value, not full Token object
    });

    console.log(
      `[SendOverNetwork] Sent ${clonedToken.type} token from ${inputPlace.name} to ${activation.targetNet}/${activation.targetPlace}`
    );
  });

  // Tokens consumed (already removed via splice)
}

/**
 * ConsumeInput: Consume (remove) tokens from input without producing any output
 *
 * Simple operation for cleaning up input tokens.
 * Tokens are permanently removed from the input place.
 */
function executeConsumeInput(
  activation: ConsumeInputActivation,
  inputs: any[]
): void {
  const inputIndex = activation.input.number - 1;

  if (inputIndex < 0 || inputIndex >= inputs.length) {
    throw new Error(
      `Invalid input reference: Input${activation.input.number} (have ${inputs.length} inputs)`
    );
  }

  const inputPlace = inputs[inputIndex];

  // Remove tokens from input
  if (activation.input.tokenIndex !== undefined) {
    // Remove specific token
    const tokenIndex = activation.input.tokenIndex;
    if (tokenIndex < 0 || tokenIndex >= inputPlace.tokens.length) {
      throw new Error(
        `Cannot access token [${tokenIndex}] in ${inputPlace.name} (has ${inputPlace.tokens.length} tokens)`
      );
    }
    inputPlace.tokens.splice(tokenIndex, 1);
  } else {
    // Remove all tokens
    inputPlace.tokens = [];
  }

  // Update input place count
  inputPlace.count = inputPlace.tokens.length;
}

/**
 * Deep clone a token
 */
function cloneToken(token: Token): Token {
  return JSON.parse(JSON.stringify(token));
}
