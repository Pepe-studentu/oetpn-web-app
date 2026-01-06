import { describe, it, expect } from 'vitest';
import { evaluateCondition } from './conditionEvaluator';
import { parseCondition } from './conditionParser';
import {
  mockPlaces,
  createFloatPlace,
  createCarPlace,
  createCar,
} from '../__tests__/fixtures/places';
import type { EvaluationContext } from '../models/guards';

describe('Condition Evaluator', () => {
  /**
   * Helper to create evaluation context
   */
  function createContext(places: any[], tags: string[] = []): EvaluationContext {
    return {
      inputs: places,
      transition: {
        id: 't1',
        name: 'TestTransition',
        tags,
      },
    };
  }

  /**
   * Helper to parse and evaluate
   */
  function parseAndEvaluate(text: string, context: EvaluationContext): boolean {
    const ast = parseCondition(text);
    return evaluateCondition(ast, context);
  }

  describe('Literals', () => {
    it('should evaluate boolean true', () => {
      const context = createContext([]);
      expect(parseAndEvaluate('true', context)).toBe(true);
    });

    it('should evaluate boolean false', () => {
      const context = createContext([]);
      expect(parseAndEvaluate('false', context)).toBe(false);
    });

    it('should throw on non-boolean result', () => {
      const context = createContext([]);
      const ast = parseCondition('42');
      expect(() => evaluateCondition(ast, context)).toThrow(
        /must evaluate to boolean/
      );
    });
  });

  describe('Place Properties', () => {
    it('should evaluate $1.count for non-empty place', () => {
      const context = createContext([mockPlaces.temperature]);
      expect(parseAndEvaluate('$1.count > 0', context)).toBe(true);
    });

    it('should evaluate $1.count for empty place', () => {
      const context = createContext([mockPlaces.empty]);
      expect(parseAndEvaluate('$1.count > 0', context)).toBe(false);
    });

    it('should evaluate exact count comparison', () => {
      const context = createContext([mockPlaces.multipleFloats]);
      expect(parseAndEvaluate('$1.count == 3', context)).toBe(true);
    });

    it('should throw on unknown place property', () => {
      const context = createContext([mockPlaces.temperature]);
      const ast = parseCondition('$1.unknownProp');
      expect(() => evaluateCondition(ast, context)).toThrow(/Unknown place property/);
    });
  });

  describe('Token Access', () => {
    it('should access token by index', () => {
      const context = createContext([mockPlaces.temperature]);
      expect(parseAndEvaluate('$1[0] > 20', context)).toBe(true); // 25.5 > 20
    });

    it('should access multiple tokens', () => {
      const context = createContext([mockPlaces.multipleFloats]);
      expect(parseAndEvaluate('$1[0] < $1[2]', context)).toBe(true); // 1.0 < 3.0
    });

    it('should return false on out-of-bounds token access', () => {
      const context = createContext([mockPlaces.temperature]);
      expect(parseAndEvaluate('$1[5] > 0', context)).toBe(false);
    });

    it('should return false on accessing token in empty place', () => {
      const context = createContext([mockPlaces.empty]);
      expect(parseAndEvaluate('$1[0] > 0', context)).toBe(false);
    });
  });

  describe('Arithmetic Operations', () => {
    it('should evaluate addition', () => {
      const context = createContext([
        mockPlaces.temperature,
        mockPlaces.setpoint,
      ]);
      expect(parseAndEvaluate('$1[0] + $2[0] > 40', context)).toBe(true); // 25.5 + 20 = 45.5
    });

    it('should evaluate subtraction', () => {
      const context = createContext([
        mockPlaces.temperature,
        mockPlaces.setpoint,
      ]);
      expect(parseAndEvaluate('$1[0] - $2[0] > 5', context)).toBe(true); // 25.5 - 20 = 5.5
    });

    it('should evaluate multiplication', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [2.0, 3.0])]);
      expect(parseAndEvaluate('$1[0] * $1[1] == 6', context)).toBe(true);
    });

    it('should evaluate division', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [10.0, 2.0])]);
      expect(parseAndEvaluate('$1[0] / $1[1] == 5', context)).toBe(true);
    });

    it('should evaluate modulo', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [10.0, 3.0])]);
      expect(parseAndEvaluate('$1[0] % $1[1] == 1', context)).toBe(true);
    });

    it('should throw on division by zero', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [10.0, 0.0])]);
      const ast = parseCondition('$1[0] / $1[1] > 0');
      expect(() => evaluateCondition(ast, context)).toThrow(/Division by zero/);
    });

    it('should throw on modulo by zero', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [10.0, 0.0])]);
      const ast = parseCondition('$1[0] % $1[1] > 0');
      expect(() => evaluateCondition(ast, context)).toThrow(/Modulo by zero/);
    });
  });

  describe('Comparison Operations', () => {
    it('should evaluate greater than', () => {
      const context = createContext([mockPlaces.temperature]);
      expect(parseAndEvaluate('$1[0] > 20', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] > 30', context)).toBe(false);
    });

    it('should evaluate less than', () => {
      const context = createContext([mockPlaces.temperature]);
      expect(parseAndEvaluate('$1[0] < 30', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] < 20', context)).toBe(false);
    });

    it('should evaluate greater than or equal', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [10.0])]);
      expect(parseAndEvaluate('$1[0] >= 10', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] >= 5', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] >= 15', context)).toBe(false);
    });

    it('should evaluate less than or equal', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [10.0])]);
      expect(parseAndEvaluate('$1[0] <= 10', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] <= 15', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] <= 5', context)).toBe(false);
    });

    it('should evaluate equality', () => {
      const context = createContext([mockPlaces.temperature]);
      expect(parseAndEvaluate('$1[0] == 25.5', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] == 20', context)).toBe(false);
    });

    it('should evaluate inequality', () => {
      const context = createContext([mockPlaces.temperature]);
      expect(parseAndEvaluate('$1[0] != 20', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] != 25.5', context)).toBe(false);
    });

    it('should compare two place counts', () => {
      const context = createContext([
        mockPlaces.temperature,
        mockPlaces.multipleFloats,
      ]);
      expect(parseAndEvaluate('$1.count < $2.count', context)).toBe(true); // 1 < 3
    });
  });

  describe('Logical Operations', () => {
    it('should evaluate AND with both true', () => {
      const context = createContext([
        mockPlaces.temperature,
        mockPlaces.setpoint,
      ]);
      expect(parseAndEvaluate('$1.count > 0 && $2.count > 0', context)).toBe(true);
    });

    it('should evaluate AND with one false', () => {
      const context = createContext([mockPlaces.temperature, mockPlaces.empty]);
      expect(parseAndEvaluate('$1.count > 0 && $2.count > 0', context)).toBe(false);
    });

    it('should evaluate OR with both true', () => {
      const context = createContext([
        mockPlaces.temperature,
        mockPlaces.setpoint,
      ]);
      expect(parseAndEvaluate('$1.count > 0 || $2.count > 0', context)).toBe(true);
    });

    it('should evaluate OR with one true', () => {
      const context = createContext([mockPlaces.temperature, mockPlaces.empty]);
      expect(parseAndEvaluate('$1.count > 0 || $2.count > 0', context)).toBe(true);
    });

    it('should evaluate OR with both false', () => {
      const context = createContext([mockPlaces.empty, mockPlaces.empty]);
      expect(parseAndEvaluate('$1.count > 0 || $2.count > 0', context)).toBe(false);
    });

    it('should evaluate NOT', () => {
      const context = createContext([mockPlaces.empty]);
      expect(parseAndEvaluate('!($1.count > 0)', context)).toBe(true);
    });

    it('should evaluate double NOT', () => {
      const context = createContext([mockPlaces.temperature]);
      expect(parseAndEvaluate('!!($1.count > 0)', context)).toBe(true);
    });
  });

  describe('Complex Expressions', () => {
    it('should evaluate complex AND/OR expression', () => {
      const context = createContext([
        mockPlaces.temperature,
        mockPlaces.setpoint,
        mockPlaces.empty,
      ]);
      expect(
        parseAndEvaluate('($1.count > 0 && $2.count > 0) || $3.count > 0', context)
      ).toBe(true);
    });

    it('should evaluate arithmetic in comparison', () => {
      const context = createContext([
        mockPlaces.temperature,
        mockPlaces.setpoint,
      ]);
      expect(parseAndEvaluate('$1[0] - $2[0] > 5', context)).toBe(true); // 25.5 - 20 = 5.5
    });

    it('should respect operator precedence', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [2.0, 3.0, 4.0])]);
      expect(parseAndEvaluate('$1[0] + $1[1] * $1[2] == 14', context)).toBe(true); // 2 + (3 * 4) = 14
    });

    it('should handle parentheses override', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [2.0, 3.0, 4.0])]);
      expect(parseAndEvaluate('($1[0] + $1[1]) * $1[2] == 20', context)).toBe(true); // (2 + 3) * 4 = 20
    });
  });

  describe('Car Token Properties', () => {
    it('should access Car model property', () => {
      const context = createContext([mockPlaces.carQueue]);
      expect(parseAndEvaluate('$1[0].model == "CarA"', context)).toBe(true);
    });

    it('should access Car isBus property', () => {
      const context = createContext([mockPlaces.carQueue]);
      expect(parseAndEvaluate('$1[1].isBus == true', context)).toBe(true);
      expect(parseAndEvaluate('$1[0].isBus == false', context)).toBe(true);
    });

    it('should throw on unknown Car property', () => {
      const context = createContext([mockPlaces.carQueue]);
      const ast = parseCondition('$1[0].unknownProperty');
      expect(() => evaluateCondition(ast, context)).toThrow(/Unknown Car property/);
    });
  });

  describe('hasCarForMe Property', () => {
    it('should return false for empty Car place', () => {
      const emptyCarPlace = createCarPlace('p1', 'EmptyCars', []);
      const context = createContext([emptyCarPlace]);
      expect(parseAndEvaluate('$1.hasCarForMe', context)).toBe(false);
    });

    it('should return true for untagged transition with cars', () => {
      const context = createContext([mockPlaces.carQueue], []); // No tags
      expect(parseAndEvaluate('$1.hasCarForMe', context)).toBe(true);
    });

    it('should return true when car target matches transition tag', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1', 'Station2']),
      ]);
      const context = createContext([carPlace], ['Station1']);
      expect(parseAndEvaluate('$1.hasCarForMe', context)).toBe(true);
    });

    it('should return false when no car targets match transition tags', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1', 'Station2']),
      ]);
      const context = createContext([carPlace], ['Station3']);
      expect(parseAndEvaluate('$1.hasCarForMe', context)).toBe(false);
    });

    it('should check all targets of first car', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1', 'Station2']),
      ]);
      const context = createContext([carPlace], ['Station2']); // Second target in car's list
      expect(parseAndEvaluate('$1.hasCarForMe', context)).toBe(true); // Any target can match
    });

    it('should check only first car, not any car', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1']),
        createCar('CarB', ['Station2']),
        createCar('CarC', ['Station3']),
      ]);
      const context = createContext([carPlace], ['Station2']);
      expect(parseAndEvaluate('$1.hasCarForMe', context)).toBe(false); // Only first car (CarA) checked, not CarB
    });

    it('should find match in first car targets list', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1', 'Station2', 'Station3']),
        createCar('CarB', ['Station4']),
      ]);
      const context = createContext([carPlace], ['Station2']);
      expect(parseAndEvaluate('$1.hasCarForMe', context)).toBe(true); // First car has Station2 in targets
    });

    it('should throw on non-Car place', () => {
      const context = createContext([mockPlaces.temperature]);
      const ast = parseCondition('$1.hasCarForMe');
      expect(() => evaluateCondition(ast, context)).toThrow(
        /hasCarForMe property only valid on Car places/
      );
    });

    it('should store matched target in context for consumption', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1', 'Station2', 'Station3']),
      ]);
      const context = createContext([carPlace], ['Station2']);
      const ast = parseCondition('$1.hasCarForMe');
      const result = evaluateCondition(ast, context);

      expect(result).toBe(true);
      expect(context.matchedCarTarget).toBe('Station2'); // First matching target is stored
    });

    it('should store first matching target when multiple match', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1', 'Station2', 'Station3']),
      ]);
      const context = createContext([carPlace], ['Station2', 'Station3']); // Both in transition tags
      const ast = parseCondition('$1.hasCarForMe');
      const result = evaluateCondition(ast, context);

      expect(result).toBe(true);
      expect(context.matchedCarTarget).toBe('Station2'); // First match in car's targets list
    });
  });

  describe('Car Routing Condition', () => {
    it('should evaluate complex Car routing condition', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1'], { isBus: true }),
      ]);
      const context = createContext([carPlace], ['Station1']);
      expect(parseAndEvaluate('$1.hasCarForMe && $1[0].isBus', context)).toBe(true);
    });

    it('should handle hasCarForMe with additional conditions', () => {
      const carPlace = createCarPlace('p1', 'Cars', [
        createCar('CarA', ['Station1']),
        createCar('CarB', ['Station1']),
      ]);
      const context = createContext([carPlace], ['Station1']);
      expect(parseAndEvaluate('$1.hasCarForMe && $1.count >= 2', context)).toBe(true);
    });
  });

  describe('Invalid References', () => {
    it('should throw on invalid input number', () => {
      const context = createContext([mockPlaces.temperature]);
      const ast = parseCondition('$2.count > 0'); // Only 1 input
      expect(() => evaluateCondition(ast, context)).toThrow(/Invalid input reference/);
    });

    it('should throw on negative input number', () => {
      const context = createContext([mockPlaces.temperature]);
      const ast = parseCondition('$0.count > 0'); // Invalid (0-based internally, but 1-based in syntax)
      expect(() => evaluateCondition(ast, context)).toThrow(/Invalid input reference/);
    });
  });

  describe('Multiple Inputs', () => {
    it('should handle three inputs', () => {
      const context = createContext([
        mockPlaces.temperature,
        mockPlaces.setpoint,
        mockPlaces.multipleFloats,
      ]);
      expect(
        parseAndEvaluate('$1.count > 0 && $2.count > 0 && $3.count > 2', context)
      ).toBe(true);
    });

    it('should compare tokens across inputs', () => {
      const context = createContext([
        createFloatPlace('p1', 'P1', [10.0]),
        createFloatPlace('p2', 'P2', [5.0]),
      ]);
      expect(parseAndEvaluate('$1[0] > $2[0]', context)).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    it('should handle zero value comparisons', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [0.0])]);
      expect(parseAndEvaluate('$1[0] == 0', context)).toBe(true);
      expect(parseAndEvaluate('$1[0] > 0', context)).toBe(false);
    });

    it('should handle negative value comparisons', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [-5.0])]);
      expect(parseAndEvaluate('$1[0] < 0', context)).toBe(true);
    });

    it('should handle very large numbers', () => {
      const context = createContext([createFloatPlace('p1', 'P1', [1e10])]);
      expect(parseAndEvaluate('$1[0] > 1000000', context)).toBe(true);
    });
  });
});
