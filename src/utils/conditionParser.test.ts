import { describe, it, expect } from 'vitest';
import { parseCondition } from './conditionParser';
import type {
  Expression,
  NumberLiteral,
  StringLiteral,
  BooleanLiteral,
  PlaceReference,
  TokenAccess,
  PropertyAccess,
  BinaryOperation,
  UnaryOperation,
} from '../models/guards';

describe('Condition Parser', () => {
  describe('Literals', () => {
    it('should parse integer literals', () => {
      const ast = parseCondition('42') as NumberLiteral;
      expect(ast.type).toBe('NumberLiteral');
      expect(ast.value).toBe(42);
    });

    it('should parse float literals', () => {
      const ast = parseCondition('3.14') as NumberLiteral;
      expect(ast.type).toBe('NumberLiteral');
      expect(ast.value).toBe(3.14);
    });

    it('should parse negative numbers', () => {
      const ast = parseCondition('0') as NumberLiteral;
      expect(ast.type).toBe('NumberLiteral');
      expect(ast.value).toBe(0);
    });

    it('should parse string literals with double quotes', () => {
      const ast = parseCondition('"hello"') as StringLiteral;
      expect(ast.type).toBe('StringLiteral');
      expect(ast.value).toBe('hello');
    });

    it('should parse string literals with single quotes', () => {
      const ast = parseCondition("'world'") as StringLiteral;
      expect(ast.type).toBe('StringLiteral');
      expect(ast.value).toBe('world');
    });

    it('should parse strings with escape sequences', () => {
      const ast = parseCondition('"hello\\nworld"') as StringLiteral;
      expect(ast.type).toBe('StringLiteral');
      expect(ast.value).toBe('hello\nworld');
    });

    it('should parse boolean true', () => {
      const ast = parseCondition('true') as BooleanLiteral;
      expect(ast.type).toBe('BooleanLiteral');
      expect(ast.value).toBe(true);
    });

    it('should parse boolean false', () => {
      const ast = parseCondition('false') as BooleanLiteral;
      expect(ast.type).toBe('BooleanLiteral');
      expect(ast.value).toBe(false);
    });
  });

  describe('Place References', () => {
    it('should parse simple place reference', () => {
      const ast = parseCondition('$1') as PlaceReference;
      expect(ast.type).toBe('PlaceReference');
      expect(ast.inputNumber).toBe(1);
    });

    it('should parse multi-digit place reference', () => {
      const ast = parseCondition('$123') as PlaceReference;
      expect(ast.type).toBe('PlaceReference');
      expect(ast.inputNumber).toBe(123);
    });

    it('should parse place.count property access', () => {
      const ast = parseCondition('$1.count') as PropertyAccess;
      expect(ast.type).toBe('PropertyAccess');
      expect(ast.property).toBe('count');
      expect(ast.object.type).toBe('PlaceReference');
      expect((ast.object as PlaceReference).inputNumber).toBe(1);
    });

    it('should parse place.hasCarForMe property access', () => {
      const ast = parseCondition('$2.hasCarForMe') as PropertyAccess;
      expect(ast.type).toBe('PropertyAccess');
      expect(ast.property).toBe('hasCarForMe');
      expect(ast.object.type).toBe('PlaceReference');
      expect((ast.object as PlaceReference).inputNumber).toBe(2);
    });
  });

  describe('Token Access', () => {
    it('should parse token access with index', () => {
      const ast = parseCondition('$1[0]') as TokenAccess;
      expect(ast.type).toBe('TokenAccess');
      expect(ast.index).toBe(0);
      expect(ast.place.type).toBe('PlaceReference');
      expect(ast.place.inputNumber).toBe(1);
    });

    it('should parse token access with larger index', () => {
      const ast = parseCondition('$2[5]') as TokenAccess;
      expect(ast.type).toBe('TokenAccess');
      expect(ast.index).toBe(5);
      expect(ast.place.inputNumber).toBe(2);
    });

    it('should parse token property access', () => {
      const ast = parseCondition('$1[0].model') as PropertyAccess;
      expect(ast.type).toBe('PropertyAccess');
      expect(ast.property).toBe('model');
      expect(ast.object.type).toBe('TokenAccess');

      const tokenAccess = ast.object as TokenAccess;
      expect(tokenAccess.index).toBe(0);
      expect(tokenAccess.place.inputNumber).toBe(1);
    });

    it('should parse token boolean property', () => {
      const ast = parseCondition('$1[0].isBus') as PropertyAccess;
      expect(ast.type).toBe('PropertyAccess');
      expect(ast.property).toBe('isBus');
    });
  });

  describe('Arithmetic Operations', () => {
    it('should parse addition', () => {
      const ast = parseCondition('1 + 2') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('+');
      expect((ast.left as NumberLiteral).value).toBe(1);
      expect((ast.right as NumberLiteral).value).toBe(2);
    });

    it('should parse subtraction', () => {
      const ast = parseCondition('10 - 3') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('-');
      expect((ast.left as NumberLiteral).value).toBe(10);
      expect((ast.right as NumberLiteral).value).toBe(3);
    });

    it('should parse multiplication', () => {
      const ast = parseCondition('5 * 4') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('*');
    });

    it('should parse division', () => {
      const ast = parseCondition('8 / 2') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('/');
    });

    it('should parse modulo', () => {
      const ast = parseCondition('7 % 3') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('%');
    });

    it('should parse place reference arithmetic', () => {
      const ast = parseCondition('$1[0] + $2[0]') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('+');
      expect(ast.left.type).toBe('TokenAccess');
      expect(ast.right.type).toBe('TokenAccess');
    });
  });

  describe('Comparison Operations', () => {
    it('should parse greater than', () => {
      const ast = parseCondition('$1.count > 0') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('>');
      expect(ast.left.type).toBe('PropertyAccess');
      expect((ast.right as NumberLiteral).value).toBe(0);
    });

    it('should parse less than', () => {
      const ast = parseCondition('$1[0] < 100') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('<');
    });

    it('should parse greater than or equal', () => {
      const ast = parseCondition('$1.count >= 5') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('>=');
    });

    it('should parse less than or equal', () => {
      const ast = parseCondition('$2[0] <= 10') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('<=');
    });

    it('should parse equality', () => {
      const ast = parseCondition('$1[0].model == "CarA"') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('==');
      expect((ast.right as StringLiteral).value).toBe('CarA');
    });

    it('should parse inequality', () => {
      const ast = parseCondition('$1.count != 0') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('!=');
    });
  });

  describe('Logical Operations', () => {
    it('should parse logical AND', () => {
      const ast = parseCondition('$1.count > 0 && $2.count > 0') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('&&');
      expect(ast.left.type).toBe('BinaryOperation');
      expect(ast.right.type).toBe('BinaryOperation');
    });

    it('should parse logical OR', () => {
      const ast = parseCondition('$1.count > 0 || $2.count > 0') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('||');
    });

    it('should parse logical NOT', () => {
      const ast = parseCondition('!$1.hasCarForMe') as UnaryOperation;
      expect(ast.type).toBe('UnaryOperation');
      expect(ast.operator).toBe('!');
      expect(ast.operand.type).toBe('PropertyAccess');
    });

    it('should parse double NOT', () => {
      const ast = parseCondition('!!true') as UnaryOperation;
      expect(ast.type).toBe('UnaryOperation');
      expect(ast.operator).toBe('!');
      expect(ast.operand.type).toBe('UnaryOperation');
      expect((ast.operand as UnaryOperation).operator).toBe('!');
    });
  });

  describe('Operator Precedence', () => {
    it('should handle multiplication before addition', () => {
      const ast = parseCondition('1 + 2 * 3') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('+');
      expect((ast.left as NumberLiteral).value).toBe(1);

      // Right side should be (2 * 3)
      const right = ast.right as BinaryOperation;
      expect(right.type).toBe('BinaryOperation');
      expect(right.operator).toBe('*');
      expect((right.left as NumberLiteral).value).toBe(2);
      expect((right.right as NumberLiteral).value).toBe(3);
    });

    it('should handle division before subtraction', () => {
      const ast = parseCondition('10 - 8 / 2') as BinaryOperation;
      expect(ast.operator).toBe('-');

      // Right side should be (8 / 2)
      const right = ast.right as BinaryOperation;
      expect(right.operator).toBe('/');
    });

    it('should handle comparison before AND', () => {
      const ast = parseCondition('$1.count > 0 && $2.count < 5') as BinaryOperation;
      expect(ast.operator).toBe('&&');

      // Both sides should be comparison operations
      expect((ast.left as BinaryOperation).operator).toBe('>');
      expect((ast.right as BinaryOperation).operator).toBe('<');
    });

    it('should handle AND before OR', () => {
      const ast = parseCondition('true || false && true') as BinaryOperation;
      expect(ast.operator).toBe('||');

      // Right side should be (false && true)
      const right = ast.right as BinaryOperation;
      expect(right.operator).toBe('&&');
    });

    it('should handle NOT with highest precedence', () => {
      const ast = parseCondition('!false && true') as BinaryOperation;
      expect(ast.operator).toBe('&&');

      // Left side should be (!false)
      const left = ast.left as UnaryOperation;
      expect(left.type).toBe('UnaryOperation');
      expect(left.operator).toBe('!');
    });
  });

  describe('Grouped Expressions', () => {
    it('should parse parentheses', () => {
      const ast = parseCondition('(1 + 2)') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('+');
    });

    it('should override precedence with parentheses', () => {
      const ast = parseCondition('(1 + 2) * 3') as BinaryOperation;
      expect(ast.operator).toBe('*');

      // Left side should be (1 + 2)
      const left = ast.left as BinaryOperation;
      expect(left.operator).toBe('+');
      expect((left.left as NumberLiteral).value).toBe(1);
      expect((left.right as NumberLiteral).value).toBe(2);

      expect((ast.right as NumberLiteral).value).toBe(3);
    });

    it('should handle nested parentheses', () => {
      const ast = parseCondition('((1 + 2) * 3)') as BinaryOperation;
      expect(ast.operator).toBe('*');
    });

    it('should handle complex grouped expressions', () => {
      const ast = parseCondition('($1.count > 2 && $2[0] < 5) || $3.hasCarForMe') as BinaryOperation;
      expect(ast.operator).toBe('||');

      // Left side should be grouped (... && ...)
      const left = ast.left as BinaryOperation;
      expect(left.operator).toBe('&&');
    });
  });

  describe('Complex Expressions', () => {
    it('should parse complex condition with multiple operators', () => {
      const ast = parseCondition('$1.count > 0 && $2[0] > 5.5') as BinaryOperation;
      expect(ast.type).toBe('BinaryOperation');
      expect(ast.operator).toBe('&&');

      const left = ast.left as BinaryOperation;
      expect(left.operator).toBe('>');
      expect(left.left.type).toBe('PropertyAccess');

      const right = ast.right as BinaryOperation;
      expect(right.operator).toBe('>');
      expect(right.left.type).toBe('TokenAccess');
      expect((right.right as NumberLiteral).value).toBe(5.5);
    });

    it('should parse arithmetic in comparison', () => {
      const ast = parseCondition('$1[0] - $2[0] > 5') as BinaryOperation;
      expect(ast.operator).toBe('>');

      // Left side should be ($1[0] - $2[0])
      const left = ast.left as BinaryOperation;
      expect(left.operator).toBe('-');
      expect(left.left.type).toBe('TokenAccess');
      expect(left.right.type).toBe('TokenAccess');
    });

    it('should parse Car routing condition', () => {
      const ast = parseCondition('$1.hasCarForMe && $1[0].isBus') as BinaryOperation;
      expect(ast.operator).toBe('&&');

      const left = ast.left as PropertyAccess;
      expect(left.property).toBe('hasCarForMe');

      const right = ast.right as PropertyAccess;
      expect(right.property).toBe('isBus');
    });
  });

  describe('Whitespace Handling', () => {
    it('should handle expressions without spaces', () => {
      const ast = parseCondition('$1.count>0') as BinaryOperation;
      expect(ast.operator).toBe('>');
    });

    it('should handle expressions with extra spaces', () => {
      const ast = parseCondition('  $1.count   >   0  ') as BinaryOperation;
      expect(ast.operator).toBe('>');
    });

    it('should handle newlines in expressions', () => {
      const ast = parseCondition('$1.count > 0\n&& $2.count > 0') as BinaryOperation;
      expect(ast.operator).toBe('&&');
    });
  });

  describe('Error Handling', () => {
    it('should throw on invalid syntax', () => {
      expect(() => parseCondition('$1..count')).toThrow();
    });

    it('should throw on unbalanced parentheses (missing closing)', () => {
      expect(() => parseCondition('($1.count > 0')).toThrow(/Expected '\)'/);
    });

    it('should throw on unbalanced parentheses (extra closing)', () => {
      expect(() => parseCondition('$1.count > 0)')).toThrow();
    });

    it('should throw on invalid place reference', () => {
      expect(() => parseCondition('$')).toThrow(/expected digit after \$/);
    });

    it('should throw on unterminated string', () => {
      expect(() => parseCondition('"hello')).toThrow(/Unterminated string/);
    });

    it('should throw on unexpected character', () => {
      expect(() => parseCondition('$1.count @ 0')).toThrow(/Unexpected character/);
    });

    it('should throw on invalid token index (non-integer)', () => {
      expect(() => parseCondition('$1[1.5]')).toThrow(/must be a non-negative integer/);
    });

    it('should throw on invalid token index (negative)', () => {
      expect(() => parseCondition('$1[-1]')).toThrow(/Expected number inside brackets/);
    });

    it('should throw on missing property after dot', () => {
      expect(() => parseCondition('$1.')).toThrow(/Expected property name/);
    });

    it('should throw on empty expression', () => {
      expect(() => parseCondition('')).toThrow();
    });

    it('should throw on incomplete expression', () => {
      expect(() => parseCondition('$1.count >')).toThrow();
    });

    it('should throw on invalid operator sequence', () => {
      expect(() => parseCondition('$1.count > > 0')).toThrow();
    });
  });

  describe('Edge Cases', () => {
    it('should parse single boolean literal', () => {
      const ast = parseCondition('true') as BooleanLiteral;
      expect(ast.value).toBe(true);
    });

    it('should parse comparison of two place references', () => {
      const ast = parseCondition('$1.count > $2.count') as BinaryOperation;
      expect(ast.operator).toBe('>');
      expect(ast.left.type).toBe('PropertyAccess');
      expect(ast.right.type).toBe('PropertyAccess');
    });

    it('should parse token value direct comparison', () => {
      const ast = parseCondition('$1[0] == $2[0]') as BinaryOperation;
      expect(ast.operator).toBe('==');
      expect(ast.left.type).toBe('TokenAccess');
      expect(ast.right.type).toBe('TokenAccess');
    });

    it('should parse zero literal', () => {
      const ast = parseCondition('0') as NumberLiteral;
      expect(ast.value).toBe(0);
    });

    it('should parse property access on large input number', () => {
      const ast = parseCondition('$999.count') as PropertyAccess;
      expect((ast.object as PlaceReference).inputNumber).toBe(999);
    });
  });
});
