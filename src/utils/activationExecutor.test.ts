import { describe, it, expect } from 'vitest';
import { executeActivation } from './activationExecutor';
import {
  createFloatPlace,
  createIntegerPlace,
  createCarPlace,
  createCar,
} from '../__tests__/fixtures/places';
import type {
  MoveActivation,
  CopyActivation,
  ClearActivation,
  ArithmeticActivation,
} from '../models/guards';

describe('Activation Executor', () => {
  describe('Move Operation', () => {
    it('should move all tokens to single output', () => {
      const input = createFloatPlace('p1', 'Input', [1.0, 2.0, 3.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      expect(output.tokens).toHaveLength(3);
      expect(output.count).toBe(3);
      expect(input.tokens).toHaveLength(0);
      expect(input.count).toBe(0);
    });

    it('should move N tokens when count specified', () => {
      const input = createFloatPlace('p1', 'Input', [1.0, 2.0, 3.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
        count: 2,
      };

      executeActivation(activation, [input], [output]);

      expect(output.tokens).toHaveLength(2);
      expect(input.tokens).toHaveLength(1); // One remains
      expect(input.count).toBe(1);
    });

    it('should clone tokens to ALL outputs (fundamental Petri net behavior)', () => {
      const input = createFloatPlace('p1', 'Input', [1.0, 2.0]);
      const output1 = createFloatPlace('p2', 'Output1', []);
      const output2 = createFloatPlace('p3', 'Output2', []);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output1, output2]);

      expect(output1.tokens).toHaveLength(2);
      expect(output2.tokens).toHaveLength(2);
      expect(input.tokens).toHaveLength(0);

      // Verify tokens are clones, not references
      expect(output1.tokens[0]).not.toBe(output2.tokens[0]);
    });

    it('should move Car tokens correctly', () => {
      const input = createCarPlace('p1', 'Input', [
        createCar('CarA', ['Station1']),
        createCar('CarB', ['Station2']),
      ]);
      const output = createCarPlace('p2', 'Output', []);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      expect(output.tokens).toHaveLength(2);
      expect(output.tokens[0].value.model).toBe('CarA');
      expect(input.tokens).toHaveLength(0);
    });

    it('should throw when moving more tokens than available', () => {
      const input = createFloatPlace('p1', 'Input', [1.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
        count: 5,
      };

      expect(() => executeActivation(activation, [input], [output])).toThrow(
        /Cannot move 5 tokens/
      );
    });

    it('should throw on invalid input reference', () => {
      const input = createFloatPlace('p1', 'Input', [1.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 2 }, // Only 1 input exists
      };

      expect(() => executeActivation(activation, [input], [output])).toThrow(
        /Invalid input reference/
      );
    });

    // FIFO Overflow Tests
    it('should handle FIFO overflow when capacity exceeded', () => {
      const input = createFloatPlace('p1', 'Input', [4.0, 5.0, 6.0]);
      const output = createFloatPlace('p2', 'Output', [1.0, 2.0, 3.0]);
      output.capacity = 5; // Set capacity

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      // Started with 3, added 3 = 6 total, capacity 5 → oldest removed
      expect(output.tokens).toHaveLength(5);
      expect(output.count).toBe(5);
      expect(output.tokens[0].value).toBe(2.0); // First token (1.0) removed
      expect(output.tokens[4].value).toBe(6.0); // Last token kept
    });

    it('should handle write use case (capacity=1 keeps latest)', () => {
      const input = createFloatPlace('p1', 'Sensor', [25.5]);
      const output = createFloatPlace('p2', 'Exit', [20.0]);
      output.capacity = 1; // Latest value only

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      expect(output.tokens).toHaveLength(1);
      expect(output.count).toBe(1);
      expect(output.tokens[0].value).toBe(25.5); // New value overwrites old
    });

    it('should clone to ALL outputs with FIFO overflow on each', () => {
      const input = createFloatPlace('p1', 'Input', [7.0, 8.0]);
      const output1 = createFloatPlace('p2', 'Output1', [1.0, 2.0]);
      output1.capacity = 3;
      const output2 = createFloatPlace('p3', 'Output2', []);
      output2.capacity = 1;

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output1, output2]);

      // Output1: had 2, added 2 = 4, capacity 3 → oldest removed
      expect(output1.tokens).toHaveLength(3);
      expect(output1.count).toBe(3);
      expect(output1.tokens[0].value).toBe(2.0); // First token (1.0) removed

      // Output2: had 0, added 2, capacity 1 → only newest kept
      expect(output2.tokens).toHaveLength(1);
      expect(output2.count).toBe(1);
      expect(output2.tokens[0].value).toBe(8.0); // Only latest
    });

    it('should handle selective consumption with remaining tokens', () => {
      const input = createFloatPlace('p1', 'Input', [1.0, 2.0, 3.0, 4.0, 5.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
        count: 2, // Move only first 2
      };

      executeActivation(activation, [input], [output]);

      // First 2 moved to output
      expect(output.tokens).toHaveLength(2);
      expect(output.tokens[0].value).toBe(1.0);
      expect(output.tokens[1].value).toBe(2.0);

      // Remaining 3 stay in input
      expect(input.tokens).toHaveLength(3);
      expect(input.count).toBe(3);
      expect(input.tokens[0].value).toBe(3.0);
      expect(input.tokens[1].value).toBe(4.0);
      expect(input.tokens[2].value).toBe(5.0);
    });

    it('should handle push use case (cars in queue with capacity)', () => {
      const input = createCarPlace('p1', 'Entry', [
        createCar('Car4', ['Station1']),
        createCar('Car5', ['Station2']),
        createCar('Car6', ['Station3']),
      ]);
      const output = createCarPlace('p2', 'Intersection', [
        createCar('Car1', []),
        createCar('Car2', []),
        createCar('Car3', []),
      ]);
      output.capacity = 5; // Intersection holds max 5 cars

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      // Started with 3, added 3 = 6 total, capacity 5 → oldest removed
      expect(output.tokens).toHaveLength(5);
      expect(output.count).toBe(5);
      expect(output.tokens[0].value.model).toBe('Car2'); // Car1 removed (FIFO)
      expect(output.tokens[4].value.model).toBe('Car6'); // Car6 is newest
    });

    it('should not remove tokens when capacity not exceeded', () => {
      const input = createFloatPlace('p1', 'Input', [3.0, 4.0]);
      const output = createFloatPlace('p2', 'Output', [1.0, 2.0]);
      output.capacity = 10; // Large capacity

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      expect(output.tokens).toHaveLength(4);
      expect(output.count).toBe(4);
      expect(output.tokens[0].value).toBe(1.0); // Original tokens preserved
      expect(output.tokens[1].value).toBe(2.0);
      expect(output.tokens[2].value).toBe(3.0);
      expect(output.tokens[3].value).toBe(4.0);
    });

    it('should handle undefined capacity (no limit)', () => {
      const input = createFloatPlace('p1', 'Input', [4.0, 5.0, 6.0]);
      const output = createFloatPlace('p2', 'Output', [1.0, 2.0, 3.0]);
      // output.capacity is undefined (no limit)

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      // No capacity limit, all tokens preserved
      expect(output.tokens).toHaveLength(6);
      expect(output.count).toBe(6);
      expect(output.tokens[0].value).toBe(1.0);
      expect(output.tokens[5].value).toBe(6.0);
    });
  });

  describe('Copy Operation', () => {
    it('should copy without removing from input', () => {
      const input = createFloatPlace('p1', 'Input', [1.0, 2.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: CopyActivation = {
        id: 'act-1',
        type: 'Copy',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      expect(input.tokens).toHaveLength(2); // Unchanged
      expect(input.count).toBe(2);
      expect(output.tokens).toHaveLength(2);
      expect(output.count).toBe(2);
    });

    it('should copy to all outputs', () => {
      const input = createFloatPlace('p1', 'Input', [1.0]);
      const output1 = createFloatPlace('p2', 'Output1', []);
      const output2 = createFloatPlace('p3', 'Output2', []);

      const activation: CopyActivation = {
        id: 'act-1',
        type: 'Copy',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output1, output2]);

      expect(input.tokens).toHaveLength(1); // Unchanged
      expect(output1.tokens).toHaveLength(1);
      expect(output2.tokens).toHaveLength(1);
    });

    it('should create independent clones', () => {
      const car = createCar('CarA', ['Station1']);
      const input = createCarPlace('p1', 'Input', [car]);
      const output = createCarPlace('p2', 'Output', []);

      const activation: CopyActivation = {
        id: 'act-1',
        type: 'Copy',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      // Modify output token to verify it's a clone
      output.tokens[0].value.model = 'Modified';

      expect(input.tokens[0].value.model).toBe('CarA'); // Original unchanged
    });

    it('should throw on invalid input reference', () => {
      const input = createFloatPlace('p1', 'Input', [1.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: CopyActivation = {
        id: 'act-1',
        type: 'Copy',
        input: { type: 'input', number: 3 },
      };

      expect(() => executeActivation(activation, [input], [output])).toThrow(
        /Invalid input reference/
      );
    });
  });

  describe('Clear Operation', () => {
    it('should clear all output places', () => {
      const output1 = createFloatPlace('p1', 'Output1', [1.0, 2.0]);
      const output2 = createFloatPlace('p2', 'Output2', [3.0]);

      const activation: ClearActivation = {
        id: 'act-1',
        type: 'Clear',
      };

      executeActivation(activation, [], [output1, output2]);

      expect(output1.tokens).toHaveLength(0);
      expect(output1.count).toBe(0);
      expect(output2.tokens).toHaveLength(0);
      expect(output2.count).toBe(0);
    });

    it('should handle already empty outputs', () => {
      const output = createFloatPlace('p1', 'Output', []);

      const activation: ClearActivation = {
        id: 'act-1',
        type: 'Clear',
      };

      expect(() => executeActivation(activation, [], [output])).not.toThrow();
      expect(output.tokens).toHaveLength(0);
    });

    it('should clear Car places', () => {
      const output = createCarPlace('p1', 'Output', [createCar('CarA', [])]);

      const activation: ClearActivation = {
        id: 'act-1',
        type: 'Clear',
      };

      executeActivation(activation, [], [output]);

      expect(output.tokens).toHaveLength(0);
    });
  });

  describe('Add Operation', () => {
    it('should add two values', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const input2 = createFloatPlace('p2', 'Input2', [5.0]);
      const output = createFloatPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Add',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2], [output]);

      expect(output.tokens).toHaveLength(1);
      expect(output.tokens[0].value).toBe(15.0);
    });

    it('should add three values', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const input2 = createFloatPlace('p2', 'Input2', [5.0]);
      const input3 = createFloatPlace('p3', 'Input3', [2.5]);
      const output = createFloatPlace('p4', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Add',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
          { type: 'input', number: 3, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2, input3], [output]);

      expect(output.tokens[0].value).toBe(17.5);
    });

    it('should add integers', () => {
      const input1 = createIntegerPlace('p1', 'Input1', [10]);
      const input2 = createIntegerPlace('p2', 'Input2', [5]);
      const output = createIntegerPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Add',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2], [output]);

      expect(output.tokens[0].value).toBe(15);
      expect(output.tokens[0].type).toBe('integer');
    });

    it('should throw with less than 2 inputs', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Add',
        inputs: [{ type: 'input', number: 1, tokenIndex: 0 }],
      };

      expect(() => executeActivation(activation, [input1], [output])).toThrow(
        /requires at least 2 inputs/
      );
    });

    it('should throw on non-numeric tokens', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const input2 = createCarPlace('p2', 'Input2', [createCar('CarA', [])]);
      const output = createFloatPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Add',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      expect(() => executeActivation(activation, [input1, input2], [output])).toThrow(
        /requires numeric tokens/
      );
    });

    it('should throw with no outputs', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const input2 = createFloatPlace('p2', 'Input2', [5.0]);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Add',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      expect(() => executeActivation(activation, [input1, input2], [])).toThrow(
        /requires at least one output/
      );
    });
  });

  describe('Sub Operation', () => {
    it('should subtract two values', () => {
      const input1 = createFloatPlace('p1', 'Input1', [25.5]);
      const input2 = createFloatPlace('p2', 'Input2', [20.0]);
      const output = createFloatPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Sub',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2], [output]);

      expect(output.tokens).toHaveLength(1);
      expect(output.tokens[0].value).toBe(5.5);
    });

    it('should handle multi-operand subtraction (sequential)', () => {
      const input1 = createFloatPlace('p1', 'Input1', [100.0]);
      const input2 = createFloatPlace('p2', 'Input2', [20.0]);
      const input3 = createFloatPlace('p3', 'Input3', [30.0]);
      const output = createFloatPlace('p4', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Sub',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
          { type: 'input', number: 3, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2, input3], [output]);

      expect(output.tokens[0].value).toBe(50.0); // 100 - 20 - 30
    });

    it('should handle negative results', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const input2 = createFloatPlace('p2', 'Input2', [25.0]);
      const output = createFloatPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Sub',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2], [output]);

      expect(output.tokens[0].value).toBe(-15.0);
    });

    it('should subtract integers', () => {
      const input1 = createIntegerPlace('p1', 'Input1', [50]);
      const input2 = createIntegerPlace('p2', 'Input2', [15]);
      const output = createIntegerPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Sub',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2], [output]);

      expect(output.tokens[0].value).toBe(35);
      expect(output.tokens[0].type).toBe('integer');
    });

    it('should throw with less than 2 inputs', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Sub',
        inputs: [{ type: 'input', number: 1, tokenIndex: 0 }],
      };

      expect(() => executeActivation(activation, [input1], [output])).toThrow(
        /requires at least 2 inputs/
      );
    });

    it('should throw on non-numeric tokens', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const input2 = createCarPlace('p2', 'Input2', [createCar('CarA', [])]);
      const output = createFloatPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Sub',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      expect(() => executeActivation(activation, [input1, input2], [output])).toThrow(
        /requires numeric tokens/
      );
    });
  });

  describe('Unknown Activation Type', () => {
    it('should throw on unknown activation type', () => {
      const input = createFloatPlace('p1', 'Input', [1.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation = {
        id: 'act-1',
        type: 'UnknownType',
      } as any;

      expect(() => executeActivation(activation, [input], [output])).toThrow(
        /Unknown activation type/
      );
    });
  });

  describe('Edge Cases', () => {
    it('should handle Move with zero count (move all)', () => {
      const input = createFloatPlace('p1', 'Input', [1.0, 2.0]);
      const output = createFloatPlace('p2', 'Output', []);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
        count: undefined, // Move all
      };

      executeActivation(activation, [input], [output]);

      expect(output.tokens).toHaveLength(2);
      expect(input.tokens).toHaveLength(0);
    });

    it('should handle Move to existing tokens in output', () => {
      const input = createFloatPlace('p1', 'Input', [3.0, 4.0]);
      const output = createFloatPlace('p2', 'Output', [1.0, 2.0]);

      const activation: MoveActivation = {
        id: 'act-1',
        type: 'Move',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      expect(output.tokens).toHaveLength(4); // Original 2 + moved 2
      expect(output.tokens[2].value).toBe(3.0);
      expect(output.tokens[3].value).toBe(4.0);
    });

    it('should handle Copy to existing tokens in output', () => {
      const input = createFloatPlace('p1', 'Input', [3.0]);
      const output = createFloatPlace('p2', 'Output', [1.0, 2.0]);

      const activation: CopyActivation = {
        id: 'act-1',
        type: 'Copy',
        input: { type: 'input', number: 1 },
      };

      executeActivation(activation, [input], [output]);

      expect(output.tokens).toHaveLength(3); // Original 2 + copied 1
    });

    it('should handle Add with zero values', () => {
      const input1 = createFloatPlace('p1', 'Input1', [0.0]);
      const input2 = createFloatPlace('p2', 'Input2', [5.0]);
      const output = createFloatPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Add',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2], [output]);

      expect(output.tokens[0].value).toBe(5.0);
    });

    it('should handle Sub resulting in zero', () => {
      const input1 = createFloatPlace('p1', 'Input1', [10.0]);
      const input2 = createFloatPlace('p2', 'Input2', [10.0]);
      const output = createFloatPlace('p3', 'Output', []);

      const activation: ArithmeticActivation = {
        id: 'act-1',
        type: 'Sub',
        inputs: [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 2, tokenIndex: 0 },
        ],
      };

      executeActivation(activation, [input1, input2], [output]);

      expect(output.tokens[0].value).toBe(0.0);
    });
  });
});
