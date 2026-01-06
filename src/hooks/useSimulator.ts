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
 * - predictNextStep: Computes visual cues for next tick (what will fire)
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import type { Node, Edge } from 'reactflow';
import type { PlaceData, TransitionData, ArcData } from '../types';
import { executeTick, type TickInput } from '../engine/executeTick';
import { predictNextStep } from '../engine/predictNextStep';
import type {
  SimulationState,
  QueuedNetworkMessage,
  PredictionState,
} from '../engine/types';
import { createInitialSimulationState } from '../engine/types';
import { computeFingerprint } from '../utils/fingerprint';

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

  // Prediction state for visual cues (what will fire next)
  const [prediction, setPrediction] = useState<PredictionState | null>(null);

  // Auto-play state
  const [isPlaying, setIsPlaying] = useState(false);
  const intervalRef = useRef<number | null>(null);
  const stepRef = useRef<(() => void) | undefined>(undefined);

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
    console.log('[useSimulator] Setting state with logs:', output.logs.length, 'entries', output.logs);
    setSimulationState({
      mode: 'paused',
      currentTick: output.currentTick,
      executionList: output.executionList,
      networkMessageQueue: output.networkMessageQueue,
      logs: [...simulationState.logs, ...output.logs],
      tickDuration: simulationState.tickDuration,
    });

    // Update Canvas state (creates single undo entry)
    console.log('[useSimulator] Calling updateAllPlaces');
    callbacks.updateAllPlaces(output.places);

    // Compute prediction for next step (visual cues)
    // We need to predict based on the NEW state after this tick
    const predictionResult = predictNextStep(
      output.places,
      transitions,
      arcData,
      output.executionList,
      output.currentTick,
      netId,
      output.networkMessageQueue // Include any remaining queued messages
    );

    // Compute fingerprint of the new state for validity checking
    // Note: We need to build nodes from output.places + existing transitions
    const newNodes = callbacks.getNodes().map((node) => {
      if (node.type === 'place') {
        const newPlaceData = output.places.find((p) => p.id === node.id);
        if (newPlaceData) {
          return { ...node, data: newPlaceData };
        }
      }
      return node;
    });
    const fingerprint = computeFingerprint(
      newNodes,
      callbacks.getEdges(),
      output.executionList,
      output.networkMessageQueue
    );

    setPrediction({
      ...predictionResult,
      fingerprint,
    });

    console.log('[useSimulator] Prediction computed:', predictionResult);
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
    const { places, transitions } = extractPlacesAndTransitions();
    const arcData = extractEdges();
    
    const resetPlaces = places.map((place) => ({
      ...place,
      tokens: place.initialTokens.map((t) => JSON.parse(JSON.stringify(t))),
      count: place.initialTokens.length,
    }));
    
    // Update Canvas state (creates single undo entry)
    callbacks.updateAllPlaces(resetPlaces);

    // Reset simulation state
    const newExecutionList: import('../engine/types').ExecutionEntry[] = [];
    setSimulationState((prev) => ({
      ...prev,
      mode: 'paused',
      currentTick: 0,
      executionList: newExecutionList,
      networkMessageQueue: [],
      logs: [],
    }));

    // Compute prediction for the reset state (visual cues)
    const predictionResult = predictNextStep(
      resetPlaces,
      transitions,
      arcData,
      newExecutionList,
      0, // currentTick is 0 after reset
      netId,
      [] // No pending network messages after reset
    );

    // Compute fingerprint of the reset state
    const newNodes = callbacks.getNodes().map((node) => {
      if (node.type === 'place') {
        const resetPlaceData = resetPlaces.find((p) => p.id === node.id);
        if (resetPlaceData) {
          return { ...node, data: resetPlaceData };
        }
      }
      return node;
    });
    const fingerprint = computeFingerprint(
      newNodes,
      callbacks.getEdges(),
      newExecutionList,
      [] // No pending network messages after reset
    );

    setPrediction({
      ...predictionResult,
      fingerprint,
    });

    console.log('[useSimulator] Reset - Prediction computed:', predictionResult);
  }, [extractPlacesAndTransitions, extractEdges, callbacks, netId]);

  /**
   * Stop auto-play mode
   */
  const stop = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsPlaying(false);
    setSimulationState((prev) => ({
      ...prev,
      mode: 'paused',
    }));
  }, []);

  /**
   * Start auto-play mode - execute step every tickDuration ms
   */
  const play = useCallback(() => {
    if (intervalRef.current !== null) return; // Already playing
    
    setIsPlaying(true);
    setSimulationState((prev) => ({
      ...prev,
      mode: 'running',
    }));
    
    // Use stepRef to always call the latest step function
    intervalRef.current = window.setInterval(() => {
      stepRef.current?.();
    }, simulationState.tickDuration);
  }, [simulationState.tickDuration]);

  // Keep stepRef in sync with step function
  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
      }
    };
  }, []);

  // Restart interval if tickDuration changes while playing
  useEffect(() => {
    if (isPlaying && intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = window.setInterval(() => {
        stepRef.current?.();
      }, simulationState.tickDuration);
    }
  }, [simulationState.tickDuration, isPlaying]);

  /**
   * Set tick duration in milliseconds
   */
  const setTickDuration = useCallback((duration: number) => {
    setSimulationState((prev) => ({
      ...prev,
      tickDuration: Math.max(50, duration), // Minimum 50ms
    }));
  }, []);

  /**
   * Reset to initial marking (also stops auto-play)
   */
  const resetWithStop = useCallback(() => {
    stop();
    reset();
  }, [stop, reset]);

  /**
   * Queue a network message for processing in the next tick
   * Also recomputes prediction to show what will happen with pending messages
   */
  const queueNetworkMessage = useCallback(
    (message: QueuedNetworkMessage) => {
      // Get fresh state from Canvas
      const { places, transitions } = extractPlacesAndTransitions();
      const arcData = extractEdges();

      // Compute new queue with the incoming message
      const newQueue = [...simulationState.networkMessageQueue, message];

      // Update simulation state with the new message in queue
      setSimulationState((prev) => ({
        ...prev,
        networkMessageQueue: newQueue,
      }));

      // Guard: Don't compute prediction if no nodes exist
      if (places.length === 0 && transitions.length === 0) {
        return;
      }

      // Recompute prediction with the pending network message
      // This dry-run will process the message at the start of the simulated tick
      const predictionResult = predictNextStep(
        places,
        transitions,
        arcData,
        simulationState.executionList,
        simulationState.currentTick,
        netId,
        newQueue // Include the new message in prediction
      );

      // Compute fingerprint of the current state + new queue
      const newNodes = callbacks.getNodes().map((node) => {
        if (node.type === 'place') {
          const currentPlace = places.find((p) => p.id === node.id);
          if (currentPlace) {
            return { ...node, data: currentPlace };
          }
        }
        return node;
      });
      const fingerprint = computeFingerprint(
        newNodes,
        callbacks.getEdges(),
        simulationState.executionList,
        newQueue
      );

      setPrediction({
        ...predictionResult,
        fingerprint,
      });

      console.log('[useSimulator] Network message queued, prediction updated:', predictionResult);
    },
    [
      simulationState.networkMessageQueue,
      simulationState.executionList,
      simulationState.currentTick,
      extractPlacesAndTransitions,
      extractEdges,
      netId,
      callbacks,
    ]
  );

  return {
    simulationState,
    prediction,
    step,
    reset: resetWithStop,
    play,
    stop,
    isPlaying,
    setTickDuration,
    queueNetworkMessage,
    logs: simulationState.logs,
  };
}

