/**
 * Condition Evaluator for OETPN Guards
 *
 * Evaluates parsed condition AST against runtime context to produce boolean results.
 * Supports:
 * - Place properties (.count, .hasCarForMe)
 * - Token access and properties
 * - All arithmetic and logical operators
 * - Car routing logic
 */

import type {
  ASTNode,
  Expression,
  NumberLiteral,
  StringLiteral,
  BooleanLiteral,
  PlaceReference,
  TokenAccess,
  PropertyAccess,
  BinaryOperation,
  UnaryOperation,
  EvaluationContext,
} from '../models/guards';

/**
 * Evaluate a condition expression to a boolean result
 *
 * @param ast - Parsed condition AST
 * @param context - Runtime evaluation context (input places, transition info)
 * @returns Boolean result
 * @throws Error if condition doesn't evaluate to boolean or runtime errors occur
 */
export function evaluateCondition(
  ast: Expression,
  context: EvaluationContext
): boolean {
  const result = evaluate(ast, context);

  if (typeof result !== 'boolean') {
    throw new Error(
      `Condition must evaluate to boolean, got ${typeof result}: ${result}`
    );
  }

  return result;
}

/**
 * Recursively evaluate an AST node
 */
function evaluate(node: Expression, context: EvaluationContext): any {
  switch (node.type) {
    case 'NumberLiteral':
      return (node as NumberLiteral).value;

    case 'StringLiteral':
      return (node as StringLiteral).value;

    case 'BooleanLiteral':
      return (node as BooleanLiteral).value;

    case 'PlaceReference':
      return evaluatePlaceReference(node as PlaceReference, context);

    case 'TokenAccess':
      return evaluateTokenAccess(node as TokenAccess, context);

    case 'PropertyAccess':
      return evaluatePropertyAccess(node as PropertyAccess, context);

    case 'BinaryOperation':
      return evaluateBinaryOperation(node as BinaryOperation, context);

    case 'UnaryOperation':
      return evaluateUnaryOperation(node as UnaryOperation, context);

    default:
      throw new Error(`Unknown AST node type: ${(node as any).type}`);
  }
}

/**
 * Evaluate a place reference ($1, $2, etc.)
 * Returns the place object itself
 */
function evaluatePlaceReference(
  node: PlaceReference,
  context: EvaluationContext
): any {
  const inputIndex = node.inputNumber - 1; // Convert 1-based to 0-based

  if (inputIndex < 0 || inputIndex >= context.inputs.length) {
    throw new Error(
      `Invalid input reference: $${node.inputNumber} (have ${context.inputs.length} inputs)`
    );
  }

  return context.inputs[inputIndex];
}

/**
 * Evaluate token access ($1[0], $2[5])
 * Returns the token's value for direct use in arithmetic/comparisons
 * 
 * If token doesn't exist, returns a special sentinel value that makes
 * any comparison return false, allowing the condition to fail gracefully
 * instead of throwing an error.
 */
function evaluateTokenAccess(node: TokenAccess, context: EvaluationContext): any {
  const place = evaluatePlaceReference(node.place, context);

  if (node.index < 0 || node.index >= place.tokens.length) {
    console.warn(
      `[ConditionEvaluator] Warning: Trying to access inexistent token [${node.index}] in place "${place.name}" (has ${place.count} token${place.count === 1 ? '' : 's'}). Condition will return false.`
    );
    // Return a sentinel object that will make comparisons return false
    return { __nonExistentToken: true };
  }

  const token = place.tokens[node.index];
  // Return the token's value directly for arithmetic/comparisons
  // For Car tokens, this returns the car object {model, number, color, ...}
  // For primitive tokens (float, int, string, bool), this returns the primitive value
  return token.value;
}

/**
 * Evaluate property access ($1.count, $1[0].model, etc.)
 */
function evaluatePropertyAccess(
  node: PropertyAccess,
  context: EvaluationContext
): any {
  const object = evaluate(node.object, context);

  // Place-level properties
  if (node.object.type === 'PlaceReference') {
    return evaluatePlaceProperty(object, node.property, context);
  }

  // Token-level properties
  if (node.object.type === 'TokenAccess') {
    return evaluateTokenProperty(object, node.property);
  }

  throw new Error(`Invalid property access on ${(node.object as ASTNode).type}`);
}

/**
 * Evaluate place properties (.count, .hasCarForMe)
 */
function evaluatePlaceProperty(
  place: any,
  property: string,
  context: EvaluationContext
): any {
  switch (property) {
    case 'count':
      return place.count;

    case 'hasCarForMe':
      return evaluateHasCarForMe(place, context.transition, context);

    case 'full':
      // Check if place is at capacity
      if (place.capacity === undefined) {
        return false; // No capacity means never full
      }
      return place.count >= place.capacity;

    default:
      throw new Error(`Unknown place property: ${property}`);
  }
}

/**
 * Evaluate token properties (.model, .isBus, etc. for Car tokens)
 * 
 * Returns false if the token value is a sentinel (non-existent token).
 */
function evaluateTokenProperty(tokenValue: any, property: string): any {
  // Check for sentinel value (non-existent token)
  if (typeof tokenValue === 'object' && tokenValue !== null && tokenValue.__nonExistentToken) {
    console.warn(
      `[ConditionEvaluator] Warning: Trying to access property "${property}" on inexistent token. Condition will return false.`
    );
    return false;
  }

  // tokenValue is now the unwrapped value from the token
  // For Car tokens: {model, number, color, isBus, ...}
  // For primitive tokens: the primitive value (number, string, boolean)

  // Detect Car objects by checking if they have Car-specific properties
  const isCarObject =
    typeof tokenValue === 'object' &&
    tokenValue !== null &&
    'model' in tokenValue &&
    'targets' in tokenValue;

  if (isCarObject) {
    // Car token properties
    switch (property) {
      case 'model':
        return tokenValue.model;
      case 'number':
        return tokenValue.number;
      case 'color':
        return tokenValue.color;
      case 'isBus':
        return tokenValue.isBus;
      case 'isTaxi':
        return tokenValue.isTaxi;
      case 'isPriority':
        return tokenValue.isPriority;
      case 'targets':
        return tokenValue.targets;
      default:
        throw new Error(`Unknown Car property: ${property}`);
    }
  }

  // For primitive tokens, property access doesn't make sense
  throw new Error(
    `Property ${property} not available on primitive token (use direct comparison instead)`
  );
}

/**
 * Evaluate hasCarForMe - checks if the first car in the place can pass through this transition
 *
 * Rules:
 * - If transition has no tags: any car can pass (return true if count > 0)
 * - If transition has tags: check the first car's targets array in order until we find a match
 *   - If first car has a matching target, store it in context.matchedCarTarget and return true
 *   - Otherwise (first car has no matching target), return false
 *   - Only the first car's targets are checked
 */
function evaluateHasCarForMe(place: any, transition: any, context: any): boolean {
  // Empty place - no cars available
  if (place.count === 0) {
    return false;
  }

  // Only valid for Car-type places
  if (place.type !== 'car') {
    throw new Error(
      `hasCarForMe property only valid on Car places, got ${place.type}`
    );
  }

  // Untagged transitions: any car can pass
  if (!transition.tags || transition.tags.length === 0) {
    return place.count > 0;
  }

  // Check only the first car's targets array for a match
  if (place.tokens.length > 0) {
    const firstCar = place.tokens[0].value;
    console.log('[hasCarForMe] Checking first car:', {
      carTargets: firstCar.targets,
      transitionTags: transition.tags,
      placeName: place.name
    });

    if (firstCar.targets && firstCar.targets.length > 0) {
      // Iterate through all targets of the first car to find the FIRST match
      for (const target of firstCar.targets) {
        if (transition.tags.includes(target)) {
          // Store the matched target in context for later consumption
          context.matchedCarTarget = target;
          console.log(`[hasCarForMe] MATCH FOUND! Setting matchedCarTarget to "${target}"`);
          return true;
        }
      }
      console.log('[hasCarForMe] No matching target found');
    }
  }

  return false;
}

/**
 * Evaluate binary operations (+, -, *, /, %, >, <, ==, !=, &&, ||)
 * 
 * Handles sentinel values for non-existent tokens by making any operation
 * with them return false (for comparisons) or treating them as falsy.
 */
function evaluateBinaryOperation(
  node: BinaryOperation,
  context: EvaluationContext
): any {
  const left = evaluate(node.left, context);
  const right = evaluate(node.right, context);

  // Check for sentinel values (non-existent tokens)
  const isLeftSentinel = typeof left === 'object' && left !== null && left.__nonExistentToken;
  const isRightSentinel = typeof right === 'object' && right !== null && right.__nonExistentToken;

  switch (node.operator) {
    // Arithmetic - return false if either operand is sentinel
    case '+':
    case '-':
    case '*':
    case '/':
    case '%':
      if (isLeftSentinel || isRightSentinel) {
        return false;
      }
      if (node.operator === '/') {
        if (right === 0) {
          throw new Error('Division by zero');
        }
        return left / right;
      }
      if (node.operator === '%') {
        if (right === 0) {
          throw new Error('Modulo by zero');
        }
        return left % right;
      }
      if (node.operator === '+') return left + right;
      if (node.operator === '-') return left - right;
      if (node.operator === '*') return left * right;
      break;

    // Comparison - return false if either operand is sentinel
    case '>':
    case '<':
    case '>=':
    case '<=':
    case '==':
    case '!=':
      if (isLeftSentinel || isRightSentinel) {
        // For != operator with sentinels, return true (they don't match anything)
        // For all other comparisons, return false
        return node.operator === '!=';
      }
      if (node.operator === '>') return left > right;
      if (node.operator === '<') return left < right;
      if (node.operator === '>=') return left >= right;
      if (node.operator === '<=') return left <= right;
      if (node.operator === '==') return left === right;
      if (node.operator === '!=') return left !== right;
      break;

    // Logical
    case '&&':
      // If either is sentinel, treat as false
      const leftBool = isLeftSentinel ? false : left;
      const rightBool = isRightSentinel ? false : right;
      return leftBool && rightBool;
    case '||':
      // If either is sentinel, treat as false
      const leftBool2 = isLeftSentinel ? false : left;
      const rightBool2 = isRightSentinel ? false : right;
      return leftBool2 || rightBool2;

    default:
      throw new Error(`Unknown binary operator: ${node.operator}`);
  }
}

/**
 * Evaluate unary operations (!)
 */
function evaluateUnaryOperation(
  node: UnaryOperation,
  context: EvaluationContext
): any {
  const operand = evaluate(node.operand, context);

  switch (node.operator) {
    case '!':
      return !operand;

    default:
      throw new Error(`Unknown unary operator: ${node.operator}`);
  }
}
