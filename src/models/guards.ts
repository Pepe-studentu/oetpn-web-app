/**
 * Guards Data Model for OETPN Petri Nets
 *
 * This module defines the complete type system for guards (conditions and activations).
 * Guards determine when transitions can fire and what operations they perform.
 *
 * ACTIVATION TYPES: Now imported from src/activations/ module.
 * This file re-exports them for backward compatibility.
 */

// ============================================================================
// Re-export Activation Types from activations module
// ============================================================================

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
} from '../activations';

// ============================================================================
// AST Node Types (for parsed condition expressions)
// ============================================================================

/**
 * Base interface for all AST nodes
 */
export interface ASTNode {
  type: string;
}

/**
 * Numeric literal: 42, 3.14, -5.0
 */
export interface NumberLiteral extends ASTNode {
  type: 'NumberLiteral';
  value: number;
}

/**
 * String literal: "hello", 'world'
 */
export interface StringLiteral extends ASTNode {
  type: 'StringLiteral';
  value: string;
}

/**
 * Boolean literal: true, false
 */
export interface BooleanLiteral extends ASTNode {
  type: 'BooleanLiteral';
  value: boolean;
}

/**
 * Place reference: $1, $2, $3
 * References input places by their arc priority number
 */
export interface PlaceReference extends ASTNode {
  type: 'PlaceReference';
  inputNumber: number; // 1-based (Input1 = 1, Input2 = 2)
}

/**
 * Token access: $1[0], $2[5]
 * Accesses a specific token by index in a place
 */
export interface TokenAccess extends ASTNode {
  type: 'TokenAccess';
  place: PlaceReference;
  index: number; // 0-based token index
}

/**
 * Property access: $1.count, $1[0].model, $2.hasCarForMe
 * Accesses properties on places or tokens
 */
export interface PropertyAccess extends ASTNode {
  type: 'PropertyAccess';
  object: PlaceReference | TokenAccess;
  property: string; // 'count', 'hasCarForMe', 'model', 'isBus', etc.
}

/**
 * Binary operation: +, -, *, /, %, >, <, ==, !=, >=, <=, &&, ||
 */
export interface BinaryOperation extends ASTNode {
  type: 'BinaryOperation';
  operator: string;
  left: Expression;
  right: Expression;
}

/**
 * Unary operation: !
 */
export interface UnaryOperation extends ASTNode {
  type: 'UnaryOperation';
  operator: '!';
  operand: Expression;
}

/**
 * Union type for all expression nodes
 */
export type Expression =
  | NumberLiteral
  | StringLiteral
  | BooleanLiteral
  | PlaceReference
  | TokenAccess
  | PropertyAccess
  | BinaryOperation
  | UnaryOperation;

// ============================================================================
// Condition Definition
// ============================================================================

/**
 * Condition: text-based expression that evaluates to boolean
 * Examples: "$1.count > 0", "$1[0] > 5.5 && $2.hasCarForMe"
 */
export interface Condition {
  id: string;
  text: string;
  ast: Expression | null;
  parseError?: string;
}

// ============================================================================
// Guard Definition
// ============================================================================

import type { Activation, ArithmeticActivation } from '../activations';

/**
 * Guard Mapping: IF condition THEN activations
 */
export interface Guard {
  id: string;
  condition: Condition;
  activations: Activation[];
  description?: string;
}

// ============================================================================
// Runtime Evaluation Context
// ============================================================================

/**
 * Context provided to condition evaluator at runtime
 */
export interface EvaluationContext {
  inputs: {
    id: string;
    name: string;
    type: string;
    tokens: any[];
    count: number;
    hasCarForMe?: boolean;
  }[];
  transition: {
    id: string;
    name: string;
    tags: string[];
  };
  /** Matched car target for consumption (set when hasCarForMe evaluates to true) */
  matchedCarTarget?: string;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create the default guard for new transitions
 */
export function createDefaultGuard(inputCount: number = 0): Guard {
  let conditionText: string;
  if (inputCount <= 0) {
    conditionText = '$1.count > 0';
  } else {
    const conditions = Array.from({ length: inputCount }, (_, i) =>
      `$${i + 1}.count > 0`
    );
    conditionText = conditions.join(' && ');
  }

  return {
    id: `guard-${Date.now()}`,
    condition: {
      id: `cond-${Date.now()}`,
      text: conditionText,
      ast: null,
    },
    activations: [
      {
        id: `act-${Date.now()}`,
        type: 'Move',
        input: { type: 'input', number: 1, tokenIndex: 0 },
        count: 1,
      },
    ],
    description: 'Default: move first token from Input1 to all outputs',
  };
}

/**
 * Determine which input numbers are consumed by a guard's activations
 */
export function getConsumedInputs(guard: Guard): Set<number> {
  const consumed = new Set<number>();

  guard.activations.forEach((activation) => {
    if (activation.type === 'Move' || activation.type === 'SendOverNetwork' || activation.type === 'ConsumeInput') {
      consumed.add((activation as any).input.number);
    } else if (activation.type === 'Add' || activation.type === 'Sub' || activation.type === 'Multiply') {
      const arithActivation = activation as ArithmeticActivation;
      arithActivation.inputs.forEach((input) => {
        consumed.add(input.number);
      });
    }
    // Copy does NOT consume
    // Clear does not consume inputs
  });

  return consumed;
}
