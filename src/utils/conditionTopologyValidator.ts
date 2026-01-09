/**
 * Topology-aware validation for condition expressions
 * Validates that conditions respect the actual Petri net topology
 */

import type { Expression, PlaceReference, TokenAccess, PropertyAccess } from '../models/guards';
import type { PlaceData } from '../types';
import { validateActivation as registryValidateActivation } from '../activations/utils';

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
          const carProps = ['model', 'color', 'targets', 'isBus', 'isTaxi', 'isPriority'];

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
    if (rootType !== 'boolean' && rootType !== 'unknown') {
      errors.push({
        message: `Condition must be a boolean expression. Root expression is type '${rootType}'.`,
      });
    }
  }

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

    // Use registry-based validation
    const validationErrors = registryValidateActivation(
      activation,
      inputPlaces.length,
      0, // outputCount not needed for most validations
      inputPlaces
    );

    // Prefix errors with activation label
    validationErrors.forEach((err) => {
      errors.push({
        message: `${activationLabel}: ${err.message}`,
      });
    });

    // Additional validation specific to this validator
    // (Type checking for arithmetic operations, network-specific checks, etc.)
    if (activation.type === 'Add' || activation.type === 'Sub' || activation.type === 'Multiply') {
      // Check if the input places are numeric type
      const inputRefs = activation.inputs || [];
      inputRefs.forEach((inputRef: any, idx: number) => {
        const placeInfo = inputMap.get(inputRef.number);
        if (placeInfo && placeInfo.placeType !== 'integer' && placeInfo.placeType !== 'float') {
          errors.push({
            message: `${activationLabel} (${activation.type}): Input${inputRef.number} (${placeInfo.placeName}) in operand ${idx + 1} is type '${placeInfo.placeType}'. Add/Sub/Multiply require numeric places.`,
          });
        }
      });
    } else if (activation.type === 'SendOverNetwork') {
      // Validate token index if specified
      if (activation.input?.tokenIndex !== undefined && activation.input.tokenIndex < 0) {
        errors.push({
          message: `${activationLabel} (SendOverNetwork): Invalid token index [${activation.input.tokenIndex}] - must be >= 0`,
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
