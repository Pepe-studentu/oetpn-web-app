/**
 * SharedWorker for OETPN Simulation
 * 
 * This worker runs independently of the main thread, managing simulation state
 * for all connected browser tabs. Each net runs its own simulation loop with
 * its own timer, ensuring simulations continue even when tabs are backgrounded.
 * 
 * Architecture:
 * - Each tab connects via MessagePort
 * - Each net is registered with its own state and timer
 * - Network messages between nets are routed internally (no BroadcastChannel needed)
 * - State updates are sent back to tabs for UI rendering
 */

/// <reference lib="webworker" />

import type { PlaceData, TransitionData, ArcData } from '../types';
import type { ExecutionEntry, LogEntry, QueuedNetworkMessage } from '../engine/types';
import { createInitialSimulationState } from '../engine/types';
import { executeTick, generateNetStructureDump, type TickInput } from '../engine/executeTick';
import { predictNextStep } from '../engine/predictNextStep';
import type {
  WorkerInboundMessage,
  StateUpdateMessage,
  WorkerNetState,
} from './types';

// Declare SharedWorker global scope
declare const self: SharedWorkerGlobalScope;

// ============================================================================
// Worker State
// ============================================================================

/** All registered nets, keyed by netId */
const nets = new Map<string, WorkerNetState>();

/** All connected ports (for cleanup) */
const connectedPorts = new Set<MessagePort>();

// ============================================================================
// RNG Implementation (copied to avoid import issues in worker)
// ============================================================================

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

function createMulberry32(seed: number): () => number {
  let state = seed;
  return function() {
    let t = state += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Import the IRNG interface type (only for type checking)
import type { IRNG } from '../utils/rng';

class WorkerRNG implements IRNG {
  private next: () => number;
  private _seed: number;

  constructor(seed?: number | string) {
    if (seed !== undefined) {
      this._seed = typeof seed === 'string' ? hashString(seed) : seed;
    } else {
      this._seed = Math.floor(Math.random() * 2147483647);
    }
    this.next = createMulberry32(this._seed);
  }

  get seed(): number {
    return this._seed;
  }

  random(): number {
    return this.next();
  }

  randomInt(min: number, max: number): number {
    return Math.floor(this.random() * (max - min + 1)) + min;
  }

  randomFloat(min: number, max: number): number {
    return this.random() * (max - min) + min;
  }

  randomBool(prob: number): boolean {
    return this.random() < prob;
  }

  randomChoice<T>(array: T[]): T {
    if (array.length === 0) {
      throw new Error('Cannot choose from empty array');
    }
    return array[Math.floor(this.random() * array.length)];
  }

  randomChoices<T>(array: T[], count: number): T[] {
    if (array.length === 0) {
      return [];
    }
    const result: T[] = [];
    for (let i = 0; i < count; i++) {
      result.push(this.randomChoice(array));
    }
    return result;
  }
}

// RNG instances per net
const rngInstances = new Map<string, WorkerRNG>();

// ============================================================================
// Fingerprint Implementation (simplified for worker)
// ============================================================================

interface WorkerFingerprint {
  places: string;
  transitions: string;
  edges: string;
  executionList: string;
  networkQueue: string;
}

function computeWorkerFingerprint(
  places: PlaceData[],
  transitions: TransitionData[],
  edges: ArcData[],
  executionList: ExecutionEntry[],
  networkMessageQueue: QueuedNetworkMessage[] = []
): WorkerFingerprint {
  const placesStr = [...places]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => {
      const tokenValues = p.tokens
        .map((t) => (typeof t.value === 'object' ? JSON.stringify(t.value) : String(t.value)))
        .join(',');
      return `${p.id}:${p.type}:${p.count}:${tokenValues}:${p.capacity ?? ''}:${p.isConstant}`;
    })
    .join('|');

  const transitionsStr = [...transitions]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((t) => {
      const guardsHash = t.guards
        .map((g) => {
          const activationsHash = g.activations
            .map((a) => {
              if (a.type === 'Move' || a.type === 'Copy') {
                return `${a.type}:${a.input.number}:${a.input.tokenIndex ?? ''}`;
              } else if (a.type === 'Add' || a.type === 'Sub') {
                const inputsStr = a.inputs.map((i: any) => `${i.number}:${i.tokenIndex ?? ''}`).join(',');
                return `${a.type}:${inputsStr}`;
              } else if (a.type === 'SendOverNetwork') {
                return `${a.type}:${a.input.number}:${a.targetNet}:${a.targetPlace}`;
              } else if (a.type === 'Clear') {
                return 'Clear';
              }
              return a.type;
            })
            .join(';');
          return `${g.condition.text}=>${activationsHash}`;
        })
        .join('~');
      return `${t.id}:${t.delay}:${t.tags.join(',')}:${guardsHash}`;
    })
    .join('|');

  const edgesStr = [...edges]
    .map((e) => `${e.source}:${e.target}:${e.priority ?? 1}`)
    .sort()
    .join('|');

  const executionListStr = executionList
    .map((e) => `${e.transitionId}:${e.remainingDelay}`)
    .sort()
    .join('|');

  const networkQueueStr = networkMessageQueue
    .map((m) => `${m.targetPlace}:${m.dataType}:${JSON.stringify(m.data)}:${m.timestamp}`)
    .sort()
    .join('|');

  return {
    places: placesStr,
    transitions: transitionsStr,
    edges: edgesStr,
    executionList: executionListStr,
    networkQueue: networkQueueStr,
  };
}

// ============================================================================
// Message Routing (Inter-Net Communication)
// ============================================================================

/**
 * Route a network message from one net to another
 * This replaces BroadcastChannel - messages go directly through the worker
 */
function routeNetworkMessage(
  sourceNet: string,
  targetNet: string,
  targetPlace: string,
  dataType: string,
  data: any
): void {
  const targetNetState = nets.get(targetNet);
  if (!targetNetState) {
    console.warn(`[Worker] Network message to unknown net: ${targetNet}`);
    return;
  }

  // Queue the message for processing in next tick
  const message: QueuedNetworkMessage = {
    sourceNet,
    targetNet,
    targetPlace,
    dataType,
    data,
    timestamp: Date.now(),
  };

  targetNetState.simulationState.networkMessageQueue.push(message);
  
  // If target net is NOT running, send immediate state update so UI shows pending message
  if (targetNetState.intervalId === null) {
    sendStateUpdate(targetNetState);
  }
}

/**
 * Create a sendMessage function for a specific net
 */
function createSendMessageFunction(sourceNetId: string) {
  return (msg: any) => {
    routeNetworkMessage(
      sourceNetId,
      msg.targetNet,
      msg.targetPlace,
      msg.dataType,
      msg.data
    );
  };
}

// ============================================================================
// Simulation Logic
// ============================================================================

/**
 * Execute a single tick for a net
 */
function executeTickForNet(netState: WorkerNetState): void {
  const { places, transitions, edges, simulationState, netId } = netState;
  
  // Get or create RNG
  let rng = rngInstances.get(netId);
  if (!rng) {
    rng = new WorkerRNG(netState.rngSeed);
    rngInstances.set(netId, rng);
  }

  const tickInput: TickInput = {
    places,
    transitions,
    edges,
    executionList: simulationState.executionList,
    networkMessageQueue: simulationState.networkMessageQueue,
    currentTick: simulationState.currentTick,
    netId,
    sendMessage: createSendMessageFunction(netId),
    rng,
  };

  // Execute tick
  const output = executeTick(tickInput);

  // Update net state
  netState.places = output.places;
  netState.simulationState = {
    ...simulationState,
    currentTick: output.currentTick,
    executionList: output.executionList,
    networkMessageQueue: output.networkMessageQueue,
    logs: [...simulationState.logs, ...output.logs],
  };

  // Send state update to UI (places changed if any transitions fired)
  const placesChanged = output.firedTransitionIds.length > 0;
  sendStateUpdate(netState, output.firedTransitionIds, placesChanged);
}

/**
 * Send current state to the connected UI
 * @param placesChanged - True if place tokens actually changed (should trigger history save)
 */
function sendStateUpdate(netState: WorkerNetState, firedTransitionIds: string[] = [], placesChanged: boolean = false): void {
  const { places, transitions, edges, simulationState, netId, port } = netState;

  // Compute prediction for visual cues
  const predictionResult = predictNextStep(
    places,
    transitions,
    edges,
    simulationState.executionList,
    simulationState.currentTick,
    netId,
    simulationState.networkMessageQueue
  );

  // Compute fingerprint
  const fingerprint = computeWorkerFingerprint(
    places,
    transitions,
    edges,
    simulationState.executionList,
    simulationState.networkMessageQueue
  );

  const message: StateUpdateMessage = {
    type: 'stateUpdate',
    netId,
    places,
    simulationState,
    prediction: {
      ...predictionResult,
      fingerprint,
    },
    firedTransitionIds,
    placesChanged,
  };

  port.postMessage(message);
}

/**
 * Start auto-play for a net
 */
function startAutoPlay(netState: WorkerNetState): void {
  if (netState.intervalId !== null) {
    return; // Already playing
  }

  netState.simulationState.mode = 'running';
  
  // Use setInterval for consistent ticks (not throttled in SharedWorker)
  netState.intervalId = self.setInterval(() => {
    executeTickForNet(netState);
  }, netState.simulationState.tickDuration) as unknown as number;
}

/**
 * Stop auto-play for a net
 */
function stopAutoPlay(netState: WorkerNetState): void {
  if (netState.intervalId !== null) {
    self.clearInterval(netState.intervalId);
    netState.intervalId = null;
  }
  netState.simulationState.mode = 'paused';
  sendStateUpdate(netState);
}

/**
 * Reset a net to initial state
 */
function resetNet(netState: WorkerNetState): void {
  // Stop if running
  if (netState.intervalId !== null) {
    self.clearInterval(netState.intervalId);
    netState.intervalId = null;
  }

  // Reset places to initial tokens
  netState.places = netState.places.map((place) => ({
    ...place,
    tokens: place.initialTokens.map((t) => JSON.parse(JSON.stringify(t))),
    count: place.initialTokens.length,
  }));

  // Generate dump logs
  const dumpLines = generateNetStructureDump(netState.places, netState.transitions, netState.edges);
  const dumpLogs: LogEntry[] = dumpLines.map((line) => ({
    tick: 0,
    timestamp: Date.now(),
    level: 'info' as const,
    category: 'state' as const,
    message: line,
  }));

  // Reset simulation state
  netState.simulationState = {
    mode: 'paused',
    currentTick: 0,
    executionList: [],
    networkMessageQueue: [],
    logs: dumpLogs,
    tickDuration: netState.simulationState.tickDuration,
  };

  // Reset RNG
  const rng = new WorkerRNG(netState.rngSeed);
  rngInstances.set(netState.netId, rng);

  sendStateUpdate(netState, [], true); // placesChanged=true for reset
}

// ============================================================================
// Message Handlers
// ============================================================================

function handleMessage(port: MessagePort, message: WorkerInboundMessage): void {
  switch (message.type) {
    case 'register': {
      // Check if net already exists (reconnection)
      let netState = nets.get(message.netId);
      
      if (netState) {
        // Update port for existing net (tab refresh/reconnect)
        netState.port = port;
        // Update structure if provided
        netState.places = message.places;
        netState.transitions = message.transitions;
        netState.edges = message.edges;
      } else {
        // Create new net state
        netState = {
          netId: message.netId,
          port,
          places: message.places,
          transitions: message.transitions,
          edges: message.edges,
          simulationState: createInitialSimulationState(),
          intervalId: null,
          rngSeed: message.rngSeed ?? Date.now(),
          rngState: 0,
        };
        nets.set(message.netId, netState);
      }

      // Create RNG for this net
      const rng = new WorkerRNG(netState.rngSeed);
      rngInstances.set(message.netId, rng);

      // Generate initial dump logs
      const dumpLines = generateNetStructureDump(message.places, message.transitions, message.edges);
      const dumpLogs: LogEntry[] = dumpLines.map((line) => ({
        tick: 0,
        timestamp: Date.now(),
        level: 'info' as const,
        category: 'state' as const,
        message: line,
      }));
      netState.simulationState.logs = dumpLogs;

      // Send confirmation and initial state
      port.postMessage({ type: 'registered', netId: message.netId });
      sendStateUpdate(netState);
      break;
    }

    case 'unregister': {
      const netState = nets.get(message.netId);
      if (netState) {
        // Stop simulation if running
        if (netState.intervalId !== null) {
          self.clearInterval(netState.intervalId);
        }
        nets.delete(message.netId);
        rngInstances.delete(message.netId);
      }
      break;
    }

    case 'updateStructure': {
      const netState = nets.get(message.netId);
      if (netState) {
        netState.places = message.places;
        netState.transitions = message.transitions;
        netState.edges = message.edges;
        
        // Send updated state (with new prediction based on new structure)
        sendStateUpdate(netState);
      }
      break;
    }

    case 'play': {
      const netState = nets.get(message.netId);
      if (netState) {
        startAutoPlay(netState);
      }
      break;
    }

    case 'stop': {
      const netState = nets.get(message.netId);
      if (netState) {
        stopAutoPlay(netState);
      }
      break;
    }

    case 'step': {
      const netState = nets.get(message.netId);
      if (netState) {
        executeTickForNet(netState);
      }
      break;
    }

    case 'reset': {
      const netState = nets.get(message.netId);
      if (netState) {
        resetNet(netState);
      }
      break;
    }

    case 'setTickDuration': {
      const netState = nets.get(message.netId);
      if (netState) {
        const wasRunning = netState.intervalId !== null;
        const newDuration = Math.max(50, message.duration);
        
        netState.simulationState.tickDuration = newDuration;
        
        // Restart interval with new duration if running
        if (wasRunning) {
          self.clearInterval(netState.intervalId!);
          netState.intervalId = self.setInterval(() => {
            executeTickForNet(netState);
          }, newDuration) as unknown as number;
        }
        
        sendStateUpdate(netState);
      }
      break;
    }

    case 'getState': {
      const netState = nets.get(message.netId);
      if (netState) {
        sendStateUpdate(netState);
      }
      break;
    }

    case 'setRngSeed': {
      const netState = nets.get(message.netId);
      if (netState) {
        netState.rngSeed = message.seed;
        const rng = new WorkerRNG(message.seed);
        rngInstances.set(message.netId, rng);
      }
      break;
    }

    default:
      console.warn('[Worker] Unknown message type:', (message as any).type);
  }
}

// ============================================================================
// SharedWorker Entry Point
// ============================================================================

// SharedWorker connect handler
self.onconnect = (event: MessageEvent) => {
  const port = event.ports[0];
  connectedPorts.add(port);

  port.onmessage = (e: MessageEvent<WorkerInboundMessage>) => {
    handleMessage(port, e.data);
  };

  // Handle port disconnect (tab closed)
  port.onmessageerror = () => {
    connectedPorts.delete(port);
    // Note: We don't automatically unregister nets here because
    // the tab might reconnect (e.g., after a refresh)
  };

  port.start();
};

// Export for type checking (won't actually be used)
export {};
