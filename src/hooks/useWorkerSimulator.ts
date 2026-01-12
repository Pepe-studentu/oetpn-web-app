/**
 * useWorkerSimulator Hook
 * 
 * Connects to the SharedWorker for simulation execution.
 * This replaces both useBroadcastChannel and parts of useSimulator.
 * 
 * The worker handles:
 * - Simulation execution (ticks)
 * - Inter-net message routing
 * - Timer management (not throttled in background)
 * 
 * This hook handles:
 * - Worker connection management
 * - State synchronization with React
 * - Commands (play, stop, step, reset)
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import type { Node, Edge } from 'reactflow';
import type { PlaceData, TransitionData, ArcData } from '../types';
import type { SimulationState, PredictionState, LogEntry } from '../engine/types';
import { createInitialSimulationState } from '../engine/types';
import type {
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from '../workers/types';

// Import worker URL (Vite will handle bundling)
// @ts-ignore - Vite worker import syntax
import SimulationWorkerURL from '../workers/simulationWorker.ts?sharedworker&url';

export interface UseWorkerSimulatorOptions {
  netId: string;
  getNodes: () => Node[];
  getEdges: () => Edge[];
  updateAllPlaces: (places: PlaceData[]) => void;
  rngSeed?: number;
}

export interface UseWorkerSimulatorResult {
  /** Current simulation state */
  simulationState: SimulationState;
  /** Prediction for visual cues (what will fire next) */
  prediction: PredictionState | null;
  /** Whether currently auto-playing */
  isPlaying: boolean;
  /** Whether connected to worker */
  isConnected: boolean;
  /** Execute a single step */
  step: () => void;
  /** Start auto-play */
  play: () => void;
  /** Stop auto-play */
  stop: () => void;
  /** Reset to initial state */
  reset: () => void;
  /** Set tick duration (ms) */
  setTickDuration: (duration: number) => void;
  /** All logs from simulation */
  logs: LogEntry[];
}

// Singleton SharedWorker instance
let sharedWorker: SharedWorker | null = null;
let sharedWorkerPort: MessagePort | null = null;

/**
 * Get or create the SharedWorker instance
 */
function getOrCreateWorker(): { worker: SharedWorker; port: MessagePort } {
  if (!sharedWorker) {
    // Create worker using the URL (Vite will bundle it)
    sharedWorker = new SharedWorker(SimulationWorkerURL, {
      type: 'module',
      name: 'oetpn-simulation-worker',
    });
    sharedWorkerPort = sharedWorker.port;
    sharedWorkerPort.start();
    
    console.log('[WorkerSimulator] Created SharedWorker');
  }
  
  return { worker: sharedWorker, port: sharedWorkerPort! };
}

/**
 * Hook for managing simulation via SharedWorker
 */
export function useWorkerSimulator({
  netId,
  getNodes,
  getEdges,
  updateAllPlaces,
  rngSeed,
}: UseWorkerSimulatorOptions): UseWorkerSimulatorResult {
  // State synced from worker
  const [simulationState, setSimulationState] = useState<SimulationState>(
    createInitialSimulationState()
  );
  const [prediction, setPrediction] = useState<PredictionState | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  // Refs for stable callbacks
  const portRef = useRef<MessagePort | null>(null);
  const netIdRef = useRef(netId);
  const updateAllPlacesRef = useRef(updateAllPlaces);

  // Keep refs up to date
  useEffect(() => {
    netIdRef.current = netId;
  }, [netId]);

  useEffect(() => {
    updateAllPlacesRef.current = updateAllPlaces;
  }, [updateAllPlaces]);

  /**
   * Extract places, transitions, edges from React Flow state
   */
  const extractNetData = useCallback((): {
    places: PlaceData[];
    transitions: TransitionData[];
    edges: ArcData[];
  } => {
    const nodes = getNodes();
    const rawEdges = getEdges();

    const places: PlaceData[] = [];
    const transitions: TransitionData[] = [];

    nodes.forEach((node) => {
      if (node.type === 'place') {
        places.push(node.data as PlaceData);
      } else if (node.type === 'transition') {
        transitions.push(node.data as TransitionData);
      }
    });

    const edges: ArcData[] = rawEdges.map((edge) => ({
      ...edge.data,
      source: edge.source,
      target: edge.target,
    }));

    return { places, transitions, edges };
  }, [getNodes, getEdges]);

  /**
   * Send message to worker
   */
  const sendToWorker = useCallback((message: WorkerInboundMessage) => {
    if (portRef.current) {
      portRef.current.postMessage(message);
    }
  }, []);

  /**
   * Handle messages from worker
   */
  const handleWorkerMessage = useCallback((event: MessageEvent<WorkerOutboundMessage>) => {
    const message = event.data;

    switch (message.type) {
      case 'registered':
        console.log(`[WorkerSimulator] Registered net: ${message.netId}`);
        setIsConnected(true);
        break;

      case 'stateUpdate':
        // Only process messages for our net
        if (message.netId !== netIdRef.current) return;

        // Update local state
        setSimulationState(message.simulationState);
        setPrediction(message.prediction);
        setIsPlaying(message.simulationState.mode === 'running');

        // Update React Flow places (UI sync)
        // Note: placesChanged flag available for future optimization of history
        updateAllPlacesRef.current(message.places);
        break;

      case 'error':
        console.error(`[WorkerSimulator] Error:`, message.message, message.details);
        break;

      case 'logs':
        // Logs are included in stateUpdate, but could be handled separately
        break;
    }
  }, []);

  /**
   * Initialize worker connection
   */
  useEffect(() => {
    if (!netId || netId.trim() === '') {
      return;
    }

    const { port } = getOrCreateWorker();
    portRef.current = port;

    // Set up message handler
    port.onmessage = handleWorkerMessage;

    // Register this net with the worker
    const { places, transitions, edges } = extractNetData();
    const registerMessage: WorkerInboundMessage = {
      type: 'register',
      netId,
      places,
      transitions,
      edges,
      rngSeed,
    };
    port.postMessage(registerMessage);

    console.log(`[WorkerSimulator] Registering net: ${netId}`);

    // Cleanup: unregister on unmount
    return () => {
      if (portRef.current) {
        const unregisterMessage: WorkerInboundMessage = {
          type: 'unregister',
          netId,
        };
        portRef.current.postMessage(unregisterMessage);
        console.log(`[WorkerSimulator] Unregistering net: ${netId}`);
      }
    };
  }, [netId, handleWorkerMessage, extractNetData, rngSeed]);

  // Commands
  const step = useCallback(() => {
    if (!netId) return;
    
    // Sync current structure before stepping
    const { places, transitions, edges } = extractNetData();
    sendToWorker({
      type: 'updateStructure',
      netId,
      places,
      transitions,
      edges,
    });
    
    sendToWorker({ type: 'step', netId });
  }, [netId, extractNetData, sendToWorker]);

  const play = useCallback(() => {
    if (!netId) return;
    
    // Sync current structure before playing
    const { places, transitions, edges } = extractNetData();
    sendToWorker({
      type: 'updateStructure',
      netId,
      places,
      transitions,
      edges,
    });
    
    sendToWorker({ type: 'play', netId });
  }, [netId, extractNetData, sendToWorker]);

  const stop = useCallback(() => {
    if (!netId) return;
    sendToWorker({ type: 'stop', netId });
  }, [netId, sendToWorker]);

  const reset = useCallback(() => {
    if (!netId) return;
    
    // First sync structure (in case it changed)
    const { places, transitions, edges } = extractNetData();
    sendToWorker({
      type: 'updateStructure',
      netId,
      places,
      transitions,
      edges,
    });
    
    sendToWorker({ type: 'reset', netId });
  }, [netId, extractNetData, sendToWorker]);

  const setTickDuration = useCallback((duration: number) => {
    if (!netId) return;
    sendToWorker({ type: 'setTickDuration', netId, duration });
  }, [netId, sendToWorker]);

  return {
    simulationState,
    prediction,
    isPlaying,
    isConnected,
    step,
    play,
    stop,
    reset,
    setTickDuration,
    logs: simulationState.logs,
  };
}

/**
 * Hook to sync structure changes to worker
 * Call this when nodes/edges change to keep worker in sync
 */
export function useSyncToWorker(
  netId: string,
  nodes: Node[],
  edges: Edge[],
  isConnected: boolean
) {
  const prevNodesRef = useRef<string>('');
  const prevEdgesRef = useRef<string>('');

  useEffect(() => {
    if (!isConnected || !netId || netId.trim() === '') return;

    // Create a simple hash of current state
    const nodesHash = JSON.stringify(nodes.map(n => ({ id: n.id, type: n.type, data: n.data })));
    const edgesHash = JSON.stringify(edges.map(e => ({ id: e.id, source: e.source, target: e.target, data: e.data })));

    // Only sync if changed
    if (nodesHash === prevNodesRef.current && edgesHash === prevEdgesRef.current) {
      return;
    }

    prevNodesRef.current = nodesHash;
    prevEdgesRef.current = edgesHash;

    // Extract data
    const places: PlaceData[] = [];
    const transitions: TransitionData[] = [];

    nodes.forEach((node) => {
      if (node.type === 'place') {
        places.push(node.data as PlaceData);
      } else if (node.type === 'transition') {
        transitions.push(node.data as TransitionData);
      }
    });

    const arcData: ArcData[] = edges.map((edge) => ({
      ...edge.data,
      source: edge.source,
      target: edge.target,
    }));

    // Send to worker
    if (sharedWorkerPort) {
      const message: WorkerInboundMessage = {
        type: 'updateStructure',
        netId,
        places,
        transitions,
        edges: arcData,
      };
      sharedWorkerPort.postMessage(message);
    }
  }, [netId, nodes, edges, isConnected]);
}
