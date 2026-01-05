/**
 * Topology-aware validation for condition expressions
 * Validates that conditions respect the actual Petri net topology
 */

import type { Expression, PlaceReference, TokenAccess, PropertyAccess } from '../models/guards';
import type { PlaceData } from '../types';

export interface InputPlaceInfo {
  number: number; // 1-based input number (Input1, Input2, etc.)
  placeId: string;
  placeName: string;
  placeType: PlaceData['type'];
}

export interface TopologyValidationError {
  message: string;
  position?: number; // Character position in text (if available)
}

// Type inference for semantic validation
type ExpressionType = 'number' | 'boolean' | 'string' | 'place' | 'token' | 'array' | 'object' | 'unknown';

/**
 * Infer the type of an expression for semantic validation
 */
function getExpressionType(node: Expression, inputMap: Map<number, InputPlaceInfo>): ExpressionType {
  switch (node.type) {
    case 'NumberLiteral':
      return 'number';

    case 'StringLiteral':
      return 'string';

    case 'BooleanLiteral':
      return 'boolean';

    case 'PlaceReference':
      return 'place';

    case 'TokenAccess': {
      const tokenAccess = node as TokenAccess;
      const placeRef = tokenAccess.place;
      const placeInfo = inputMap.get(placeRef.inputNumber);
      if (!placeInfo) return 'unknown';

      // Token type depends on place type
      if (placeInfo.placeType === 'integer' || placeInfo.placeType === 'float') {
        return 'number';
      } else if (placeInfo.placeType === 'string') {
        return 'string';
      } else if (placeInfo.placeType === 'boolean') {
        return 'boolean';
      } else if (placeInfo.placeType === 'car') {
        return 'object'; // Car object
      } else if (placeInfo.placeType === 'fuzzy') {
        return 'object'; // Fuzzy token object
      }
      return 'unknown';
    }

    case 'PropertyAccess': {
      const propAccess = node as PropertyAccess;
      const property = propAccess.property;

      // Place-level properties
      if (propAccess.object.type === 'PlaceReference') {
        if (property === 'count') return 'number';
        if (property === 'hasCarForMe') return 'boolean';
        if (property === 'full') return 'boolean';
      }

      // Token-level properties (on Car objects)
      if (propAccess.object.type === 'TokenAccess') {
        if (property === 'model' || property === 'color') return 'string';
        if (property === 'number') return 'number';
        if (property === 'isBus' || property === 'isTaxi' || property === 'isPriority') return 'boolean';
        if (property === 'targets') return 'array';
        if (property === 'value') return 'number'; // Fuzzy token value
      }

      return 'unknown';
    }

    case 'BinaryOperation': {
      const binOp = node as any;
      const op = binOp.operator;

      // Arithmetic operators return numbers
      if (['+', '-', '*', '/', '%'].includes(op)) {
        return 'number';
      }

      // Comparison and logical operators return booleans
      if (['>', '<', '>=', '<=', '==', '!=', '&&', '||'].includes(op)) {
        return 'boolean';
      }

      return 'unknown';
    }

    case 'UnaryOperation': {
      const unOp = node as any;
      const op = unOp.operator;

      if (op === '!') return 'boolean';
      if (op === '-') return 'number';

      return 'unknown';
    }

    default:
      return 'unknown';
  }
}

/**
 * Validate a parsed condition AST against the actual topology
 */
export function validateConditionTopology(
  ast: Expression,
  inputPlaces: InputPlaceInfo[]
): TopologyValidationError[] {
  const errors: TopologyValidationError[] = [];
  const inputMap = new Map<number, InputPlaceInfo>();

  inputPlaces.forEach((info) => {
    inputMap.set(info.number, info);
  });

  // Recursively validate the AST
  function validateNode(node: Expression) {
    switch (node.type) {
      case 'PlaceReference': {
        const placeRef = node as PlaceReference;
        if (!inputMap.has(placeRef.inputNumber)) {
          errors.push({
            message: `$${placeRef.inputNumber} does not exist. This transition has ${inputPlaces.length} input(s).`,
          });
        }
        break;
      }

      case 'TokenAccess': {
        const tokenAccess = node as TokenAccess;
        const placeRef = tokenAccess.place;

        if (!inputMap.has(placeRef.inputNumber)) {
          errors.push({
            message: `$${placeRef.inputNumber}[${tokenAccess.index}] - Input ${placeRef.inputNumber} does not exist.`,
          });
        }
        break;
      }

      case 'PropertyAccess': {
        const propAccess = node as PropertyAccess;
        let inputNumber: number;

        // Determine which input this property access refers to
        if (propAccess.object.type === 'PlaceReference') {
          inputNumber = (propAccess.object as PlaceReference).inputNumber;
        } else if (propAccess.object.type === 'TokenAccess') {
          inputNumber = ((propAccess.object as TokenAccess).place as PlaceReference).inputNumber;
        } else {
          return; // Skip validation for complex cases
        }

        const placeInfo = inputMap.get(inputNumber);
        if (!placeInfo) {
          errors.push({
            message: `$${inputNumber}.${propAccess.property} - Input ${inputNumber} does not exist. This transition has ${inputPlaces.length} input(s).`,
          });
          return;
        }

        // Validate property against place type
        const property = propAccess.property;

        // Place-level properties
        if (propAccess.object.type === 'PlaceReference') {
          // .count and .full are valid for all places
          if (property === 'count' || property === 'full') {
            // Valid
          } else if (property === 'hasCarForMe') {
            // Only valid for Car places
            if (placeInfo.placeType !== 'car') {
              errors.push({
                message: `$${inputNumber}.hasCarForMe - Property 'hasCarForMe' is only valid for Car-type places. Input${inputNumber} (${placeInfo.placeName}) is type '${placeInfo.placeType}'.`,
              });
            }
          } else {
            errors.push({
              message: `$${inputNumber}.${property} - Unknown place-level property '${property}'. Valid: 'count', 'full', 'hasCarForMe' (for Car places).`,
            });
          }
        }

        // Token-level properties
        if (propAccess.object.type === 'TokenAccess') {
          // Car token properties
          const carProps = ['model', 'number', 'color', 'targets', 'isBus', 'isTaxi', 'isPriority'];

          if (carProps.includes(property)) {
            if (placeInfo.placeType !== 'car') {
              errors.push({
                message: `$${inputNumber}[i].${property} - Property '${property}' is only valid for Car tokens. Input${inputNumber} (${placeInfo.placeName}) is type '${placeInfo.placeType}'.`,
              });
            }
          } else if (property === 'value') {
            // Fuzzy token property (future)
            if (placeInfo.placeType !== 'fuzzy') {
              errors.push({
                message: `$${inputNumber}[i].${property} - Property 'value' is only valid for Fuzzy tokens. Input${inputNumber} (${placeInfo.placeName}) is type '${placeInfo.placeType}'.`,
              });
            }
          } else {
            // For simple types (integer, float), token access returns the value directly
            // So properties don't make sense
            if (['integer', 'float', 'string', 'boolean'].includes(placeInfo.placeType)) {
              errors.push({
                message: `$${inputNumber}[i].${property} - Token-level properties not valid for '${placeInfo.placeType}' type. Use $${inputNumber}[i] directly to access the value.`,
              });
            } else {
              errors.push({
                message: `$${inputNumber}[i].${property} - Unknown token property '${property}' for type '${placeInfo.placeType}'.`,
              });
            }
          }
        }
        break;
      }

      case 'BinaryOperation': {
        const binOp = node as any;
        const op = binOp.operator;

        // First, recursively validate children for topology errors
        validateNode(binOp.left);
        validateNode(binOp.right);

        // Then check semantic type compatibility
        const leftType = getExpressionType(binOp.left, inputMap);
        const rightType = getExpressionType(binOp.right, inputMap);

        // Logical operators (&&, ||) require boolean operands
        if (op === '&&' || op === '||') {
          if (leftType !== 'boolean' && leftType !== 'unknown') {
            errors.push({
              message: `Logical operator '${op}' requires boolean operands. Left side is type '${leftType}'.`,
            });
          }
          if (rightType !== 'boolean' && rightType !== 'unknown') {
            errors.push({
              message: `Logical operator '${op}' requires boolean operands. Right side is type '${rightType}'.`,
            });
          }
        }

        // Comparison operators (>, <, >=, <=) require number operands
        if (op === '>' || op === '<' || op === '>=' || op === '<=') {
          if (leftType !== 'number' && leftType !== 'unknown') {
            errors.push({
              message: `Comparison operator '${op}' requires number operands. Left side is type '${leftType}'.`,
            });
          }
          if (rightType !== 'number' && rightType !== 'unknown') {
            errors.push({
              message: `Comparison operator '${op}' requires number operands. Right side is type '${rightType}'.`,
            });
          }
        }

        // Arithmetic operators (+, -, *, /, %) require number operands
        if (op === '+' || op === '-' || op === '*' || op === '/' || op === '%') {
          if (leftType !== 'number' && leftType !== 'unknown') {
            errors.push({
              message: `Arithmetic operator '${op}' requires number operands. Left side is type '${leftType}'.`,
            });
          }
          if (rightType !== 'number' && rightType !== 'unknown') {
            errors.push({
              message: `Arithmetic operator '${op}' requires number operands. Right side is type '${rightType}'.`,
            });
          }
        }

        // Equality operators (==, !=) - check for type compatibility
        if (op === '==' || op === '!=') {
          // Allow same types or unknown
          if (leftType !== rightType && leftType !== 'unknown' && rightType !== 'unknown') {
            errors.push({
              message: `Equality operator '${op}' comparing incompatible types: '${leftType}' and '${rightType}'.`,
            });
          }
        }

        break;
      }

      case 'UnaryOperation': {
        const unOp = node as any;
        const op = unOp.operator;

        // First, recursively validate operand
        validateNode(unOp.operand);

        // Then check semantic type compatibility
        const operandType = getExpressionType(unOp.operand, inputMap);

        // Logical NOT (!) requires boolean operand
        if (op === '!') {
          if (operandType !== 'boolean' && operandType !== 'unknown') {
            errors.push({
              message: `Logical NOT operator '!' requires boolean operand. Operand is type '${operandType}'.`,
            });
          }
        }

        // Unary minus (-) requires number operand
        if (op === '-') {
          if (operandType !== 'number' && operandType !== 'unknown') {
            errors.push({
              message: `Unary minus operator '-' requires number operand. Operand is type '${operandType}'.`,
            });
          }
        }

        break;
      }

      // Literals don't need topology validation
      case 'NumberLiteral':
      case 'StringLiteral':
      case 'BooleanLiteral':
        break;
    }
  }

  if (ast) {
    validateNode(ast);

    // Check that the root expression is boolean (conditions must be boolean)
    const rootType = getExpressionType(ast, inputMap);
    console.log('[TopologyValidator] Root expression type:', rootType);
    if (rootType !== 'boolean' && rootType !== 'unknown') {
      errors.push({
        message: `Condition must be a boolean expression. Root expression is type '${rootType}'.`,
      });
    }
  }

  console.log('[TopologyValidator] Final errors:', errors);
  return errors;
}

/**
 * Validate activations against the actual topology
 */
export function validateActivations(
  activations: any[], // Activation[] type
  inputPlaces: InputPlaceInfo[]
): TopologyValidationError[] {
  const errors: TopologyValidationError[] = [];
  const inputMap = new Map<number, InputPlaceInfo>();

  inputPlaces.forEach((info) => {
    inputMap.set(info.number, info);
  });

  activations.forEach((activation, index) => {
    const activationLabel = `Activation ${index + 1}`;

    switch (activation.type) {
      case 'Move':
      case 'Copy':
      case 'ConsumeInput': {
        // These operations reference an input
        const inputRef = activation.input;

        if (!inputRef || typeof inputRef.number !== 'number') {
          errors.push({
            message: `${activationLabel} (${activation.type}): Invalid input reference.`,
          });
          break;
        }

        // Check if input exists (topology validation)
        if (!inputMap.has(inputRef.number)) {
          errors.push({
            message: `${activationLabel} (${activation.type}): Input${inputRef.number} does not exist. This transition has ${inputPlaces.length} input(s).`,
          });
        }

        break;
      }

      case 'Clear': {
        // Clear doesn't reference any input, it just clears all outputs
        // No validation needed for topology
        break;
      }

      case 'Add':
      case 'Sub':
      case 'Multiply': {
        // These operations reference multiple input places and perform math on them
        const inputRefs = activation.inputs;

        if (!inputRefs || !Array.isArray(inputRefs)) {
          errors.push({
            message: `${activationLabel} (${activation.type}): Missing or invalid inputs array.`,
          });
          break;
        }

        // Validate each input reference
        inputRefs.forEach((inputRef, idx) => {
          if (!inputRef || typeof inputRef.number !== 'number') {
            errors.push({
              message: `${activationLabel} (${activation.type}): Input reference ${idx + 1} is invalid.`,
            });
            return;
          }

          // Check if input exists (topology validation)
          if (!inputMap.has(inputRef.number)) {
            errors.push({
              message: `${activationLabel} (${activation.type}): Input${inputRef.number} in operand ${idx + 1} does not exist. This transition has ${inputPlaces.length} input(s).`,
            });
          } else {
            // Check if the input place is numeric type
            const placeInfo = inputMap.get(inputRef.number);
            if (placeInfo && placeInfo.placeType !== 'integer' && placeInfo.placeType !== 'float') {
              errors.push({
                message: `${activationLabel} (${activation.type}): Input${inputRef.number} (${placeInfo.placeName}) in operand ${idx + 1} is type '${placeInfo.placeType}'. Add/Sub/Multiply require numeric places.`,
              });
            }
          }
        });

        break;
      }

      case 'SendOverNetwork': {
        // Validate input reference
        const inputRef = activation.input;

        if (!inputRef || typeof inputRef.number !== 'number') {
          errors.push({
            message: `${activationLabel} (SendOverNetwork): Missing or invalid input reference`,
          });
          break;
        }

        const inputInfo = inputMap.get(inputRef.number);
        if (!inputInfo) {
          errors.push({
            message: `${activationLabel} (SendOverNetwork): Input${inputRef.number} not found (have ${inputPlaces.length} inputs)`,
          });
          break;
        }

        // Validate token index if specified
        if (inputRef.tokenIndex !== undefined && inputRef.tokenIndex < 0) {
          errors.push({
            message: `${activationLabel} (SendOverNetwork): Invalid token index [${inputRef.tokenIndex}] - must be >= 0`,
          });
        }

        // Validate targetNet
        if (!activation.targetNet || activation.targetNet.trim() === '') {
          errors.push({
            message: `${activationLabel} (SendOverNetwork): Target Network ID is required`,
          });
        }

        // Validate targetPlace
        if (!activation.targetPlace || activation.targetPlace.trim() === '') {
          errors.push({
            message: `${activationLabel} (SendOverNetwork): Target Place Name is required`,
          });
        }

        // Warning for network mode (not implemented in MVP)
        if (activation.targetNet && activation.targetNet.includes('/')) {
          errors.push({
            message: `${activationLabel} (SendOverNetwork): Network mode (WebSocket) not yet implemented. Use simple IDs for local mode.`,
          });
        }

        break;
      }

      // UI controls what activation types can be created, so no need to validate unknown types
    }
  });

  return errors;
}

/**
 * Get friendly description of available references for a given input count
 */
export function getAvailableReferences(inputPlaces: InputPlaceInfo[]): string[] {
  const refs: string[] = [];

  inputPlaces.forEach((info) => {
    refs.push(`$${info.number} - Input${info.number}: ${info.placeName} (${info.placeType})`);

    // Add available properties based on type
    if (info.placeType === 'car') {
      refs.push(`  • $${info.number}.count, $${info.number}.full, $${info.number}.hasCarForMe`);
      refs.push(`  • $${info.number}[i].model, .number, .color, .isBus, .isTaxi, .isPriority, .targets`);
    } else if (info.placeType === 'fuzzy') {
      refs.push(`  • $${info.number}.count, $${info.number}.full`);
      refs.push(`  • $${info.number}[i].value`);
    } else {
      refs.push(`  • $${info.number}.count, $${info.number}.full`);
      refs.push(`  • $${info.number}[i] - the token value`);
    }
  });

  return refs;
}
