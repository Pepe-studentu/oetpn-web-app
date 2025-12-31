/**
 * Guards Data Model for OETPN Petri Nets
 *
 * This module defines the complete type system for guards (conditions and activations).
 * Guards determine when transitions can fire and what operations they perform.
 */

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
  operator: string; // '+', '-', '*', '/', '%', '>', '<', '==', '!=', '>=', '<=', '&&', '||'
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
  id: string; // Unique identifier
  text: string; // User-entered expression text
  ast: Expression | null; // Parsed AST (null if not yet parsed or parse failed)
  parseError?: string; // Error message if parsing failed
}

// ============================================================================
// Activation Type Definitions (Core Subset)
// ============================================================================

/**
 * Available activation operation types
 */
export type ActivationType = 'Move' | 'Copy' | 'Clear' | 'Add' | 'Sub';

/**
 * Reference to an input place
 * Uses 1-based numbering matching arc priorities
 */
export interface InputReference {
  type: 'input';
  number: number; // 1-based: Input1 = 1, Input2 = 2
  tokenIndex?: number; // Optional: [0], [1], etc. (undefined = all tokens)
}

/**
 * Base interface for all activation types
 */
export interface BaseActivation {
  id: string; // Unique identifier
  type: ActivationType;
}

/**
 * Move Activation: Move(Input1) or Move(Input1, 2)
 * Removes tokens from input and places them in ALL output places
 *
 * IMPORTANT: Move outputs to ALL output places (clones tokens to each)
 * This is fundamental Petri net behavior.
 */
export interface MoveActivation extends BaseActivation {
  type: 'Move';
  input: InputReference;
  count?: number; // Optional: move only N tokens (undefined = move all tokens)
}

/**
 * Copy Activation: Copy(Input1)
 * Copies tokens from input to ALL output places without removing from input
 */
export interface CopyActivation extends BaseActivation {
  type: 'Copy';
  input: InputReference;
}

/**
 * Clear Activation: Clear()
 * Clears all output places (sets tokens to empty array)
 */
export interface ClearActivation extends BaseActivation {
  type: 'Clear';
}

/**
 * Arithmetic Activation: Add(Input1[0], Input2[0]) or Sub(Input1[0], Input2[0])
 * Performs arithmetic operations on token values
 * Outputs result to first output place
 */
export interface ArithmeticActivation extends BaseActivation {
  type: 'Add' | 'Sub';
  inputs: InputReference[]; // Must have 2+ inputs
}

/**
 * Union type for all activation types
 */
export type Activation =
  | MoveActivation
  | CopyActivation
  | ClearActivation
  | ArithmeticActivation;

// ============================================================================
// Guard Definition
// ============================================================================

/**
 * Guard Mapping: IF condition THEN activations
 *
 * Each transition can have multiple guards.
 * Guards are evaluated in order, and the first guard with a true condition wins.
 */
export interface Guard {
  id: string; // Unique identifier
  condition: Condition; // Boolean expression
  activations: Activation[]; // Operations to perform when condition is true
  description?: string; // Optional human-readable description
}

// ============================================================================
// Runtime Evaluation Context
// ============================================================================

/**
 * Context provided to condition evaluator at runtime
 * Contains actual place data and transition information
 */
export interface EvaluationContext {
  inputs: {
    id: string;
    name: string;
    type: string; // 'integer', 'float', 'string', 'boolean', 'car', 'fuzzy'
    tokens: any[]; // Array of tokens in the place
    count: number; // Convenience: tokens.length
    hasCarForMe?: boolean; // For Car-type places only
  }[];
  transition: {
    id: string;
    name: string;
    tags: string[]; // Transition tags (for Car routing)
  };
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create the default guard for new transitions
 *
 * Default behavior: IF $1.count > 0 THEN Move(Input1) to all outputs
 * This is the most basic Petri net behavior.
 *
 * User can modify this guard through the UI.
 */
export function createDefaultGuard(): Guard {
  return {
    id: `guard-${Date.now()}`,
    condition: {
      id: `cond-${Date.now()}`,
      text: '$1.count > 0',
      ast: null, // Will be parsed on demand
    },
    activations: [
      {
        id: `act-${Date.now()}`,
        type: 'Move',
        input: { type: 'input', number: 1 },
        // count undefined = move all tokens to all outputs
      } as MoveActivation,
    ],
    description: 'Default: move tokens from Input1 to all outputs',
  };
}
