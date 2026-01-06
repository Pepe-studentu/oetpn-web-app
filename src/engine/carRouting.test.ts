/**
 * Car Routing Tests
 *
 * Tests for car target-based routing through transitions with different delays.
 * These tests verify that cars are correctly routed to transitions based on their
 * target tags and transition tags, respecting transition delays.
 */

import { describe, it, expect } from 'vitest';
import { executeTick, type TickInput, type TickOutput } from './executeTick';
import { createCarPlace, createCar } from '../__tests__/fixtures/places';
import type { PlaceData, TransitionData, ArcData } from '../types';
import type { Guard, Condition } from '../models/guards';
import type { MoveActivation } from '../activations';

/**
 * Helper: Create a minimal Petri net for testing
 */
function createTestNet(
  places: PlaceData[],
  transitions: TransitionData[],
  edges: ArcData[]
): TickInput {
  return {
    places,
    transitions,
    edges,
    executionList: [],
    networkMessageQueue: [],
    currentTick: 0,
    netId: 'test-net',
  };
}

/**
 * Helper: Create a simple condition
 */
function createCondition(text: string): Condition {
  return {
    id: `cond-${Math.random()}`,
    text,
    ast: null, // Will be parsed at runtime if needed
  };
}

/**
 * Helper: Create a simple Move activation (to output 1)
 */
function createMoveActivation(): MoveActivation {
  return {
    id: 'act-move-1',
    type: 'Move',
    input: { type: 'input', number: 1 }, // Input1 = from connected input places
  };
}

/**
 * Helper: Create a guard that always matches (true condition)
 */
function createAlwaysMatchGuard(activation: MoveActivation): Guard {
  return {
    id: `guard-${Math.random()}`,
    condition: createCondition('true'),
    activations: [activation],
  };
}

/**
 * Helper: Create a guard that uses hasCarForMe (car routing condition)
 */
function createCarRoutingGuard(activation: MoveActivation): Guard {
  return {
    id: `guard-${Math.random()}`,
    condition: createCondition('$1.hasCarForMe'),
    activations: [activation],
  };
}

describe('Car Routing', () => {
  describe('Single Tick with Multiple Transitions', () => {
    it('should schedule only transition matching car targets on first tick', () => {
      // Setup:
      // - p1 (input): 2 cars
      //   - car1: targets = [t2, t1]
      //   - car2: targets = [t1, t2]
      // - t1: delay = 1, tags = [t1]
      // - t2: delay = 2, tags = [t2]
      // - p2 (output1 from t1)
      // - p3 (output1 from t2)

      const p1 = createCarPlace('p1', 'Input', [
        createCar('car1', ['t2', 't1']),
        createCar('car2', ['t1', 't2']),
      ]);

      const p2 = createCarPlace('p2', 'Output-t1', []);
      const p3 = createCarPlace('p3', 'Output-t2', []);

      const t1: TransitionData = {
        id: 't1',
        name: 't1',
        delay: 1,
        isAsync: false,
        externalDelay: false,
        tags: ['t1'],
        rotation: 0,
        guards: [
          createCarRoutingGuard(createMoveActivation()),
        ],
      };

      const t2: TransitionData = {
        id: 't2',
        name: 't2',
        delay: 2,
        isAsync: false,
        externalDelay: false,
        tags: ['t2'],
        rotation: 0,
        guards: [
          createCarRoutingGuard(createMoveActivation()),
        ],
      };

      // Arcs:
      // p1 -> t1 (priority 1)
      // p1 -> t2 (priority 1)
      // t1 -> p2 (priority 1)
      // t2 -> p3 (priority 1)
      const edges: ArcData[] = [
        {
          id: 'arc-p1-t1',
          source: 'p1',
          target: 't1',
          priority: 1,
          sourceType: 'place',
          targetType: 'transition',
          curvature: 0,
        },
        {
          id: 'arc-p1-t2',
          source: 'p1',
          target: 't2',
          priority: 1,
          sourceType: 'place',
          targetType: 'transition',
          curvature: 0,
        },
        {
          id: 'arc-t1-p2',
          source: 't1',
          target: 'p2',
          priority: 1,
          sourceType: 'transition',
          targetType: 'place',
          curvature: 0,
        },
        {
          id: 'arc-t2-p3',
          source: 't2',
          target: 'p3',
          priority: 1,
          sourceType: 'transition',
          targetType: 'place',
          curvature: 0,
        },
      ];

      const net = createTestNet([p1, p2, p3], [t1, t2], edges);

      // Execute tick 1
      const result: TickOutput = executeTick(net);

      // Expected: Only t2 should be scheduled
      // t1 should NOT be scheduled because car1's first target is t2, not t1
      // car2's first target is t1, but car2 is NOT the first car, so it doesn't matter
      expect(result.executionList.length).toBe(1);
      expect(result.executionList[0].transitionId).toBe('t2');
    });
  });
});
