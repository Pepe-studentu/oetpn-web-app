import type { Node, Edge } from 'reactflow';
import type { PlaceData, TransitionData, ArcData } from '../types';
import type {
  PetriNet,
  PetriNetPlace,
  PetriNetTransition,
  PetriNetArc,
} from '../models/petriNet';
import { CURRENT_VERSION } from '../models/petriNet';

/**
 * Convert ReactFlow state to clean PetriNet domain model
 */
export function reactFlowToPetriNet(
  nodes: Node[],
  edges: Edge[],
  netId?: string,
  netName?: string
): PetriNet {
  // Extract places from nodes
  const places: PetriNetPlace[] = nodes
    .filter((node) => node.type === 'place')
    .map((node) => {
      const data = node.data as PlaceData;
      return {
        id: data.id,
        name: data.name,
        position: { x: node.position.x, y: node.position.y },
        type: data.type,
        tokens: data.tokens,
        initialTokens: data.initialTokens,
        capacity: data.capacity,
        isConstant: data.isConstant,
        isRandom: data.isRandom,
        randomizerConfig: data.randomizerConfig,
      };
    });

  // Extract transitions from nodes
  const transitions: PetriNetTransition[] = nodes
    .filter((node) => node.type === 'transition')
    .map((node) => {
      const data = node.data as TransitionData;
      return {
        id: data.id,
        name: data.name,
        position: { x: node.position.x, y: node.position.y },
        delay: data.delay,
        isAsync: data.isAsync,
        externalDelay: data.externalDelay,
        tags: data.tags,
        rotation: data.rotation,
        guards: data.guards || [], // Include guards
      };
    });

  // Extract arcs from edges
  const arcs: PetriNetArc[] = edges.map((edge) => {
    const data = edge.data as ArcData;
    return {
      id: data.id,
      from: edge.source,
      to: edge.target,
      priority: data.priority,
      curvature: data.curvature,
    };
  });

  return {
    id: `net-${Date.now()}`,
    name: netName || 'Untitled Net',
    netId: netId || `net${Date.now()}`,
    places,
    transitions,
    arcs,
    metadata: {
      createdAt: Date.now(),
      modifiedAt: Date.now(),
      version: CURRENT_VERSION,
    },
  };
}

/**
 * Convert PetriNet domain model to ReactFlow state
 */
export function petriNetToReactFlow(net: PetriNet): {
  nodes: Node[];
  edges: Edge[];
} {
  // Convert places to PlaceNode[]
  const placeNodes: Node[] = net.places.map((place) => ({
    id: place.id,
    type: 'place',
    position: place.position,
    data: {
      id: place.id,
      name: place.name,
      type: place.type,
      tokens: place.tokens,
      initialTokens: place.initialTokens,
      capacity: place.capacity,
      isConstant: place.isConstant,
      count: place.tokens.length, // Ensure count is synced with tokens
      isRandom: place.isRandom ?? false, // Default to false for v1.0.0 compatibility
      randomizerConfig: place.randomizerConfig ?? null, // Default to null for v1.0.0 compatibility
    } as PlaceData,
  }));

  // Convert transitions to TransitionNode[]
  const transitionNodes: Node[] = net.transitions.map((transition) => ({
    id: transition.id,
    type: 'transition',
    position: transition.position,
    data: {
      id: transition.id,
      name: transition.name,
      delay: transition.delay,
      isAsync: transition.isAsync,
      externalDelay: transition.externalDelay,
      tags: transition.tags,
      rotation: transition.rotation,
      guards: transition.guards || [], // Include guards (AST will be reparsed on demand)
    } as TransitionData,
  }));

  const nodes = [...placeNodes, ...transitionNodes];

  // Convert arcs to Edge[] with proper sourceType/targetType
  const edges: Edge[] = net.arcs.map((arc) => {
    // Determine source and target types
    const sourceNode = nodes.find((n) => n.id === arc.from);
    const targetNode = nodes.find((n) => n.id === arc.to);

    const sourceType = sourceNode?.type === 'place' ? 'place' : 'transition';
    const targetType = targetNode?.type === 'place' ? 'place' : 'transition';

    return {
      id: arc.id,
      source: arc.from,
      target: arc.to,
      data: {
        id: arc.id,
        priority: arc.priority,
        sourceType,
        targetType,
        curvature: arc.curvature ?? 0, // Default to 0 for backwards compatibility
      } as ArcData,
    };
  });

  return { nodes, edges };
}

/**
 * Serialize PetriNet to JSON string
 */
export function serializeNet(net: PetriNet): string {
  return JSON.stringify(
    {
      version: net.metadata.version,
      net,
    },
    null,
    2
  );
}

/**
 * Deserialize JSON string to PetriNet
 */
export function deserializeNet(json: string): PetriNet {
  const parsed = JSON.parse(json);

  if (!parsed.net || !parsed.net.id || !Array.isArray(parsed.net.places)) {
    throw new Error('Invalid PetriNet format');
  }

  const net = parsed.net as PetriNet;

  // Ensure backwards compatibility: add externalDelay if missing
  (net.transitions as any[]).forEach((t) => {
    if (!('externalDelay' in t)) {
      t.externalDelay = false;
    }
  });

  return net;
}
