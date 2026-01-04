/**
 * React Integration Hook for Petri Net Simulator
 *
 * Thin bridge between the pure executeTick engine and React state.
 * The hook receives callbacks to get/set the current net state from Canvas.
 *
 * Architecture:
 * - getNodes/getEdges: Read fresh state from Canvas
 * - updateAllPlaces: Write new state back to Canvas (with history)
 * - executeTick: Pure function that computes the next state
 */

import { useState, useCallback } from 'react';
import type { Node, Edge } from 'reactflow';
import type { PlaceData, TransitionData, ArcData } from '../types';
import { executeTick, type TickInput } from '../engine/executeTick';
import type {
  SimulationState,
  QueuedNetworkMessage,
} from '../engine/types';
import { createInitialSimulationState } from '../engine/types';

/**
 * Interface for callbacks to interact with Canvas state
 */
export interface SimulatorCallbacks {
  getNodes: () => Node[];
  getEdges: () => Edge[];
  updateAllPlaces: (places: PlaceData[]) => void;
}

/**
 * useSimulator Hook
 *
 * Manages simulation state and lifecycle.
 * Uses pure executeTick internally.
 *
 * @param callbacks - Object with getNodes, getEdges, and updateAllPlaces functions
 * @param netId - Network ID for message routing
 * @param sendMessage - Optional callback to send network messages
 *
 * @returns Object with simulation state and control methods
 */
export function useSimulator(
  callbacks: SimulatorCallbacks,
  netId: string,
  sendMessage?: (msg: any) => void
) {
  // Simulation state (tick counter, execution list, etc.)
  const [simulationState, setSimulationState] = useState<SimulationState>(
    createInitialSimulationState()
  );

  /**
   * Convert React Flow nodes to PlaceData and TransitionData arrays
   * Reads FRESH state from Canvas via callback
   */
  const extractPlacesAndTransitions = useCallback(() => {
    const nodes = callbacks.getNodes();
    const places: PlaceData[] = [];
    const transitions: TransitionData[] = [];

    nodes.forEach((node) => {
      if (node.type === 'place') {
        places.push(node.data as PlaceData);
      } else if (node.type === 'transition') {
        transitions.push(node.data as TransitionData);
      }
    });

    return { places, transitions };
  }, [callbacks]);

  /**
   * Convert React Flow edges to ArcData array
   * Reads FRESH state from Canvas via callback
   */
  const extractEdges = useCallback((): ArcData[] => {
    const edges = callbacks.getEdges();
    return edges.map((edge) => ({
      ...edge.data,
      source: edge.source,
      target: edge.target,
    }));
  }, [callbacks]);

  /**
   * Execute a single tick (step mode)
   * 1. Get fresh state from Canvas
   * 2. Run pure executeTick
   * 3. Update Canvas state (creates single undo entry)
   */
  const step = useCallback(() => {
    // Get fresh state from Canvas
    const { places, transitions } = extractPlacesAndTransitions();

    // Guard: Don't tick if no nodes exist
    if (places.length === 0 && transitions.length === 0) {
      console.warn('[useSimulator] No places or transitions, skipping step');
      return;
    }

    const arcData = extractEdges();

    console.log('===== STEP START =====');
    console.log(
      '[useSimulator] BEFORE executeTick - Places:',
      places.map((p) => ({ id: p.id, name: p.name, tokens: p.count, ids: p.tokens.map((t) => t.value) }))
    );
    console.log(
      '[useSimulator] BEFORE executeTick - Transitions:',
      transitions.map((t) => ({ id: t.id, name: t.name }))
    );
    console.log(
      '[useSimulator] BEFORE executeTick - Edges:',
      arcData.map((e) => ({ id: e.id, source: e.source, target: e.target }))
    );

    const tickInput: TickInput = {
      places,
      transitions,
      edges: arcData,
      executionList: simulationState.executionList,
      networkMessageQueue: simulationState.networkMessageQueue,
      currentTick: simulationState.currentTick,
      netId,
      sendMessage,
    };

    // Call pure engine
    const output = executeTick(tickInput);

    console.log(
      '[useSimulator] AFTER executeTick - Places:',
      output.places.map((p) => ({ id: p.id, name: p.name, tokens: p.count, ids: p.tokens.map((t) => t.value) }))
    );
    console.log('[useSimulator] AFTER executeTick - currentTick:', output.currentTick);
    console.log('[useSimulator] AFTER executeTick - executionList length:', output.executionList.length);

    // Update simulation state (tick counter, execution list, etc.)
    setSimulationState({
      mode: 'paused',
      currentTick: output.currentTick,
      executionList: output.executionList,
      networkMessageQueue: output.networkMessageQueue,
      logs: output.logs,
      tickDuration: simulationState.tickDuration,
    });

    // Update Canvas state (creates single undo entry)
    console.log('[useSimulator] Calling updateAllPlaces');
    callbacks.updateAllPlaces(output.places);
    console.log('===== STEP END =====');
  }, [
    simulationState,
    extractPlacesAndTransitions,
    extractEdges,
    netId,
    sendMessage,
    callbacks,
  ]);

  /**
   * Reset to initial marking
   */
  const reset = useCallback(() => {
    const { places } = extractPlacesAndTransitions();
    const resetPlaces = places.map((place) => ({
      ...place,
      tokens: place.initialTokens.map((t) => JSON.parse(JSON.stringify(t))),
      count: place.initialTokens.length,
    }));
    
    // Update Canvas state (creates single undo entry)
    callbacks.updateAllPlaces(resetPlaces);

    // Reset simulation state
    setSimulationState((prev) => ({
      ...prev,
      mode: 'paused',
      currentTick: 0,
      executionList: [],
      networkMessageQueue: [],
      logs: [],
    }));
  }, [extractPlacesAndTransitions, callbacks]);

  /**
   * Queue a network message for processing in the next tick
   */
  const queueNetworkMessage = useCallback(
    (message: QueuedNetworkMessage) => {
      setSimulationState((prev) => ({
        ...prev,
        networkMessageQueue: [...prev.networkMessageQueue, message],
      }));
    },
    []
  );

  return {
    simulationState,
    step,
    reset,
    queueNetworkMessage,
    logs: simulationState.logs,
  };
}

