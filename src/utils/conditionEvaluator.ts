/**
 * Expression Evaluator for the OETPN DSL.
 *
 * Drives both guard conditions (single boolean expression) and Expression
 * activations (programs of `$outN := <expr>;` statements). The same AST
 * vocabulary applies; only the entry point and the available statement nodes
 * differ.
 *
 * Property access on a token resolves field lookups via plain JS first
 * (composite tokens are normal objects), so `$1[0].isBus` and `$1[0].pos.x`
 * both work without any per-type hard-coding here.
 *
 * Method calls on tokens dispatch through the TypeRegistry's `methods` map
 * (each type mod owns its callable methods). Free functions dispatch through
 * the FunctionRegistry (src/mods/stdlib/).
 */

import type {
  Expression,
  NumberLiteral,
  StringLiteral,
  BooleanLiteral,
  PlaceReference,
  TokenAccess,
  PropertyAccess,
  MethodCall,
  FunctionCall,
  BinaryOperation,
  UnaryOperation,
  EvaluationContext,
  Program,
  ProgramContext,
} from '../models/guards';
import { getType } from '../mods/types/data';
import { getFunction } from '../mods/stdlib';

const NON_EXISTENT_TOKEN = Symbol('non-existent-token');

function isNonExistent(v: unknown): boolean {
  return v === NON_EXISTENT_TOKEN
    || (typeof v === 'object' && v !== null && (v as Record<string, unknown>).__nonExistentToken === true);
}

/**
 * Evaluate a guard condition. Must produce a boolean.
 */
export function evaluateCondition(ast: Expression, context: EvaluationContext): boolean {
  const result = evaluate(ast, context);
  if (isNonExistent(result)) return false;
  if (typeof result !== 'boolean') {
    throw new Error(`Condition must evaluate to boolean, got ${typeof result}: ${result}`);
  }
  return result;
}

/**
 * Evaluate an Expression in a generic context. Returns the raw value.
 */
export function evaluateExpression(ast: Expression, context: EvaluationContext): unknown {
  return evaluate(ast, context);
}

/**
 * Execute an activation Program. Each `$outN := <expr>;` evaluates the RHS
 * and calls `context.writeOutput(N, value)`.
 */
export function evaluateProgram(program: Program, context: ProgramContext): void {
  for (const stmt of program.statements) {
    const value = evaluate(stmt.value, context);
    if (isNonExistent(value)) {
      throw new Error(`Activation tried to write a non-existent token value to $out${stmt.target.outputNumber}`);
    }
    if (stmt.target.outputNumber < 1 || stmt.target.outputNumber > context.outputCount) {
      throw new Error(`Activation references $out${stmt.target.outputNumber} but the transition has ${context.outputCount} outputs`);
    }
    context.writeOutput(stmt.target.outputNumber, value);
  }
}

// ---------------------------------------------------------------------------
// Core dispatcher
// ---------------------------------------------------------------------------

function evaluate(node: Expression, context: EvaluationContext): unknown {
  switch (node.type) {
    case 'NumberLiteral': return (node as NumberLiteral).value;
    case 'StringLiteral': return (node as StringLiteral).value;
    case 'BooleanLiteral': return (node as BooleanLiteral).value;
    case 'PlaceReference': return getInputPlace(node as PlaceReference, context);
    case 'TransitionTagsReference': return context.transition.tags ?? [];
    case 'TokenAccess': return evaluateTokenAccess(node as TokenAccess, context);
    case 'PropertyAccess': return evaluatePropertyAccess(node as PropertyAccess, context);
    case 'MethodCall': return evaluateMethodCall(node as MethodCall, context);
    case 'FunctionCall': return evaluateFunctionCall(node as FunctionCall, context);
    case 'BinaryOperation': return evaluateBinaryOperation(node as BinaryOperation, context);
    case 'UnaryOperation': return evaluateUnaryOperation(node as UnaryOperation, context);
    default:
      throw new Error(`Unknown AST node type: ${(node as { type: string }).type}`);
  }
}

// ---------------------------------------------------------------------------
// Place / token resolution
// ---------------------------------------------------------------------------

function getInputPlace(node: PlaceReference, context: EvaluationContext): EvaluationContext['inputs'][number] {
  const idx = node.inputNumber - 1;
  if (idx < 0 || idx >= context.inputs.length) {
    throw new Error(`Invalid input reference: $${node.inputNumber} (have ${context.inputs.length} inputs)`);
  }
  return context.inputs[idx];
}

function evaluateTokenAccess(node: TokenAccess, context: EvaluationContext): unknown {
  const place = getInputPlace(node.place, context);
  if (node.index < 0 || node.index >= place.tokens.length) {
    console.warn(
      `[ConditionEvaluator] Trying to access non-existent token [${node.index}] in place "${place.name}" (has ${place.count} token${place.count === 1 ? '' : 's'}). Expression branch will return false.`
    );
    return NON_EXISTENT_TOKEN;
  }
  return place.tokens[node.index].value;
}

// ---------------------------------------------------------------------------
// Property access
// ---------------------------------------------------------------------------

function evaluatePropertyAccess(node: PropertyAccess, context: EvaluationContext): unknown {
  // Place-level shortcuts: $1.count, $1.full, $1.capacity, $1.name
  if (node.object.type === 'PlaceReference') {
    const place = getInputPlace(node.object, context);
    return evaluatePlaceProperty(place, node.property);
  }

  const obj = evaluate(node.object, context);
  if (isNonExistent(obj)) {
    console.warn(`[ConditionEvaluator] Trying to read .${node.property} on a non-existent token. Returning false.`);
    return false;
  }
  if (obj === null || obj === undefined) {
    throw new Error(`Cannot read property '${node.property}' on ${obj}`);
  }
  // Plain JS property access. Composite tokens are normal objects so
  // .model, .isBus, .pos.x all flow through here naturally.
  return (obj as Record<string, unknown>)[node.property];
}

function evaluatePlaceProperty(place: EvaluationContext['inputs'][number], property: string): unknown {
  switch (property) {
    case 'count': return place.count;
    case 'name': return place.name;
    case 'type': return place.type;
    case 'capacity': return place.capacity;
    case 'full':
      if (place.capacity === undefined) return false;
      return place.count >= place.capacity;
    case 'empty': return place.count === 0;
    default:
      throw new Error(`Unknown place property: '${property}'. Did you mean to call a method or access a token (like $1[0].${property})?`);
  }
}

// ---------------------------------------------------------------------------
// Method and function dispatch
// ---------------------------------------------------------------------------

function evaluateMethodCall(node: MethodCall, context: EvaluationContext): unknown {
  const args = node.args.map((a) => evaluate(a, context));

  // Token method call: $1[0].method(args) → look up via TypeRegistry first.
  if (node.object.type === 'TokenAccess') {
    const tokenAccess = node.object;
    const place = getInputPlace(tokenAccess.place, context);
    if (tokenAccess.index < 0 || tokenAccess.index >= place.tokens.length) {
      console.warn(`[ConditionEvaluator] Method '${node.method}' called on non-existent token. Returning false.`);
      return false;
    }
    const token = place.tokens[tokenAccess.index];
    const typeDef = getType(token.type);
    const registryMethod = typeDef?.methods?.[node.method];
    if (registryMethod) {
      return registryMethod(token.value, ...args);
    }
    // Fall back to a plain JS method on the value (e.g. arr.includes).
    const val = token.value;
    if (val && typeof (val as Record<string, unknown>)[node.method] === 'function') {
      return (val as Record<string, (...a: unknown[]) => unknown>)[node.method](...args);
    }
    throw new Error(`Unknown method '${node.method}' on token of type '${token.type}'`);
  }

  // Anything else (including chained: $1[0].pos.distance(...)) — try a
  // plain-JS method on the evaluated object. This gives us free interop with
  // built-in methods like Array.includes, String.startsWith, etc.
  const obj = evaluate(node.object, context);
  if (isNonExistent(obj)) {
    console.warn(`[ConditionEvaluator] Method '${node.method}' called on non-existent value. Returning false.`);
    return false;
  }
  if (obj === null || obj === undefined) {
    throw new Error(`Cannot call method '${node.method}' on ${obj}`);
  }
  const fn = (obj as Record<string, unknown>)[node.method];
  if (typeof fn === 'function') {
    return (fn as (...a: unknown[]) => unknown).apply(obj, args);
  }
  throw new Error(`No method '${node.method}' on value of type ${typeof obj}`);
}

function evaluateFunctionCall(node: FunctionCall, context: EvaluationContext): unknown {
  const fn = getFunction(node.name);
  if (!fn) {
    throw new Error(`Unknown function '${node.name}'. Register it via src/mods/stdlib/.`);
  }
  const args = node.args.map((a) => evaluate(a, context));
  if (args.some((a) => isNonExistent(a))) {
    console.warn(`[ConditionEvaluator] Function '${node.name}' called with a non-existent token argument. Returning false.`);
    return false;
  }
  return fn(...args);
}

// ---------------------------------------------------------------------------
// Operators
// ---------------------------------------------------------------------------

function evaluateBinaryOperation(node: BinaryOperation, context: EvaluationContext): unknown {
  const left = evaluate(node.left, context);
  const right = evaluate(node.right, context);
  const leftMissing = isNonExistent(left);
  const rightMissing = isNonExistent(right);

  switch (node.operator) {
    case '+':
      if (leftMissing || rightMissing) return false;
      // String concatenation when either side is a string
      if (typeof left === 'string' || typeof right === 'string') {
        return String(left) + String(right);
      }
      return (left as number) + (right as number);
    case '-':
      if (leftMissing || rightMissing) return false;
      return (left as number) - (right as number);
    case '*':
      if (leftMissing || rightMissing) return false;
      return (left as number) * (right as number);
    case '/':
      if (leftMissing || rightMissing) return false;
      if (right === 0) throw new Error('Division by zero');
      return (left as number) / (right as number);
    case '%':
      if (leftMissing || rightMissing) return false;
      if (right === 0) throw new Error('Modulo by zero');
      return (left as number) % (right as number);

    case '>':
    case '<':
    case '>=':
    case '<=':
      if (leftMissing || rightMissing) return false;
      if (node.operator === '>') return (left as number) > (right as number);
      if (node.operator === '<') return (left as number) < (right as number);
      if (node.operator === '>=') return (left as number) >= (right as number);
      if (node.operator === '<=') return (left as number) <= (right as number);
      break;
    case '==':
      if (leftMissing || rightMissing) return false;
      return left === right;
    case '!=':
      if (leftMissing || rightMissing) return true;
      return left !== right;

    case '&&': {
      const l = leftMissing ? false : Boolean(left);
      const r = rightMissing ? false : Boolean(right);
      return l && r;
    }
    case '||': {
      const l = leftMissing ? false : Boolean(left);
      const r = rightMissing ? false : Boolean(right);
      return l || r;
    }
    default:
      throw new Error(`Unknown binary operator: ${node.operator}`);
  }
}

function evaluateUnaryOperation(node: UnaryOperation, context: EvaluationContext): unknown {
  const operand = evaluate(node.operand, context);
  if (isNonExistent(operand)) {
    return node.operator === '!' ? true : false;
  }
  switch (node.operator) {
    case '!': return !operand;
    case '-':
      if (typeof operand !== 'number') {
        throw new Error(`Unary '-' requires a number, got ${typeof operand}`);
      }
      return -operand;
    default:
      throw new Error(`Unknown unary operator: ${(node as UnaryOperation).operator}`);
  }
}
