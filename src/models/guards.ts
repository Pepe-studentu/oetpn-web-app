/**
 * Guards Data Model for OETPN Petri Nets
 *
 * Defines the guard / condition / activation type system.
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
  ExpressionActivation,
  SendOverNetworkActivation,
  ConsumeInputActivation,
  InputReference,
  BaseActivation,
} from '../activations';

import { getConsumedInputNumbers } from '../activations/utils';

// ============================================================================
// AST Node Types (for parsed expressions — guards AND activations)
// ============================================================================

export interface ASTNode {
  type: string;
  /**
   * Optional source span of the node's identifying token (a property/method/
   * function name, or a $N/$outN reference). Set by the parser; used by the
   * editor to underline semantic diagnostics at the exact spot.
   */
  from?: number;
  to?: number;
}

export interface NumberLiteral extends ASTNode {
  type: 'NumberLiteral';
  value: number;
}

export interface StringLiteral extends ASTNode {
  type: 'StringLiteral';
  value: string;
}

export interface BooleanLiteral extends ASTNode {
  type: 'BooleanLiteral';
  value: boolean;
}

/** Input place reference: $1, $2, $3 (1-based by arc priority). */
export interface PlaceReference extends ASTNode {
  type: 'PlaceReference';
  inputNumber: number;
}

/** Output reference: $out1, $out2 — only legal as the LHS of an OutputAssignment. */
export interface OutputReference extends ASTNode {
  type: 'OutputReference';
  outputNumber: number;
}

/** Transition tags reference: $t — the firing transition's tags (string array). */
export interface TransitionTagsReference extends ASTNode {
  type: 'TransitionTagsReference';
}

/** Specific token by index: $1[0], $2[5]. */
export interface TokenAccess extends ASTNode {
  type: 'TokenAccess';
  place: PlaceReference;
  index: number;
}

/**
 * Property access: $1.count, $1[0].pos.x, gcd(a,b).foo
 * `object` is now any expression so chains work.
 */
export interface PropertyAccess extends ASTNode {
  type: 'PropertyAccess';
  object: Expression;
  property: string;
}

/**
 * Method call: $1[0].distance($2[0]), $1[0].isForMe($t)
 */
export interface MethodCall extends ASTNode {
  type: 'MethodCall';
  object: Expression;
  method: string;
  args: Expression[];
}

/**
 * Free function call: gcd($1[0], $2[0]), len($1[0])
 * Resolved through the function registry (src/mods/stdlib/).
 */
export interface FunctionCall extends ASTNode {
  type: 'FunctionCall';
  name: string;
  args: Expression[];
}

export interface BinaryOperation extends ASTNode {
  type: 'BinaryOperation';
  operator: string;
  left: Expression;
  right: Expression;
}

export interface UnaryOperation extends ASTNode {
  type: 'UnaryOperation';
  operator: '!' | '-';
  operand: Expression;
}

/** Any value-producing expression. */
export type Expression =
  | NumberLiteral
  | StringLiteral
  | BooleanLiteral
  | PlaceReference
  | TransitionTagsReference
  | TokenAccess
  | PropertyAccess
  | MethodCall
  | FunctionCall
  | BinaryOperation
  | UnaryOperation;

// ============================================================================
// Activation Program AST (one or more statements)
// ============================================================================

/** Statement: $out1 := <expression>. Only legal inside a Program. */
export interface OutputAssignment extends ASTNode {
  type: 'OutputAssignment';
  target: OutputReference;
  value: Expression;
}

export type Statement = OutputAssignment;

/** An activation body: a sequence of $outN := <expr> assignments. */
export interface Program extends ASTNode {
  type: 'Program';
  statements: Statement[];
}

// ============================================================================
// Condition Definition
// ============================================================================

/**
 * Condition: text-based expression that evaluates to boolean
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

import type { Activation } from '../activations';

export interface Guard {
  id: string;
  condition: Condition;
  activations: Activation[];
  description?: string;
}

// ============================================================================
// Runtime Evaluation Context
// ============================================================================

export interface EvaluationContext {
  inputs: {
    id: string;
    name: string;
    type: string;
    tokens: any[];
    count: number;
    capacity?: number;
  }[];
  transition: {
    id: string;
    name: string;
    tags: string[];
  };
}

/**
 * Extra context for activation expressions (Pillar B). Carries the outputs
 * so $outN assignments can deliver values back to the activation executor.
 */
export interface ProgramContext extends EvaluationContext {
  outputCount: number;
  /** Called by the evaluator for each $outN := <expr> statement. */
  writeOutput: (outputNumber: number, value: unknown) => void;
}

// ============================================================================
// Helper Functions
// ============================================================================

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

export function getConsumedInputs(guard: Guard): Set<number> {
  const consumed = new Set<number>();
  guard.activations.forEach((activation) => {
    const inputNumbers = getConsumedInputNumbers(activation);
    inputNumbers.forEach((num) => consumed.add(num));
  });
  return consumed;
}
