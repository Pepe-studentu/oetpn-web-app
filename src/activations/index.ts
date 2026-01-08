/**
 * Activations Module
 *
 * Central export point for the activation system.
 */

// Types
export type {
  Activation,
  ActivationType,
  MoveActivation,
  CopyActivation,
  ClearActivation,
  ArithmeticActivation,
  SendOverNetworkActivation,
  ConsumeInputActivation,
  SetCarTargetsActivation,
  InputReference,
  BaseActivation,
  ExecutionContext,
  InputSnapshot,
  ConsumptionMarker,
  FieldDefinition,
  ActivationCategory,
  ActivationRegistration,
  ActivationRegistry,
  ExecutorFn,
} from './types';

// Utilities
export {
  cloneToken,
  markForConsumption,
  markAllForConsumption,
  getTargetOutputs,
  getInputPlace,
  getTokensFromInput,
  addTokensToOutput,
} from './types';

// Registry
export {
  activationRegistry,
  getActivationTypes,
  getActivationsByCategory,
  requiresNumericInputs,
} from './registry';

// Executors (for direct use if needed)
export {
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
