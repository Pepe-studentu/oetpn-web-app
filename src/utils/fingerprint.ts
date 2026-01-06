/**
 * Semantic Fingerprint for Petri Net State
 *
 * Used to determine if the net's semantic state has changed.
 * Position changes (drag) don't affect fingerprint.
 * Token changes, guard changes, topology changes DO affect fingerprint.
 */

import type { Node, Edge } from 'reactflow';
import type { PlaceData, TransitionData, ArcData } from '../types';
import type { ExecutionEntry, QueuedNetworkMessage } from '../engine/types';

/**
 * Semantic fingerprint of the Petri net state
 * Contains only semantically-relevant information (not positions)
 */
export interface SemanticFingerprint {
  // Place state: id -> {type, tokenCount, capacity, isConstant}
  places: string;
  // Transition state: id -> {delay, guardSignatures}
  transitions: string;
  // Edge topology: sorted list of "source:target:priority"
  edges: string;
  // Execution list state: transitionIds with remaining delays
  executionList: string;
  // Network message queue: pending messages that will affect next tick
  networkQueue: string;
}

/**
 * Compute semantic fingerprint from current state
 * 
 * @param nodes - React Flow nodes
 * @param edges - React Flow edges
 * @param executionList - Current execution list
 * @param networkMessageQueue - Pending network messages (affects next tick)
 */
export function computeFingerprint(
  nodes: Node[],
  edges: Edge[],
  executionList: ExecutionEntry[],
  networkMessageQueue: QueuedNetworkMessage[] = []
): SemanticFingerprint {
  // Places: sort by id, include semantic properties
  const placeNodes = nodes
    .filter((n) => n.type === 'place')
    .sort((a, b) => a.id.localeCompare(b.id));

  const placesStr = placeNodes
    .map((n) => {
      const data = n.data as PlaceData;
      // Include token values for accurate change detection
      const tokenValues = data.tokens
        .map((t) => (typeof t.value === 'object' ? JSON.stringify(t.value) : String(t.value)))
        .join(',');
      return `${data.id}:${data.type}:${data.count}:${tokenValues}:${data.capacity ?? ''}:${data.isConstant}`;
    })
    .join('|');

  // Transitions: sort by id, include semantic properties
  const transitionNodes = nodes
    .filter((n) => n.type === 'transition')
    .sort((a, b) => a.id.localeCompare(b.id));

  const transitionsStr = transitionNodes
    .map((n) => {
      const data = n.data as TransitionData;
      // Hash guards by their condition text and activation signatures
      const guardsHash = data.guards
        .map((g) => {
          const activationsHash = g.activations
            .map((a) => {
              // Build activation signature based on type
              if (a.type === 'Move' || a.type === 'Copy') {
                return `${a.type}:${a.input.number}:${a.input.tokenIndex ?? ''}`;
              } else if (a.type === 'Add' || a.type === 'Sub') {
                const inputsStr = a.inputs.map(i => `${i.number}:${i.tokenIndex ?? ''}`).join(',');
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
      return `${data.id}:${data.delay}:${data.tags.join(',')}:${guardsHash}`;
    })
    .join('|');

  // Edges: sorted by source+target, include priority
  const edgesStr = edges
    .map((e) => {
      const data = e.data as ArcData;
      return `${e.source}:${e.target}:${data?.priority ?? 1}`;
    })
    .sort()
    .join('|');

  // Execution list: transitionId with remaining delay
  const executionListStr = executionList
    .map((e) => `${e.transitionId}:${e.remainingDelay}`)
    .sort()
    .join('|');

  // Network message queue: pending messages sorted by timestamp
  // These will be processed at the START of the next tick,
  // so they affect the net semantics before transitions are checked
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

/**
 * Compare two fingerprints for equality
 */
export function fingerprintEquals(a: SemanticFingerprint, b: SemanticFingerprint): boolean {
  return (
    a.places === b.places &&
    a.transitions === b.transitions &&
    a.edges === b.edges &&
    a.executionList === b.executionList &&
    a.networkQueue === b.networkQueue
  );
}

/**
 * Convert fingerprint to a single hash string (for debugging/logging)
 */
export function fingerprintToString(fp: SemanticFingerprint): string {
  return `places:${fp.places.length}|trans:${fp.transitions.length}|edges:${fp.edges.length}|exec:${fp.executionList.length}`;
}
