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
import { validateActivation as registryValidateActivation } from '../activations/utils';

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

  // Use registry-based validation (inputPlaces not available here, pass empty array)
  const validationErrors = registryValidateActivation(
    activation,
    inputCount,
    outputCount,
    [] // inputPlaces not available in this context
  );

  // Add error context to each validation error
  validationErrors.forEach((err) => {
    errors.push({
      ...errorContext,
      message: err.message,
    });
  });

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
