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
export type ActivationType = 'Move' | 'Copy' | 'Clear' | 'Add' | 'Sub' | 'Multiply' | 'SendOverNetwork' | 'ConsumeInput';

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
 * Removes tokens from input and places them in output places
 *
 * By default, outputs to ALL output places (clones tokens to each).
 * Use the optional `outputs` field to target specific outputs by their arc priority.
 */
export interface MoveActivation extends BaseActivation {
  type: 'Move';
  input: InputReference;
  count?: number; // Optional: move only N tokens (undefined = move all tokens)
  outputs?: number[]; // Optional: 1-based output numbers (undefined = all outputs)
}

/**
 * Copy Activation: Copy(Input1)
 * Copies tokens from input to output places without removing from input
 *
 * By default, outputs to ALL output places (clones tokens to each).
 * Use the optional `outputs` field to target specific outputs by their arc priority.
 */
export interface CopyActivation extends BaseActivation {
  type: 'Copy';
  input: InputReference;
  outputs?: number[]; // Optional: 1-based output numbers (undefined = all outputs)
}

/**
 * Clear Activation: Clear()
 * Clears all output places (sets tokens to empty array)
 */
export interface ClearActivation extends BaseActivation {
  type: 'Clear';
}

/**
 * Arithmetic Activation: Add(Input1[0], Input2[0]) or Sub(Input1[0], Input2[0]) or Multiply(Input1[0], Input2[0])
 * Performs arithmetic operations on token values
 * Outputs result to first output place
 */
export interface ArithmeticActivation extends BaseActivation {
  type: 'Add' | 'Sub' | 'Multiply';
  inputs: InputReference[]; // Must have 2+ inputs
}

/**
 * SendOverNetwork Activation: SendOverNetwork(Input1, "TargetNet", "TargetPlace")
 * Sends tokens from input to another Petri net via BroadcastChannel (local mode)
 *
 * Tokens are consumed (removed from input) after sending.
 * Each token sent as separate NetworkMessage.
 *
 * For MVP: Local mode only (BroadcastChannel).
 * Network mode (WebSocket) will be added later.
 */
export interface SendOverNetworkActivation extends BaseActivation {
  type: 'SendOverNetwork';
  input: InputReference;
  targetNet: string; // Target network ID (e.g., "Controller2")
  targetPlace: string; // Target place name (e.g., "temp_in")
  serverUrl?: string; // For future network mode (not used in MVP)
}

/**
 * ConsumeInput Activation: ConsumeInput(Input1)
 * Consumes (removes) tokens from the specified input place without producing any output.
 * Simple one-to-nothing operation for cleaning up input tokens.
 */
export interface ConsumeInputActivation extends BaseActivation {
  type: 'ConsumeInput';
  input: InputReference;
}

/**
 * Union type for all activation types
 */
export type Activation =
  | MoveActivation
  | CopyActivation
  | ClearActivation
  | ArithmeticActivation
  | SendOverNetworkActivation
  | ConsumeInputActivation;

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
 * Default behavior: 
 * - Condition: $1.count > 0 && $2.count > 0 && ... (for all inputs)
 * - Activation: Move first token from Input1 to all outputs
 *
 * The condition is dynamically generated based on inputCount.
 * If inputCount is 0, generates "$1.count > 0" as a placeholder.
 *
 * User can modify this guard through the UI.
 *
 * @param inputCount - Number of input arcs to this transition
 */
export function createDefaultGuard(inputCount: number = 0): Guard {
  // Generate condition: $1.count > 0 && $2.count > 0 && ... for all inputs
  let conditionText: string;
  if (inputCount <= 0) {
    // Placeholder when no inputs yet
    conditionText = '$1.count > 0';
  } else {
    // Generate condition for all inputs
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
      ast: null, // Will be parsed on demand
    },
    activations: [
      {
        id: `act-${Date.now()}`,
        type: 'Move',
        input: { type: 'input', number: 1, tokenIndex: 0 },
        count: 1, // Move only the first token
      } as MoveActivation,
    ],
    description: 'Default: move first token from Input1 to all outputs',
  };
}

// ============================================================================
// Helper Functions for Activation Analysis
// ============================================================================

/**
 * Determine which input numbers (arc priorities) are consumed by a guard's activations
 *
 * An input is considered "consumed" if it appears in any activation.
 * Inputs that appear ONLY in the condition but not in any activation are NOT consumed.
 *
 * IMPORTANT: Copy does NOT consume its input - it only copies tokens to outputs.
 * Therefore, Copy activations are excluded from consumption tracking.
 *
 * @param guard - The guard to analyze
 * @returns Set of 1-based input numbers that are consumed (Input1 = 1, Input2 = 2, etc.)
 */
export function getConsumedInputs(guard: Guard): Set<number> {
  const consumed = new Set<number>();

  guard.activations.forEach((activation) => {
    if (activation.type === 'Move' || activation.type === 'SendOverNetwork' || activation.type === 'ConsumeInput') {
      // These consume their input
      consumed.add((activation as any).input.number);
    } else if (activation.type === 'Add' || activation.type === 'Sub') {
      // These consume their inputs
      const arithActivation = activation as ArithmeticActivation;
      arithActivation.inputs.forEach((input) => {
        consumed.add(input.number);
      });
    }
    // Copy does NOT consume - it only copies tokens to outputs
    // Clear does not consume inputs, it clears outputs
  });

  return consumed;
}
