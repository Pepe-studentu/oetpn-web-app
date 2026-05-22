/**
 * Car Routing Tests
 *
 * Tests for car target-based routing through transitions with different delays.
 * These tests verify that cars are correctly routed to transitions based on their
 * target tags and transition tags, respecting transition delays.
 */

import { describe, it, expect } from 'vitest';
import { executeTick, type TickInput, type TickOutput } from './executeTick';
import { createCarPlace, createCar, createStringPlace } from '../__tests__/fixtures/places';
import type { PlaceData, TransitionData, ArcData } from '../types';
import type { Guard, Condition } from '../models/guards';
import type { MoveActivation } from '../activations';
import { RNG } from '../utils/rng';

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
    rng: new RNG(),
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
    input: { type: 'input', number: 1 },
    count: 1 // Input1 = from connected input places
  };
}

/**
 * Helper: Create a guard that uses hasCarForMe (car routing condition)
 */
function createCarRoutingGuard(activation: MoveActivation): Guard {
  return {
    id: `guard-${Math.random()}`,
    condition: createCondition('$1[0].isForMe($t)'),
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

  describe('Intersection Simulation (Real-World Scenario)', () => {
    /**
     * Test based on user-reported issue: proj3 Intersection
     *
     * Network topology:
     *   Entry1 (4 cars) -> L_entry (delay 0) -> Lane1 (cap 3)
     *                                              |
     *                                          I_entry (delay 1)
     *                                              |
     *                      Semafor (Green) --------+
     *                                              |
     *                      Intersection (cap 4) <--+
     *                                              |
     *                                      (feedback arc)
     *
     * L_entry: $1.count > 0 && !$2.full (move from Entry1 to Lane1)
     * I_entry: $1.count > 0 && $2.count > 0 && ($2[0] == "Green" || $2[0] == "Yellow") && !$3.full
     *          (move from Lane1 to Intersection)
     */
    it('should correctly simulate traffic intersection over 2 ticks', () => {
      // Initial state: Entry1 has 4 cars (alice, bob, conor, david)
      const entry1 = createCarPlace('entry1', 'Entry1', [
        createCar('alice', [], { color: '#000000' }),
        createCar('bob', [], { color: '#000000' }),
        createCar('conor', [], { color: '#000000' }),
        createCar('david', [], { color: '#000000' }),
      ]);

      const lane1 = createCarPlace('lane1', 'Lane1', [], 3); // capacity 3
      const semafor = createStringPlace('semafor', 'Semafor', ['Green']);
      const intersection = createCarPlace('intersection', 'Intersection', [], 4); // capacity 4

      // L_entry transition: Entry1 + Lane1 -> Lane1
      // Guard: $1.count > 0 && !$2.full
      const l_entry: TransitionData = {
        id: 'l_entry',
        name: 'L_entry',
        delay: 0,
        isAsync: false,
        externalDelay: false,
        tags: [],
        rotation: 0,
        guards: [
          {
            id: 'guard-l_entry',
            condition: createCondition('$1.count > 0 && !$2.full'),
            activations: [createMoveActivation()],
          },
        ],
      };

      // I_entry transition: Lane1 + Semafor + Intersection -> Intersection
      // Guard: $1.count > 0 && $2.count > 0 && ($2[0] == "Green" || $2[0] == "Yellow") && !$3.full
      const i_entry: TransitionData = {
        id: 'i_entry',
        name: 'I_entry',
        delay: 1,
        isAsync: false,
        externalDelay: false,
        tags: [],
        rotation: 0,
        guards: [
          {
            id: 'guard-i_entry',
            condition: createCondition(
              '$1.count > 0 && $2.count > 0 && ($2[0] == "Green" || $2[0] == "Yellow") && !$3.full'
            ),
            activations: [createMoveActivation()],
          },
        ],
      };

      // Arcs (matching the JSON structure exactly)
      const edges: ArcData[] = [
        // Entry1 -> L_entry (priority 1)
        {
          id: 'arc-1',
          source: 'entry1',
          target: 'l_entry',
          priority: 1,
          sourceType: 'place',
          targetType: 'transition',
          curvature: 0,
        },
        // L_entry -> Lane1 (priority 1)
        {
          id: 'arc-2',
          source: 'l_entry',
          target: 'lane1',
          priority: 1,
          sourceType: 'transition',
          targetType: 'place',
          curvature: 0,
        },
        // Lane1 -> L_entry (priority 2, feedback arc)
        {
          id: 'arc-3',
          source: 'lane1',
          target: 'l_entry',
          priority: 2,
          sourceType: 'place',
          targetType: 'transition',
          curvature: 115,
        },
        // Lane1 -> I_entry (priority 1)
        {
          id: 'arc-4',
          source: 'lane1',
          target: 'i_entry',
          priority: 1,
          sourceType: 'place',
          targetType: 'transition',
          curvature: 0,
        },
        // Semafor -> I_entry (priority 2)
        {
          id: 'arc-5',
          source: 'semafor',
          target: 'i_entry',
          priority: 2,
          sourceType: 'place',
          targetType: 'transition',
          curvature: 0,
        },
        // I_entry -> Intersection (priority 1)
        {
          id: 'arc-6',
          source: 'i_entry',
          target: 'intersection',
          priority: 1,
          sourceType: 'transition',
          targetType: 'place',
          curvature: 0,
        },
        // Intersection -> I_entry (priority 3, feedback arc)
        {
          id: 'arc-7',
          source: 'intersection',
          target: 'i_entry',
          priority: 3,
          sourceType: 'place',
          targetType: 'transition',
          curvature: 151,
        },
      ];

      const net = createTestNet(
        [entry1, lane1, semafor, intersection],
        [l_entry, i_entry],
        edges
      );

      // Execute tick 1
      const tick1 = executeTick(net);

      // After tick 1:
      // - L_entry fires immediately (delay 0): alice moves from Entry1 to Lane1
      // - I_entry is scheduled (delay 1): alice booked from Lane1
      // Expected: Entry1 has [bob, conor, david], Lane1 has [alice], Intersection empty
      const entry1_tick1 = tick1.places.find((p) => p.id === 'entry1')!;
      const lane1_tick1 = tick1.places.find((p) => p.id === 'lane1')!;
      const intersection_tick1 = tick1.places.find((p) => p.id === 'intersection')!;

      console.log('\n=== TICK 1 RESULTS ===');
      console.log('Entry1:', entry1_tick1.count, 'tokens');
      console.log('Lane1:', lane1_tick1.count, 'tokens');
      console.log('Intersection:', intersection_tick1.count, 'tokens');
      console.log('Execution list:', tick1.executionList.map(e => `${e.transitionName}(delay=${e.remainingDelay})`));
      console.log('Logs:');
      tick1.logs.filter(l => l.category === 'transition').forEach(l => console.log(`  ${l.message}`));

      expect(entry1_tick1.count).toBe(3);
      expect(lane1_tick1.count).toBe(1);
      expect(intersection_tick1.count).toBe(0);

      // Execute tick 2
      const tick2 = executeTick({
        places: tick1.places,
        transitions: tick1.transitions,
        edges: tick1.edges,
        executionList: tick1.executionList,
        networkMessageQueue: tick1.networkMessageQueue,
        currentTick: 1,
        netId: 'test-net',
        rng: new RNG(),
      });

      // After tick 2:
      // - I_entry fires (scheduled from tick 1): alice moves to Intersection
      // - L_entry fires immediately: bob moves from Entry1 to Lane1
      // - I_entry is scheduled again: bob booked from Lane1
      // Expected: Entry1 has [conor, david], Lane1 has [bob], Intersection has [alice]
      const entry1_tick2 = tick2.places.find((p) => p.id === 'entry1')!;
      const lane1_tick2 = tick2.places.find((p) => p.id === 'lane1')!;
      const intersection_tick2 = tick2.places.find((p) => p.id === 'intersection')!;

      console.log('\n=== TICK 2 RESULTS ===');
      console.log('Entry1:', entry1_tick2.tokens.map((t: any) => t.value.model));
      console.log('Lane1:', lane1_tick2.tokens.map((t: any) => t.value.model));
      console.log('Intersection:', intersection_tick2.tokens.map((t: any) => t.value.model));

      expect(entry1_tick2.count).toBe(2);
      expect(entry1_tick2.tokens).toEqual([
        { type: 'car', value: expect.objectContaining({ model: 'conor' }) },
        { type: 'car', value: expect.objectContaining({ model: 'david' }) },
      ]);

      expect(lane1_tick2.count).toBe(1);
      expect(lane1_tick2.tokens).toEqual([
        { type: 'car', value: expect.objectContaining({ model: 'bob' }) },
      ]);

      expect(intersection_tick2.count).toBe(1);
      expect(intersection_tick2.tokens).toEqual([
        { type: 'car', value: expect.objectContaining({ model: 'alice' }) },
      ]);
    });
  });
});
