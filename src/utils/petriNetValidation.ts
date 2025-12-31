import type { PetriNet } from '../models/petriNet';
import { validateGuards } from './guardValidation';

export interface ValidationError {
  field: string;
  message: string;
}

/**
 * Validate a PetriNet before saving or loading
 */
export function validatePetriNet(net: PetriNet): ValidationError[] {
  const errors: ValidationError[] = [];

  // Validate netId is not empty
  if (!net.netId || net.netId.trim() === '') {
    errors.push({
      field: 'netId',
      message: 'Net ID cannot be empty',
    });
  }

  // Collect all IDs
  const placeIds = new Set<string>();
  const transitionIds = new Set<string>();
  const arcIds = new Set<string>();
  const allNodeIds = new Set<string>();

  // Validate places
  for (const place of net.places) {
    // Check for duplicate IDs
    if (placeIds.has(place.id)) {
      errors.push({
        field: `places.${place.id}`,
        message: `Duplicate place ID: ${place.id}`,
      });
    }
    placeIds.add(place.id);
    allNodeIds.add(place.id);

    // Validate capacity
    if (place.capacity !== undefined) {
      if (place.capacity < 0) {
        errors.push({
          field: `places.${place.id}.capacity`,
          message: `Place ${place.name} has negative capacity: ${place.capacity}`,
        });
      }
      if (place.capacity < place.tokens.length) {
        errors.push({
          field: `places.${place.id}.capacity`,
          message: `Place ${place.name} capacity (${place.capacity}) is less than current token count (${place.tokens.length})`,
        });
      }
    }

    // Validate tokens match place type
    for (const token of place.tokens) {
      if (token.type !== place.type) {
        errors.push({
          field: `places.${place.id}.tokens`,
          message: `Place ${place.name} type mismatch: Expected ${place.type}, found token of type ${token.type}`,
        });
      }
    }

    // Validate initial tokens match place type
    for (const token of place.initialTokens) {
      if (token.type !== place.type) {
        errors.push({
          field: `places.${place.id}.initialTokens`,
          message: `Place ${place.name} initial token type mismatch: Expected ${place.type}, found token of type ${token.type}`,
        });
      }
    }
  }

  // Validate transitions
  for (const transition of net.transitions) {
    // Check for duplicate IDs
    if (transitionIds.has(transition.id)) {
      errors.push({
        field: `transitions.${transition.id}`,
        message: `Duplicate transition ID: ${transition.id}`,
      });
    }
    transitionIds.add(transition.id);
    allNodeIds.add(transition.id);

    // Validate delay
    if (transition.delay < 0) {
      errors.push({
        field: `transitions.${transition.id}.delay`,
        message: `Transition ${transition.name} has negative delay: ${transition.delay}`,
      });
    }

    // Validate rotation
    if (![0, 45, 90, 135, 180, 225, 270, 315].includes(transition.rotation)) {
      errors.push({
        field: `transitions.${transition.id}.rotation`,
        message: `Transition ${transition.name} has invalid rotation: ${transition.rotation} (must be 0-315 in 45° increments)`,
      });
    }
  }

  // Validate arcs
  for (const arc of net.arcs) {
    // Check for duplicate IDs
    if (arcIds.has(arc.id)) {
      errors.push({
        field: `arcs.${arc.id}`,
        message: `Duplicate arc ID: ${arc.id}`,
      });
    }
    arcIds.add(arc.id);

    // Validate arc references exist
    if (!allNodeIds.has(arc.from)) {
      errors.push({
        field: `arcs.${arc.id}.from`,
        message: `Arc ${arc.id} references non-existent source: ${arc.from}`,
      });
    }

    if (!allNodeIds.has(arc.to)) {
      errors.push({
        field: `arcs.${arc.id}.to`,
        message: `Arc ${arc.id} references non-existent target: ${arc.to}`,
      });
    }

    // Validate priority
    if (arc.priority < 1) {
      errors.push({
        field: `arcs.${arc.id}.priority`,
        message: `Arc ${arc.id} has invalid priority: ${arc.priority} (must be >= 1)`,
      });
    }
  }

  // Validate guards
  const guardErrors = validateGuards(net);
  for (const guardError of guardErrors) {
    errors.push({
      field: `transitions.${guardError.transitionId}.guards.${guardError.guardId}.${guardError.field}`,
      message: guardError.message,
    });
  }

  return errors;
}
