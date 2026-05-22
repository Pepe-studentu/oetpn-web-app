/**
 * Activations Module — central export point.
 */

export type {
  Activation,
  ActivationType,
  MoveActivation,
  CopyActivation,
  ClearActivation,
  ExpressionActivation,
  SendOverNetworkActivation,
  ConsumeInputActivation,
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

export {
  cloneToken,
  markForConsumption,
  markAllForConsumption,
  getTargetOutputs,
  getInputPlace,
  getTokensFromInput,
  addTokensToOutput,
} from './types';

export {
  activationRegistry,
  getActivationTypes,
  getActivationsByCategory,
  requiresNumericInputs,
} from './registry';

export {
  executeMove,
  executeCopy,
  executeConsumeInput,
  executeClear,
  executeSendOverNetwork,
  executeExpression,
} from './executors';
