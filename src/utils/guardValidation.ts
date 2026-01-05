/**
 * Guard Validation for OETPN Petri Nets
 *
 * Validates guard configurations to ensure:
 * - Conditions are not empty
 * - Input references ($1, $2, etc.) are valid
 * - Activations have valid input references
 * - Arithmetic operations have sufficient inputs
 */

import type { Guard, Activation } from '../models/guards';
import type { PetriNet } from '../models/petriNet';

export interface GuardValidationError {
  transitionId: string;
  transitionName: string;
  guardId: string;
  field: string;
  message: string;
}

/**
 * Validate all guards in a Petri net
 *
 * @param net - The Petri net to validate
 * @returns Array of validation errors (empty if valid)
 */
export function validateGuards(net: PetriNet): GuardValidationError[] {
  const errors: GuardValidationError[] = [];

  for (const transition of net.transitions) {
    // Find input and output arcs for this transition
    const inputArcs = net.arcs
      .filter((arc): boolean => arc.to === transition.id)
      .sort((a, b): number => a.priority - b.priority);
    const outputArcs = net.arcs.filter((arc): boolean => arc.from === transition.id);

    // Validate each guard
    for (const guard of transition.guards || []) {
      const guardErrors = validateGuard(
        guard,
        transition,
        inputArcs.length,
        outputArcs.length
      );
      errors.push(...guardErrors);
    }
  }

  return errors;
}

/**
 * Validate a single guard
 */
function validateGuard(
  guard: Guard,
  transition: any,
  inputCount: number,
  outputCount: number
): GuardValidationError[] {
  const errors: GuardValidationError[] = [];

  // Validate condition
  if (!guard.condition?.text?.trim()) {
    errors.push({
      transitionId: transition.id,
      transitionName: transition.name,
      guardId: guard.id,
      field: 'condition',
      message: 'Condition text cannot be empty',
    });
  } else {
    // Validate condition references ($1, $2, etc.)
    const conditionRefs = extractPlaceReferences(guard.condition.text);
    for (const ref of conditionRefs) {
      if (ref < 1 || ref > inputCount) {
        errors.push({
          transitionId: transition.id,
          transitionName: transition.name,
          guardId: guard.id,
          field: 'condition',
          message: `Reference $${ref} invalid: transition ${transition.name} has ${inputCount} inputs (valid range $1-$${inputCount})`,
        });
      }
    }
  }

  // Validate activations
  if (!guard.activations || guard.activations.length === 0) {
    errors.push({
      transitionId: transition.id,
      transitionName: transition.name,
      guardId: guard.id,
      field: 'activations',
      message: 'Guard must have at least one activation',
    });
  } else {
    // Validate each activation
    for (const activation of guard.activations) {
      const activationErrors = validateActivation(
        activation,
        inputCount,
        outputCount,
        transition,
        guard
      );
      errors.push(...activationErrors);
    }
  }

  return errors;
}

/**
 * Validate a single activation
 */
function validateActivation(
  activation: Activation,
  inputCount: number,
  outputCount: number,
  transition: any,
  guard: Guard
): GuardValidationError[] {
  const errors: GuardValidationError[] = [];

  const errorContext = {
    transitionId: transition.id,
    transitionName: transition.name,
    guardId: guard.id,
    field: `activation.${activation.id}`,
  };

  switch (activation.type) {
    case 'Move':
    case 'Copy':
      // Validate input reference
      const inputRef = activation.input;
      if (inputRef.number < 1 || inputRef.number > inputCount) {
        errors.push({
          ...errorContext,
          message: `${activation.type}: Input${inputRef.number} invalid (transition ${transition.name} has ${inputCount} inputs)`,
        });
      }
      break;

    case 'ConsumeInput':
      // Validate input reference
      const consumeInputRef = activation.input;
      if (consumeInputRef.number < 1 || consumeInputRef.number > inputCount) {
        errors.push({
          ...errorContext,
          message: `ConsumeInput: Input${consumeInputRef.number} invalid (transition ${transition.name} has ${inputCount} inputs)`,
        });
      }
      break;

    case 'Add':
    case 'Sub':
    case 'Multiply':
      // Validate sufficient inputs
      if (activation.inputs.length < 2) {
        errors.push({
          ...errorContext,
          message: `${activation.type}: requires at least 2 inputs (has ${activation.inputs.length})`,
        });
      }

      // Validate each input reference
      for (let i = 0; i < activation.inputs.length; i++) {
        const inputRef = activation.inputs[i];
        if (inputRef.number < 1 || inputRef.number > inputCount) {
          errors.push({
            ...errorContext,
            message: `${activation.type}: Input${inputRef.number} invalid at position ${i + 1} (transition ${transition.name} has ${inputCount} inputs)`,
          });
        }
      }

      // Validate at least one output
      if (outputCount === 0) {
        errors.push({
          ...errorContext,
          message: `${activation.type}: requires at least one output (transition ${transition.name} has ${outputCount} outputs)`,
        });
      }
      break;

    case 'Clear':
      // No additional validation needed for Clear
      break;

    case 'SendOverNetwork':
      // Validate input reference
      const sendInputRef = (activation as any).input;
      if (sendInputRef.number < 1 || sendInputRef.number > inputCount) {
        errors.push({
          ...errorContext,
          message: `SendOverNetwork: Input${sendInputRef.number} invalid (transition ${transition.name} has ${inputCount} inputs)`,
        });
      }
      break;

    default:
      errors.push({
        ...errorContext,
        message: `Unknown activation type: ${(activation as any).type}`,
      });
  }

  return errors;
}

/**
 * Extract all place references ($1, $2, etc.) from a condition text
 *
 * @param conditionText - The condition text to parse
 * @returns Array of input numbers referenced (1-based)
 */
function extractPlaceReferences(conditionText: string): number[] {
  const regex = /\$(\d+)/g;
  const references: number[] = [];
  let match;

  while ((match = regex.exec(conditionText)) !== null) {
    const inputNumber = parseInt(match[1], 10);
    if (!references.includes(inputNumber)) {
      references.push(inputNumber);
    }
  }

  return references.sort((a, b) => a - b);
}
